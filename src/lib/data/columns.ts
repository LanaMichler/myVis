export type Source = 'spotify' | 'apple';
export type DataField = 'timestamp' | 'track' | 'artist' | 'genre' | 'msPlayed';

export const SOURCE_PATTERNS = {
	spotify: /spotify/i,
	apple: /apple/i
} as const;

export const COLUMN_CANDIDATES: Record<Source, Record<DataField, readonly string[]>> = {
	spotify: {
		timestamp: ['ts', 'endTime'],
		track: ['master_metadata_track_name', 'trackName'],
		artist: ['master_metadata_album_artist_name', 'artistName'],
		genre: [],
		msPlayed: ['ms_played', 'msPlayed']
	},
	apple: {
		timestamp: ['Event Start Timestamp', 'ts', 'endTime'],
		track: ['Song Name', 'master_metadata_track_name', 'trackName'],
		artist: [
			'Artist Name',
			'Container Artist Name',
			'master_metadata_album_artist_name',
			'artistName'
		],
		genre: ['Genre'],
		msPlayed: ['Play Duration Milliseconds', 'ms_played', 'msPlayed']
	}
};
