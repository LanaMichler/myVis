import { csvParse } from 'd3-dsv';

export const COLUMNS = {
	date: 'date',
	avgDb: 'avg_level_dba_leq',
	maxDb: 'max_level_dba',
	longestMin: 'longest_session_minutes',
	minutes: 'listening_minutes'
} as const;

export type HeadphoneRow = {
	date: Date;
	avgDb: number;
	maxDb: number | null;
	longestMin: number | null;
	minutes: number;
};

type SkippedRows = {
	invalidDate: number;
	invalidAvgDb: number;
	invalidMaxDb: number;
};

export const headphoneLoadDiagnostics: {
	rowsByYear: Record<number, number>;
	skipped: SkippedRows;
	defaultedMinutes: number;
} = {
	rowsByYear: {},
	skipped: {
		invalidDate: 0,
		invalidAvgDb: 0,
		invalidMaxDb: 0
	},
	defaultedMinutes: 0
};

const csvFiles = import.meta.glob<string>('/src/lib/data/headphone/headphone_data.csv', {
	query: '?raw',
	import: 'default',
	eager: true
});

function parseNumber(value: string | undefined): number | null {
	if (value === undefined || value.trim() === '') return null;
	const parsed = Number(value.trim().replace(',', '.'));
	return Number.isFinite(parsed) ? parsed : null;
}

function parseDate(value: string | undefined): Date | null {
	const match = value?.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const date = new Date(year, month - 1, day);
	if (
		date.getFullYear() !== year ||
		date.getMonth() !== month - 1 ||
		date.getDate() !== day
	) {
		return null;
	}
	return date;
}

function loadFile(contents: string): HeadphoneRow[] {
	const parsed = csvParse(contents.replace(/^\uFEFF/, ''));
	if (parsed.length === 0) {
		console.warn('[Headphone data] CSV contains no data rows.');
		return [];
	}

	const columns = new Map(
		parsed.columns.map((name) => [name.trim().replace(/^\uFEFF/, ''), name])
	);
	const columnName = (column: (typeof COLUMNS)[keyof typeof COLUMNS]) => columns.get(column);
	const rows: HeadphoneRow[] = [];

	for (const row of parsed) {
		const date = parseDate(row[columnName(COLUMNS.date) ?? '']);
		if (!date) {
			headphoneLoadDiagnostics.skipped.invalidDate += 1;
			continue;
		}

		const avgDb = parseNumber(row[columnName(COLUMNS.avgDb) ?? '']);
		if (avgDb === null || avgDb <= 0 || avgDb > 140) {
			headphoneLoadDiagnostics.skipped.invalidAvgDb += 1;
			continue;
		}

		const maxDb = parseNumber(row[columnName(COLUMNS.maxDb) ?? '']);
		if (maxDb === null || maxDb <= 0 || maxDb > 140) {
			headphoneLoadDiagnostics.skipped.invalidMaxDb += 1;
			continue;
		}

		const parsedMinutes = parseNumber(row[columnName(COLUMNS.minutes) ?? '']);
		const minutes = parsedMinutes !== null && parsedMinutes > 0 ? parsedMinutes : 1;
		if (parsedMinutes === null || parsedMinutes <= 0) {
			headphoneLoadDiagnostics.defaultedMinutes += 1;
		}
		const longestMin = parseNumber(row[columnName(COLUMNS.longestMin) ?? '']);

		rows.push({
			date,
			avgDb,
			maxDb,
			longestMin: longestMin !== null && longestMin >= 0 ? longestMin : null,
			minutes
		});
		headphoneLoadDiagnostics.rowsByYear[date.getFullYear()] =
			(headphoneLoadDiagnostics.rowsByYear[date.getFullYear()] ?? 0) + 1;
	}

	return rows;
}

const fileEntries = Object.entries(csvFiles);
if (fileEntries.length === 0) {
	console.warn('[Headphone data] headphone_data.csv was not found.');
} else if (fileEntries[0]?.[1].trim() === '') {
	console.warn('[Headphone data] headphone_data.csv is empty.');
}

const rows = fileEntries.flatMap(([, contents]) =>
	contents.trim() === '' ? [] : loadFile(contents)
);

export function loadHeadphoneData(): HeadphoneRow[] {
	return rows;
}
