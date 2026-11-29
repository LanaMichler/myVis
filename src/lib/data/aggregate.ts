import { classifyGenre, GENRE_FAMILIES, GENRE_FAMILY_COLORS } from './genres';
import type { GenreStat, MonthData, Play, TopTrack } from './types';

export const MAX_GENRES_PER_MONTH = 18;

const MONTH_LABELS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

const NO_TRACK: TopTrack = { title: 'No data', artist: '', plays: 0, ms: 0 };

export type YearAggregation = {
	months: MonthData[];
	genreOrder: string[];
	maxGenreMs: number;
};

type GenreAccumulator = {
	genre: string;
	family: string;
	color: string;
	totalMs: number;
	appleMs: number;
	plays: number;
	tracks: Map<string, TopTrack>;
};

export function getLatestYear(plays: readonly Play[]): number {
	return plays.reduce((year, play) => Math.max(year, play.timestamp.getFullYear()), 0);
}

export function getFirstAppleMonth(plays: readonly Play[], year: number): number {
	return plays
		.filter((play) => play.source === 'apple' && play.timestamp.getFullYear() === year)
		.reduce((month, play) => Math.min(month, play.timestamp.getMonth()), 12);
}

function sourceForPlays(
	plays: readonly Play[],
	month: number,
	switchMonth: number
): 'spotify' | 'apple' | 'mixed' {
	if (plays.length === 0) return month >= switchMonth ? 'apple' : 'spotify';
	const hasSpotify = plays.some((play) => play.source === 'spotify');
	const hasApple = plays.some((play) => play.source === 'apple');
	return hasSpotify && hasApple ? 'mixed' : hasApple ? 'apple' : 'spotify';
}

function addPlay(accumulators: Map<string, GenreAccumulator>, play: Play, genreOverride?: string): void {
	const genreInfo = classifyGenre(play.genre);
	const genre = genreOverride ?? genreInfo.name;
	const accumulator = accumulators.get(genre) ?? {
		genre,
		family: genreOverride ? 'Unknown' : genreInfo.family,
		color: genreOverride ? '#777777' : genreInfo.color,
		totalMs: 0,
		appleMs: 0,
		plays: 0,
		tracks: new Map<string, TopTrack>()
	};
	accumulator.totalMs += play.msPlayed;
	accumulator.appleMs += play.source === 'apple' ? play.msPlayed : 0;
	accumulator.plays += 1;

	const trackKey = `${play.track}\u0000${play.artist}`;
	const track = accumulator.tracks.get(trackKey) ?? {
		title: play.track,
		artist: play.artist,
		plays: 0,
		ms: 0
	};
	track.plays += 1;
	track.ms += play.msPlayed;
	accumulator.tracks.set(trackKey, track);
	accumulators.set(genre, accumulator);
}

function toGenreStat(accumulator: GenreAccumulator): GenreStat {
	const topTrack =
		[...accumulator.tracks.values()].sort((a, b) => b.plays - a.plays || b.ms - a.ms)[0] ??
		NO_TRACK;
	return {
		genre: accumulator.genre,
		family: accumulator.family,
		color: accumulator.color,
		totalMs: accumulator.totalMs,
		plays: accumulator.plays,
		appleShare: accumulator.totalMs === 0 ? 0 : accumulator.appleMs / accumulator.totalMs,
		topTrack
	};
}

function mergeAccumulator(target: GenreAccumulator, source: GenreAccumulator): void {
	target.totalMs += source.totalMs;
	target.appleMs += source.appleMs;
	target.plays += source.plays;
	for (const [key, sourceTrack] of source.tracks) {
		const targetTrack = target.tracks.get(key) ?? { ...sourceTrack, plays: 0, ms: 0 };
		targetTrack.plays += sourceTrack.plays;
		targetTrack.ms += sourceTrack.ms;
		target.tracks.set(key, targetTrack);
	}
}

function getFamilyRank(family: string): number {
	const rank = GENRE_FAMILIES.findIndex((entry) => entry.name === family);
	return rank === -1 ? GENRE_FAMILIES.length : rank;
}

export function aggregateYear(
	plays: readonly Play[],
	year: number,
	switchMonth: number,
	maxGenres = MAX_GENRES_PER_MONTH
): YearAggregation {
	const yearlyPlays = plays.filter((play) => play.timestamp.getFullYear() === year);
	const yearlyGenreTotals = new Map<string, { family: string; totalMs: number }>();
	for (const play of yearlyPlays) {
		const info = classifyGenre(play.genre);
		const current = yearlyGenreTotals.get(info.name) ?? { family: info.family, totalMs: 0 };
		current.totalMs += play.msPlayed;
		yearlyGenreTotals.set(info.name, current);
	}

	const monthlyAggregates = MONTH_LABELS.map((label, month) => {
		const monthPlays = yearlyPlays.filter((play) => play.timestamp.getMonth() === month);
		const accumulators = new Map<string, GenreAccumulator>();
		let totalMs = 0;
		let appleMs = 0;
		for (const play of monthPlays) {
			totalMs += play.msPlayed;
			if (play.source === 'apple') appleMs += play.msPlayed;
			addPlay(accumulators, play);
		}

		const ranked = [...accumulators.values()].sort((a, b) => b.totalMs - a.totalMs);
		const keepCount = Math.max(1, Math.floor(maxGenres));
		const visible = new Map(
			ranked.slice(0, keepCount).map((accumulator) => [accumulator.genre, accumulator])
		);
		const omitted = ranked.slice(keepCount);
		if (omitted.length > 0) {
			const other: GenreAccumulator = {
				genre: 'Other',
				family: 'Sonstige',
				color: GENRE_FAMILY_COLORS.Sonstige,
				totalMs: 0,
				appleMs: 0,
				plays: 0,
				tracks: new Map()
			};
			for (const accumulator of omitted) mergeAccumulator(other, accumulator);
			visible.set(other.genre, other);
		}

		const genres = [...visible.values()].map(toGenreStat).sort((a, b) => b.totalMs - a.totalMs);
		return {
			month,
			label,
			totalMs,
			source: sourceForPlays(monthPlays, month, switchMonth),
			appleShare: totalMs === 0 ? 0 : appleMs / totalMs,
			genres
		} satisfies MonthData;
	});

	const annualStats = new Map<string, { family: string; totalMs: number }>();
	for (const [genre, stats] of yearlyGenreTotals) {
		annualStats.set(genre, { ...stats });
	}
	if (monthlyAggregates.some((month) => month.genres.some((genre) => genre.genre === 'Other'))) {
		annualStats.set('Other', {
			family: 'Sonstige',
			totalMs: monthlyAggregates.reduce(
				(sum, month) =>
					sum + (month.genres.find((genre) => genre.genre === 'Other')?.totalMs ?? 0),
				0
			)
		});
	}
	const genreOrder = [...annualStats.entries()]
		.sort(
			(a, b) =>
				getFamilyRank(a[1].family) - getFamilyRank(b[1].family) ||
				b[1].totalMs - a[1].totalMs ||
				a[0].localeCompare(b[0])
		)
		.map(([genre]) => genre);
	const maxGenreMs = Math.max(
		0,
		...monthlyAggregates.flatMap((month) => month.genres.map((genre) => genre.totalMs))
	);

	return { months: monthlyAggregates, genreOrder, maxGenreMs };
}

export function aggregateMonthly(
	plays: readonly Play[],
	year: number,
	switchMonth: number
): MonthData[] {
	return aggregateYear(plays, year, switchMonth).months;
}

export function getFirstMonthWithData(months: readonly MonthData[]): number {
	return months.find((month) => month.totalMs > 0)?.month ?? 0;
}
