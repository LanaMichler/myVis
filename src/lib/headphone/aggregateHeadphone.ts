import type { HeadphoneRow } from './loadHeadphoneData';

export const HEADPHONE_YEAR = 2026;
export const LOCALE = 'en-GB';

// Decibels are logarithmic, so average their sound energy rather than their raw values.
export const AVERAGING_METHOD: 'energy' | 'arithmetic' = 'energy';

export type HeadphoneMonth = {
	month: number;
	label: string;
	avgDb: number | null;
	maxDb: number | null;
	longestSessionMin: number | null;
	longestSessionDate: Date | null;
	listeningMinutes: number;
	days: number;
};

export type HeadphoneSummary = {
	year: number;
	months: HeadphoneMonth[];
	overallAvgDb: number | null;
};

const monthFormatter = new Intl.DateTimeFormat(LOCALE, { month: 'long' });

function averageDb(rows: readonly HeadphoneRow[]): number | null {
	if (rows.length === 0) return null;
	if (AVERAGING_METHOD === 'arithmetic') {
		return rows.reduce((total, row) => total + row.avgDb * row.minutes, 0) /
			rows.reduce((total, row) => total + row.minutes, 0);
	}

	const totalWeight = rows.reduce((total, row) => total + row.minutes, 0);
	if (totalWeight === 0) return null;
	const weightedEnergy = rows.reduce(
		(total, row) => total + row.minutes * 10 ** (row.avgDb / 10),
		0
	);
	return 10 * Math.log10(weightedEnergy / totalWeight);
}

function emptyMonth(month: number): HeadphoneMonth {
	return {
		month,
		label: monthFormatter.format(new Date(HEADPHONE_YEAR, month, 1)),
		avgDb: null,
		maxDb: null,
		longestSessionMin: null,
		longestSessionDate: null,
		listeningMinutes: 0,
		days: 0
	};
}

export function buildHeadphoneSummary(rows: HeadphoneRow[]): HeadphoneSummary {
	const yearRows = rows.filter((row) => row.date.getFullYear() === HEADPHONE_YEAR);
	const months = Array.from({ length: 12 }, (_, month) => {
		const monthRows = yearRows.filter((row) => row.date.getMonth() === month);
		const monthSummary = emptyMonth(month);
		if (monthRows.length === 0) return monthSummary;

		let longestSession: HeadphoneRow | null = null;
		for (const row of monthRows) {
			if (
				row.longestMin !== null &&
				(longestSession === null ||
					row.longestMin > (longestSession.longestMin ?? -1) ||
					(row.longestMin === longestSession.longestMin &&
						row.date.getTime() < longestSession.date.getTime()))
			) {
				longestSession = row;
			}
		}

		return {
			...monthSummary,
			avgDb: averageDb(monthRows),
			maxDb: Math.max(...monthRows.map((row) => row.maxDb ?? Number.NEGATIVE_INFINITY)),
			longestSessionMin: longestSession?.longestMin ?? null,
			longestSessionDate: longestSession ? new Date(longestSession.date) : null,
			listeningMinutes: monthRows.reduce((total, row) => total + row.minutes, 0),
			days: new Set(monthRows.map((row) => row.date.getDate())).size
		};
	});

	if (yearRows.length === 0) {
		console.warn(`[Headphone data] No rows found for ${HEADPHONE_YEAR}.`);
	}

	return {
		year: HEADPHONE_YEAR,
		months,
		overallAvgDb: averageDb(yearRows)
	};
}
