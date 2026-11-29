import type { Source } from './columns';

export type Play = {
	timestamp: Date;
	track: string;
	artist: string;
	genre: string;
	msPlayed: number;
	source: Source;
};

export type TopTrack = {
	title: string;
	artist: string;
	plays: number;
	ms: number;
};

export type GenreStat = {
	genre: string;
	color: string;
	totalMs: number;
	plays: number;
	appleShare: number;
	topTrack: TopTrack;
	family: string;
};

export type MonthData = {
	month: number;
	label: string;
	totalMs: number;
	source: Source | 'mixed';
	appleShare: number;
	genres: GenreStat[];
};
