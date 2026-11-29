export type GenreInfo = {
	name: string;
	family: string;
	color: string;
};

type GenreFamily = {
	name: string;
	color: string;
	keywords: readonly string[];
	broadNames: readonly string[];
};

export const GENRE_FAMILY_COLORS = Object.freeze({
	'Hip-Hop': '#e93eff',
	Metal: '#ff403a',
	Electronic: '#00d7cf',
	'R&B / Soul': '#ffd43b',
	Pop: '#ff68b4',
	'Indie / Alternative': '#76df55',
	Rock: '#ff8a2b',
	Jazz: '#3e9bff',
	'Classical / Soundtrack': '#aaaaff',
	'Country / Folk': '#e6c63c',
	Sonstige: '#c4b8aa',
	Unknown: '#898989'
});

export const GENRE_FAMILIES: readonly GenreFamily[] = [
	{
		name: 'Hip-Hop',
		color: GENRE_FAMILY_COLORS['Hip-Hop'],
		keywords: [
			'hip hop',
			'hip-hop',
			'hiphop',
			'deutschrap',
			'horrorcore',
			'phonk',
			'rap',
			'trap'
		],
		broadNames: ['hip hop', 'hip-hop', 'hiphop', 'rap', 'hip hop rap', 'hip-hop rap']
	},
	{
		name: 'Metal',
		color: GENRE_FAMILY_COLORS.Metal,
		keywords: ['metal', 'deathcore', 'metalcore', 'djent', 'mathcore', 'grindcore'],
		broadNames: ['metal', 'heavy metal']
	},
	{
		name: 'Electronic',
		color: GENRE_FAMILY_COLORS.Electronic,
		keywords: [
			'electronic',
			'electronica',
			'techno',
			'house',
			'edm',
			'dance',
			'trance',
			'dubstep',
			'ambient',
			'electro',
			'chiptune',
			'industrial',
			'lofi'
		],
		broadNames: ['electronic', 'electronica', 'dance']
	},
	{
		name: 'R&B / Soul',
		color: GENRE_FAMILY_COLORS['R&B / Soul'],
		keywords: ['r&b', 'rnb', 'soul', 'funk', 'motown'],
		broadNames: ['r&b', 'rnb', 'soul']
	},
	{
		name: 'Pop',
		color: GENRE_FAMILY_COLORS.Pop,
		keywords: ['pop', 'k-pop', 'kpop', 'synthpop'],
		broadNames: ['pop']
	},
	{
		name: 'Indie / Alternative',
		color: GENRE_FAMILY_COLORS['Indie / Alternative'],
		keywords: ['indie', 'alternative', 'shoegaze', 'dream pop', 'new wave'],
		broadNames: ['indie', 'alternative']
	},
	{
		name: 'Rock',
		color: GENRE_FAMILY_COLORS.Rock,
		keywords: ['rock', 'punk', 'grunge', 'hardcore'],
		broadNames: ['rock']
	},
	{
		name: 'Jazz',
		color: GENRE_FAMILY_COLORS.Jazz,
		keywords: ['jazz', 'bebop', 'big band', 'swing'],
		broadNames: ['jazz']
	},
	{
		name: 'Classical / Soundtrack',
		color: GENRE_FAMILY_COLORS['Classical / Soundtrack'],
		keywords: [
			'classical',
			'orchestra',
			'baroque',
			'opera',
			'chamber',
			'soundtrack',
			'sound track',
			'score',
			'spaghetti western'
		],
		broadNames: ['classical', 'soundtrack']
	},
	{
		name: 'Country / Folk',
		color: GENRE_FAMILY_COLORS['Country / Folk'],
		keywords: [
			'country',
			'folk',
			'bluegrass',
			'singer-songwriter',
			'americana',
			'flamenco',
			'acoustic'
		],
		broadNames: ['country', 'folk']
	},
	{
		name: 'Sonstige',
		color: GENRE_FAMILY_COLORS.Sonstige,
		keywords: ['sonstige'],
		broadNames: ['sonstige']
	}
];

export const GENRE_COLORS: Readonly<Record<string, string>> = GENRE_FAMILY_COLORS;

function normalizeGenre(value: string): string {
	return value
		.toLocaleLowerCase()
		.normalize('NFKC')
		.replace(/[_/]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function hashGenre(value: string): number {
	let hash = 0;
	for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) | 0;
	return Math.abs(hash);
}

function varyBrightness(hexColor: string, seed: string): string {
	const hex = hexColor.replace('#', '');
	const red = Number.parseInt(hex.slice(0, 2), 16) / 255;
	const green = Number.parseInt(hex.slice(2, 4), 16) / 255;
	const blue = Number.parseInt(hex.slice(4, 6), 16) / 255;
	const max = Math.max(red, green, blue);
	const min = Math.min(red, green, blue);
	const delta = max - min;
	let hue = 0;
	if (delta !== 0) {
		if (max === red) hue = ((green - blue) / delta) % 6;
		else if (max === green) hue = (blue - red) / delta + 2;
		else hue = (red - green) / delta + 4;
	}
	hue = ((hue * 60) % 360 + 360) % 360;
	const lightness = (max + min) / 2;
	const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
	const brightnessShift = ((hashGenre(seed) % 7) - 3) * 0.035;
	const adjustedLightness = Math.max(0.42, Math.min(0.78, lightness + brightnessShift));
	const chroma = (1 - Math.abs(2 * adjustedLightness - 1)) * saturation;
	const section = hue / 60;
	const secondary = chroma * (1 - Math.abs((section % 2) - 1));
	let rgb: [number, number, number];
	if (section < 1) rgb = [chroma, secondary, 0];
	else if (section < 2) rgb = [secondary, chroma, 0];
	else if (section < 3) rgb = [0, chroma, secondary];
	else if (section < 4) rgb = [0, secondary, chroma];
	else if (section < 5) rgb = [secondary, 0, chroma];
	else rgb = [chroma, 0, secondary];
	const offset = adjustedLightness - chroma / 2;
	return `#${rgb.map((value) => Math.round((value + offset) * 255).toString(16).padStart(2, '0')).join('')}`;
}

export function classifyGenre(rawGenres: string | readonly string[] | null | undefined): GenreInfo {
	const values = Array.isArray(rawGenres) ? rawGenres : [rawGenres ?? ''];

	for (const raw of values) {
		const normalized = normalizeGenre(raw);
		const family = GENRE_FAMILIES.find(({ keywords }) =>
			keywords.some((keyword) => normalized.includes(normalizeGenre(keyword)))
		);
		if (!family) continue;

		const name =
			raw.includes('/') || family.broadNames.includes(normalized) ? family.name : normalized;
		return {
			name,
			family: family.name,
			color: name === family.name ? family.color : varyBrightness(family.color, name)
		};
	}

	return {
		name: 'Unknown',
		family: 'Unknown',
		color: GENRE_FAMILY_COLORS.Unknown
	};
}

export function getGenreFamily(genre: string): GenreInfo {
	return classifyGenre(genre);
}
