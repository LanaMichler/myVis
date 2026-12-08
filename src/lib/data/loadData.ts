import { csvParse } from 'd3-dsv';
import artistGenresJson from './artist-genres.json';
import { COLUMN_CANDIDATES, SOURCE_PATTERNS, type DataField, type Source } from './columns';
import { classifyGenre } from './genres';
import type { Play } from './types';

const csvFiles = import.meta.glob<string>('/src/lib/data/*.csv', {
	query: '?raw',
	import: 'default',
	eager: true
});

const artistGenres: Record<string, string[]> = Object.fromEntries(
	Object.entries(artistGenresJson as Record<string, unknown>)
		.filter((entry): entry is [string, string[]] => {
			const value = entry[1];
			return Array.isArray(value) && value.every((genre): genre is string => typeof genre === 'string');
		})
);
const normalizedArtistGenres = new Map(
		Object.entries(artistGenres).map(([artist, genres]) => [normalizeArtistName(artist), genres])
);

function getSource(path: string): Source | null {
	if (SOURCE_PATTERNS.spotify.test(path)) return 'spotify';
	if (SOURCE_PATTERNS.apple.test(path)) return 'apple';
	return null;
}

function findColumn(headers: readonly string[], field: DataField, source: Source): string | undefined {
	return COLUMN_CANDIDATES[source][field].find((candidate) => headers.includes(candidate));
}

function stringValue(value: string | undefined): string {
	return value?.trim() ?? '';
}

function normalizeArtistName(value: string): string {
	return value
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLocaleLowerCase()
		.replace(/[^a-z0-9]+/g, '')
		.trim();
}

function genreFor(source: Source, artist: string, rawGenre: string): string {
	if (source === 'apple' && rawGenre) return classifyGenre(rawGenre).name;
	const tags = artistGenres[artist] ?? normalizedArtistGenres.get(normalizeArtistName(artist)) ?? [];
	return classifyGenre(tags).name;
}

function readFile(path: string, contents: string): Play[] {
	const source = getSource(path);
	if (!source) {
		console.warn(`[Musikdaten] Unbekannte CSV-Quelle, Datei wird ignoriert: ${path}`);
		return [];
	}

	const parsed = csvParse(contents);
	if (parsed.length === 0) {
		console.warn(`[Musikdaten] CSV enthält keine Datenzeilen: ${path}`);
		return [];
	}

	const fields: DataField[] = ['timestamp', 'track', 'artist', 'msPlayed'];
	const columns = Object.fromEntries(
		fields.map((field) => [field, findColumn(parsed.columns, field, source)])
	) as Partial<Record<DataField, string>>;
	columns.genre = findColumn(parsed.columns, 'genre', source);
	const missing = fields.filter((field) => !columns[field]);

	if (missing.length > 0) {
		console.warn(
			`[Musikdaten] ${path}: Spalten für ${missing.join(', ')} fehlen; Datei wird ignoriert.`
		);
		return [];
	}

	const plays: Play[] = [];
	for (const row of parsed) {
		const track = stringValue(row[columns.track ?? '']);
		const artist = stringValue(row[columns.artist ?? '']);
		const timestamp = new Date(stringValue(row[columns.timestamp ?? '']));
		const msPlayed = Number(stringValue(row[columns.msPlayed ?? '']));
		if (!track || !Number.isFinite(timestamp.getTime()) || !Number.isFinite(msPlayed) || msPlayed < 30_000) {
			continue;
		}

		plays.push({
			timestamp,
			track,
			artist,
			genre: genreFor(source, artist, stringValue(row[columns.genre ?? ''])),
			msPlayed,
			source
		});
	}

	if (plays.length === 0) console.warn(`[Musikdaten] Keine gültigen Plays gefunden: ${path}`);
	return plays;
}

if (Object.keys(csvFiles).length === 0) {
	console.warn('[Musikdaten] Keine CSV-Dateien in src/lib/data/ gefunden.');
}

export const plays: Play[] = Object.entries(csvFiles).flatMap(([path, contents]) =>
	readFile(path, contents)
);

if (plays.length > 0) {
	const playCounts = new Map<string, number>();
	for (const play of plays) {
		const family = classifyGenre(play.genre).family;
		playCounts.set(family, (playCounts.get(family) ?? 0) + 1);
	}
	const shares = [...playCounts.entries()]
		.sort((a, b) => b[1] - a[1])
		.map(([family, count]) => `${family}: ${((count / plays.length) * 100).toFixed(1)}%`)
		.join(' · ');
	console.info(`[Musikdaten] Plays nach Hauptgenre (${plays.length} Plays): ${shares}`);
}

export function loadData(): Play[] {
	return plays;
}
