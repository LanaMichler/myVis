import { readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { csvParse } from 'd3-dsv';
import { COLUMN_CANDIDATES, SOURCE_PATTERNS, type DataField } from '../src/lib/data/columns.ts';

export const IGNORED_TAGS = new Set([
	'seen live',
	'favorites',
	'favorite',
	'favourite',
	'favourites',
	'albums i own',
	'male vocalists',
	'female vocalists',
	'awesome',
	'great',
	'cool',
	'best',
	'love',
	'loved',
	'favorite artists',
	'seen them live',
	'listened to',
	'my favorites',
	'german',
	'american',
	'swedish',
	'british',
	'english',
	'canadian',
	'australian',
	'french',
	'italian',
	'japanese',
	'korean',
	'russian',
	'norwegian',
	'finnish',
	'danish',
	'dutch',
	'spanish',
	'irish',
	'brazilian',
	'mexican',
	'polish',
	'welsh',
	'scottish',
	'belgian',
	'swiss',
	'austrian',
	'portuguese',
	'greek',
	'turkish',
	'indian',
	'chinese',
	'new zealand',
	'new zealander',
	'argentinian',
	'chilean',
	'cuban',
	'colombian',
	'czech',
	'slovak',
	'hungarian',
	'romanian',
	'bulgarian',
	'croatian',
	'serbian',
	'ukrainian',
	'icelandic',
	'hebrew',
	'israeli',
	'iranian',
	'iraqi',
	'egyptian',
	'south african',
	'nigerian',
	'jamaican',
	'thai',
	'indonesian',
	'filipino',
	'vietnamese',
	'cambodian',
	'ethiopian',
	'kenyan',
	'peruvian',
	'venezuelan',
	'nepali',
	'80s',
	'90s',
	'00s',
	'2000s',
	'2010s',
	'2020s'
]);

type ArtistTag = {
	name: string;
	count: number;
};

type LastFmResponse = {
	error?: number;
	message?: string;
	toptags?: {
		tag?: ArtistTag[];
	};
};

type ArtistTotal = {
	name: string;
	msPlayed: number;
};

class LastFmError extends Error {
	constructor(
		message: string,
		readonly code: number
	) {
		super(message);
	}
}

class HttpRequestError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly retryAfterMs: number | null
	) {
		super(message);
	}
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = join(ROOT, 'src/lib/data');
const CACHE_PATH = join(DATA_DIR, 'artist-genres.json');
const API_URL = 'https://ws.audioscrobbler.com/2.0/';
const REQUEST_INTERVAL_MS = 260;
const MAX_RETRIES = 3;
const abortController = new AbortController();
let interrupted = false;
let lastRequestAt = 0;
const cache: Record<string, string[]> = {};

process.on('SIGINT', () => {
	if (interrupted) return;
	interrupted = true;
	console.log('\nUnterbrechung angefordert; Cache wird gespeichert …');
	abortController.abort(new Error('Vom Benutzer abgebrochen.'));
});

function findColumn(headers: readonly string[], field: DataField): string | undefined {
	return COLUMN_CANDIDATES.spotify[field].find((candidate) => headers.includes(candidate));
}

function delay(milliseconds: number, signal: AbortSignal): Promise<void> {
	return new Promise((resolveDelay, rejectDelay) => {
		if (signal.aborted) {
			rejectDelay(signal.reason);
			return;
		}
		const onAbort = () => {
			clearTimeout(timer);
			rejectDelay(signal.reason);
		};
		const timer = setTimeout(() => {
			signal.removeEventListener('abort', onAbort);
			resolveDelay();
		}, milliseconds);
		signal.addEventListener('abort', onAbort, { once: true });
	});
}

async function loadArtists(): Promise<ArtistTotal[]> {
	const files = (await readdir(DATA_DIR)).filter(
		(file) => file.toLocaleLowerCase().endsWith('.csv') && SOURCE_PATTERNS.spotify.test(file)
	);
	if (files.length === 0) {
		console.warn('[Genres] Keine Spotify-CSV-Dateien in src/lib/data/ gefunden.');
		return [];
	}

	const totals = new Map<string, number>();
	for (const file of files) {
		const rows = csvParse(await readFile(join(DATA_DIR, file), 'utf8'));
		if (rows.length === 0) {
			console.warn(`[Genres] CSV enthält keine Datenzeilen: ${file}`);
			continue;
		}

		const artistColumn = findColumn(rows.columns, 'artist');
		const trackColumn = findColumn(rows.columns, 'track');
		const durationColumn = findColumn(rows.columns, 'msPlayed');
		const timestampColumn = findColumn(rows.columns, 'timestamp');
		if (!artistColumn || !trackColumn || !durationColumn || !timestampColumn) {
			console.warn(`[Genres] Erwartete Zeit-, Artist-, Titel- oder Spielzeit-Spalte fehlt: ${file}`);
			continue;
		}

		for (const row of rows) {
			const artist = row[artistColumn]?.trim() ?? '';
			const track = row[trackColumn]?.trim() ?? '';
			const msPlayed = Number(row[durationColumn]);
			const timestamp = new Date(row[timestampColumn] ?? '');
			if (
				!artist ||
				!track ||
				!Number.isFinite(timestamp.getTime()) ||
				!Number.isFinite(msPlayed) ||
				msPlayed < 30_000
			) {
				continue;
			}
			totals.set(artist, (totals.get(artist) ?? 0) + msPlayed);
		}
	}

	return [...totals]
		.map(([name, msPlayed]) => ({ name, msPlayed }))
		.sort((a, b) => b.msPlayed - a.msPlayed);
}

async function loadCache(): Promise<void> {
	try {
		const parsed: unknown = JSON.parse(await readFile(CACHE_PATH, 'utf8'));
		if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
			throw new Error('Cache muss ein JSON-Objekt sein.');
		}
		for (const [artist, genres] of Object.entries(parsed)) {
			if (!Array.isArray(genres) || !genres.every((genre) => typeof genre === 'string')) {
				throw new Error(`Ungültige Tag-Liste im Cache für „${artist}“.`);
			}
			cache[artist] = genres;
		}
	} catch (error) {
		if (isNodeError(error) && error.code === 'ENOENT') return;
		throw new Error(`Genre-Cache kann nicht gelesen werden: ${errorMessage(error)}`);
	}
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
	return error instanceof Error && 'code' in error;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function requiredApiKey(): string {
	const apiKey = process.env.LASTFM_API_KEY?.trim();
	if (!apiKey) {
		throw new Error(
			'LASTFM_API_KEY fehlt. Trage deinen Last.fm-API-Key in .env ein; siehe .env.example.'
		);
	}
	return apiKey;
}

async function saveCache(): Promise<void> {
	const temporaryPath = `${CACHE_PATH}.tmp`;
	// Erst temporär schreiben und dann ersetzen, damit ein Abbruch keinen Teil-Cache hinterlässt.
	await writeFile(temporaryPath, `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
	await rename(temporaryPath, CACHE_PATH);
}

async function waitForRequestSlot(): Promise<void> {
	const waitMs = Math.max(0, REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt));
	if (waitMs > 0) await delay(waitMs, abortController.signal);
	lastRequestAt = Date.now();
}

function isArtistTag(value: unknown): value is ArtistTag {
	if (typeof value !== 'object' || value === null || !('name' in value) || !('count' in value)) {
		return false;
	}
	return typeof value.name === 'string' && typeof value.count === 'number';
}

function errorFromPayload(payload: unknown): LastFmError | null {
	if (typeof payload !== 'object' || payload === null || !('error' in payload)) return null;
	const code = typeof payload.error === 'number' ? payload.error : 0;
	const message =
		'message' in payload && typeof payload.message === 'string'
			? payload.message
			: 'Unbekannter Last.fm-Fehler';
	return new LastFmError(message, code);
}

async function requestTags(artist: string, apiKey: string): Promise<string[]> {
	for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
		await waitForRequestSlot();
		const url = new URL(API_URL);
		url.search = new URLSearchParams({
			method: 'artist.gettoptags',
			artist,
			autocorrect: '1',
			api_key: apiKey,
			format: 'json'
		}).toString();

		let payload: unknown;
		try {
			const response = await fetch(url, { signal: abortController.signal });
			if (!response.ok) {
				const retryAfterHeader = response.headers.get('retry-after');
				const retryAfterSeconds = retryAfterHeader === null ? Number.NaN : Number(retryAfterHeader);
				throw new HttpRequestError(
					response.statusText || 'HTTP-Anfrage fehlgeschlagen',
					response.status,
					Number.isFinite(retryAfterSeconds) ? retryAfterSeconds * 1000 : null
				);
			}
			payload = await response.json();
		} catch (error) {
			if (abortController.signal.aborted) throw error;
			if (attempt < MAX_RETRIES) {
				const message = errorMessage(error);
				const code = error instanceof HttpRequestError ? `HTTP ${error.status}` : '0';
				console.warn(`[Genres] Fehler für „${artist}“: Code ${code}, ${message}; Wiederholung ${attempt + 1}/${MAX_RETRIES}.`);
				const waitMs =
					error instanceof HttpRequestError && error.retryAfterMs !== null
						? error.retryAfterMs
						: 500 * 2 ** attempt;
				await delay(waitMs, abortController.signal);
				continue;
			}
			const code = error instanceof HttpRequestError ? `HTTP ${error.status}` : '0';
			throw new Error(`[Genres] Fehler für „${artist}“: Code ${code}, ${errorMessage(error)}.`);
		}

		const apiError = errorFromPayload(payload);
		if (apiError) {
			console.warn(`[Genres] Fehler für „${artist}“: Code ${apiError.code}, ${apiError.message}.`);
			if (apiError.code === 6) throw apiError;
			if (apiError.code === 10 || apiError.code === 26) {
				throw new Error(
					`Last.fm API-Key abgelehnt: Code ${apiError.code}, ${apiError.message}. Prüfe LASTFM_API_KEY in .env.`
				);
			}
			if (apiError.code === 29 || apiError.code === 16) {
				if (attempt < MAX_RETRIES) {
					await delay(1000 * 2 ** attempt, abortController.signal);
					continue;
				}
				throw new Error(
					`Last.fm-Wiederholungen ausgeschöpft: Code ${apiError.code}, ${apiError.message}.`
				);
			}
			throw new Error(`Last.fm-Anfrage fehlgeschlagen: Code ${apiError.code}, ${apiError.message}.`);
		}

		if (
			typeof payload !== 'object' ||
			payload === null ||
			!('toptags' in payload) ||
			typeof payload.toptags !== 'object' ||
			payload.toptags === null ||
			!('tag' in payload.toptags)
		) {
			return [];
		}

		const rawTags = Array.isArray(payload.toptags.tag) ? payload.toptags.tag : [payload.toptags.tag];
		return rawTags
			.filter(isArtistTag)
			.filter((tag) => tag.count >= 20)
			.filter((tag) => {
				const normalized = tag.name.trim().toLocaleLowerCase();
				return normalized.length > 0 && !IGNORED_TAGS.has(normalized) && !/^\d{2,4}s$/.test(normalized);
			})
			.slice(0, 5)
			.map((tag) => tag.name.trim().toLocaleLowerCase());
	}

	return [];
}

function requestedLimit(): number | null {
	const args = process.argv.slice(2);
	const index = args.indexOf('--limit');
	if (index === -1) return null;
	const limit = Number(args[index + 1]);
	if (!Number.isInteger(limit) || limit < 0) throw new Error('--limit benötigt eine ganze Zahl ab 0.');
	return limit;
}

async function main(): Promise<void> {
	const apiKey = requiredApiKey();
	const artists = await loadArtists();
	if (artists.length === 0) return;
	await loadCache();

	try {
		console.log('[Genres] Testabfrage für Metallica …');
		const testTags = await requestTags('Metallica', apiKey);
		console.log(
			`[Genres] Metallica: ${testTags.length > 0 ? testTags.join(', ') : '(keine passenden Tags)'}`
		);

		const missingArtists = artists.filter(({ name }) => !(name in cache));
		const limit = requestedLimit();
		const queue = limit === null ? missingArtists : missingArtists.slice(0, limit);
		console.log(`[Genres] ${missingArtists.length} Artists ohne Cache; ${queue.length} werden abgefragt.`);

		let found = 0;
		let withoutTags = 0;
		const notFound: string[] = [];

		for (let index = 0; index < queue.length; index += 1) {
			if (abortController.signal.aborted) break;
			const artist = queue[index];
			if (!artist) continue;

			try {
				const tags = await requestTags(artist.name, apiKey);
				cache[artist.name] = tags;
				if (tags.length > 0) found += 1;
				else withoutTags += 1;
				console.log(
					`${index + 1}/${queue.length} – ${artist.name} – ${tags.length > 0 ? tags.join(', ') : '(keine Tags)'}`
				);
			} catch (error) {
				if (error instanceof LastFmError && error.code === 6) {
					cache[artist.name] = [];
					notFound.push(artist.name);
				} else {
					throw error;
				}
			}

			if ((index + 1) % 25 === 0) await saveCache();
		}

		console.log(
			`[Genres] Zusammenfassung: ${found} mit Tags, ${withoutTags} ohne passende Tags, ${notFound.length} nicht gefunden.`
		);
		if (notFound.length > 0) {
			console.log(`[Genres] Nicht gefunden:\n${notFound.map((name) => `- ${name}`).join('\n')}`);
		}
	} finally {
		await saveCache();
	}
	if (interrupted) process.exitCode = 130;
}

main().catch((error: unknown) => {
	if (abortController.signal.aborted) {
		process.exitCode = 130;
		return;
	}
	console.error(`[Genres] ${errorMessage(error)}`);
	process.exitCode = 1;
});
