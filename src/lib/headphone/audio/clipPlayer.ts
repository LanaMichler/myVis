export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'error';

export type ClipOptions = {
	clipSeconds: number;
	fadeInMs: number;
	fadeOutMs: number;
	targetRms: number;
	maxNormGain: number;
	silenceRms: number;
	maxStartTries: number;
};

export type ClipPlayer = {
	toggle(): Promise<void>;
	stop(): void;
	dispose(): void;
	subscribeStatus(cb: (status: PlayerStatus) => void): () => void;
	subscribeLevels(cb: (bands: number[]) => void): () => void;
};

const playerStatusSubscribers = new Set<(status: PlayerStatus) => void>();
const playerLevelSubscribers = new Set<(bands: number[]) => void>();
let latestPlayerStatus: PlayerStatus = 'idle';

export function subscribePlayerStatus(callback: (status: PlayerStatus) => void): () => void {
	playerStatusSubscribers.add(callback);
	callback(latestPlayerStatus);
	return () => playerStatusSubscribers.delete(callback);
}

export function subscribePlayerLevels(callback: (bands: number[]) => void): () => void {
	playerLevelSubscribers.add(callback);
	return () => playerLevelSubscribers.delete(callback);
}

export const CLIP_SECONDS = 10;
export const FADE_IN_MS = 250;
export const FADE_OUT_MS = 400;
export const TARGET_RMS = 0.2;
export const MAX_NORM_GAIN = 4;
export const SILENCE_RMS = 0.01;
export const MAX_START_TRIES = 5;

const DEFAULT_OPTIONS: ClipOptions = {
	clipSeconds: CLIP_SECONDS,
	fadeInMs: FADE_IN_MS,
	fadeOutMs: FADE_OUT_MS,
	targetRms: TARGET_RMS,
	maxNormGain: MAX_NORM_GAIN,
	silenceRms: SILENCE_RMS,
	maxStartTries: MAX_START_TRIES
};

function rmsForWindow(buffer: AudioBuffer, offset: number, duration: number): number {
	const startFrame = Math.floor(offset * buffer.sampleRate);
	const endFrame = Math.min(buffer.length, Math.ceil((offset + duration) * buffer.sampleRate));
	const channelCount = buffer.numberOfChannels;
	const frameCount = endFrame - startFrame;
	if (frameCount <= 0 || channelCount <= 0) return 0;

	let sumSquares = 0;
	for (let frame = startFrame; frame < endFrame; frame += 1) {
		let mixedSample = 0;
		for (let channel = 0; channel < channelCount; channel += 1) {
			mixedSample += buffer.getChannelData(channel)[frame] ?? 0;
		}
		mixedSample /= channelCount;
		sumSquares += mixedSample * mixedSample;
	}
	return Math.sqrt(sumSquares / frameCount);
}

export function createClipPlayer(
	url: string,
	options: Partial<ClipOptions> = {}
): ClipPlayer {
	const config = { ...DEFAULT_OPTIONS, ...options };
	const statusSubscribers = new Set<(status: PlayerStatus) => void>();
	const levelSubscribers = new Set<(bands: number[]) => void>();
	let status: PlayerStatus = 'idle';
	let context: AudioContext | null = null;
	let bufferPromise: Promise<AudioBuffer> | null = null;
	let source: AudioBufferSourceNode | null = null;
	let fadeGain: GainNode | null = null;
	let disposed = false;
	let requestId = 0;
	let visibilityListening = false;
	let analyser: AnalyserNode | null = null;
	let frequencyData: Uint8Array<ArrayBuffer> | null = null;
	let animationFrame: number | null = null;
	let levelsActive = false;

	function setStatus(nextStatus: PlayerStatus): void {
		status = nextStatus;
		latestPlayerStatus = status;
		for (const subscriber of statusSubscribers) subscriber(status);
		for (const subscriber of playerStatusSubscribers) subscriber(status);
	}

	function publishLevels(bands: number[]): void {
		for (const subscriber of levelSubscribers) subscriber(bands);
		for (const subscriber of playerLevelSubscribers) subscriber(bands);
	}

	function stopLevelAnimation(): void {
		levelsActive = false;
		if (animationFrame !== null) {
			cancelAnimationFrame(animationFrame);
			animationFrame = null;
		}
		analyser = null;
		frequencyData = null;
		publishLevels(Array(12).fill(0));
	}

	function readFrequencyBands(): number[] {
		if (!context || !analyser || !frequencyData) return Array(12).fill(0);
		const data = frequencyData;
		analyser.getByteFrequencyData(data);
		const binWidth = context.sampleRate / analyser.fftSize;
		return Array.from({ length: 12 }, (_, band) => {
			const lowerFrequency = 60 * (8000 / 60) ** (band / 12);
			const upperFrequency = 60 * (8000 / 60) ** ((band + 1) / 12);
			const firstBin = Math.min(
				data.length - 1,
				Math.floor(lowerFrequency / binWidth)
			);
			const afterLastBin = Math.min(
				data.length,
				Math.max(firstBin + 1, Math.ceil(upperFrequency / binWidth))
			);
			let maximum = 0;
			for (let bin = firstBin; bin < afterLastBin; bin += 1) {
				maximum = Math.max(maximum, data[bin] ?? 0);
			}
			return Math.pow(maximum / 255, 1.5);
		});
	}

	function animateLevels(): void {
		if (!levelsActive) return;
		publishLevels(readFrequencyBands());
		animationFrame = requestAnimationFrame(animateLevels);
	}

	function handleVisibilityChange(): void {
		if (document.visibilityState === 'hidden') stop();
	}

	function ensureVisibilityListener(): void {
		if (visibilityListening) return;
		document.addEventListener('visibilitychange', handleVisibilityChange);
		visibilityListening = true;
	}

	async function loadBuffer(audioContext: AudioContext): Promise<AudioBuffer> {
		if (!bufferPromise) {
			bufferPromise = fetch(url)
				.then((response) => {
					if (!response.ok) {
						throw new Error(`Audio request failed with HTTP ${response.status}`);
					}
					return response.arrayBuffer();
				})
				.then((data) => audioContext.decodeAudioData(data));
		}
		return bufferPromise;
	}

	function chooseExcerpt(audioBuffer: AudioBuffer): { offset: number; duration: number; rms: number } {
		const duration = Math.min(config.clipSeconds, audioBuffer.duration);
		const maxOffset = Math.max(0, audioBuffer.duration - duration);
		let candidate = { offset: 0, duration, rms: 0 };
		for (let attempt = 0; attempt < config.maxStartTries; attempt += 1) {
			const offset = Math.random() * maxOffset;
			const rms = rmsForWindow(audioBuffer, offset, duration);
			candidate = { offset, duration, rms };
			if (rms >= config.silenceRms) break;
		}
		return candidate;
	}

	function connectAndPlay(audioBuffer: AudioBuffer): void {
		if (!context) throw new Error('Audio context is unavailable.');

		const excerpt = chooseExcerpt(audioBuffer);
		const normalizationGain = context.createGain();
		const nextFadeGain = context.createGain();
		const compressor = context.createDynamicsCompressor();
		const nextAnalyser = context.createAnalyser();
		const nextSource = context.createBufferSource();

		normalizationGain.gain.value =
			excerpt.rms > 0
				? Math.min(config.targetRms / excerpt.rms, config.maxNormGain)
				: config.maxNormGain;
		const fadeInSeconds = Math.min(config.fadeInMs / 1000, excerpt.duration / 2);
		const fadeOutSeconds = Math.min(config.fadeOutMs / 1000, excerpt.duration / 2);
		const fadeInEnd = context.currentTime + fadeInSeconds;
		const fadeOutStart = Math.max(
			fadeInEnd,
			context.currentTime + excerpt.duration - fadeOutSeconds
		);
		nextFadeGain.gain.setValueAtTime(0, context.currentTime);
		nextFadeGain.gain.linearRampToValueAtTime(1, fadeInEnd);
		nextFadeGain.gain.setValueAtTime(1, fadeOutStart);
		nextFadeGain.gain.linearRampToValueAtTime(0, context.currentTime + excerpt.duration);

		compressor.threshold.value = -3;
		compressor.knee.value = 0;
		compressor.ratio.value = 20;
		compressor.attack.value = 0.003;
		compressor.release.value = 0.1;
		nextAnalyser.fftSize = 1024;
		nextAnalyser.smoothingTimeConstant = 0.8;

		nextSource.buffer = audioBuffer;
		nextSource.connect(normalizationGain);
		normalizationGain.connect(nextFadeGain);
		nextFadeGain.connect(compressor);
		compressor.connect(nextAnalyser);
		nextAnalyser.connect(context.destination);
		nextSource.onended = () => {
			nextSource.onended = null;
			if (source === nextSource) stopLevelAnimation();
			nextSource.disconnect();
			normalizationGain.disconnect();
			nextFadeGain.disconnect();
			compressor.disconnect();
			nextAnalyser.disconnect();
			if (source === nextSource) {
				source = null;
				fadeGain = null;
				setStatus('idle');
			}
		};

		source = nextSource;
		fadeGain = nextFadeGain;
		try {
			nextSource.start(0, excerpt.offset, excerpt.duration);
		} catch (error) {
			nextSource.onended = null;
			nextSource.disconnect();
			normalizationGain.disconnect();
			nextFadeGain.disconnect();
			compressor.disconnect();
			nextAnalyser.disconnect();
			source = null;
			fadeGain = null;
			throw error;
		}
		setStatus('playing');
		analyser = nextAnalyser;
		frequencyData = new Uint8Array(new ArrayBuffer(nextAnalyser.frequencyBinCount));
		levelsActive = true;
		animationFrame = requestAnimationFrame(animateLevels);
	}

	function stop(): void {
		if (status === 'loading') {
			requestId += 1;
			setStatus('idle');
		}
		if (!context || !source || !fadeGain) return;

		stopLevelAnimation();
		const activeSource = source;
		const now = context.currentTime;
		const fadeOutSeconds = config.fadeOutMs / 1000;
		fadeGain.gain.cancelAndHoldAtTime(now);
		fadeGain.gain.linearRampToValueAtTime(0, now + fadeOutSeconds);
		activeSource.stop(now + fadeOutSeconds);
	}

	async function toggle(): Promise<void> {
		if (disposed || status === 'loading') return;
		if (status === 'playing') {
			stop();
			return;
		}

		const thisRequest = ++requestId;
		setStatus('loading');
		try {
			// The page cannot know real sound pressure level; this sample is only as loud as the device volume allows.
			if (!context) {
				if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') {
					throw new Error('Web Audio is not supported by this browser.');
				}
				context = new window.AudioContext();
			}
			ensureVisibilityListener();
			await context.resume();
			const audioBuffer = await loadBuffer(context);
			if (disposed || thisRequest !== requestId) return;
			connectAndPlay(audioBuffer);
		} catch (error) {
			if (thisRequest !== requestId || disposed) return;
			console.error('[Headphone audio] Could not play audio sample:', error);
			setStatus('error');
		}
	}

	function dispose(): void {
		if (disposed) return;
		disposed = true;
		requestId += 1;
		stopLevelAnimation();
		if (visibilityListening && typeof document !== 'undefined') {
			document.removeEventListener('visibilitychange', handleVisibilityChange);
			visibilityListening = false;
		}
		if (source && context) {
			try {
				source.stop();
			} catch (error) {
				console.error('[Headphone audio] Could not stop source during disposal:', error);
			}
			source.disconnect();
			source = null;
		}
		fadeGain = null;
		if (context) {
			const closingContext = context;
			context = null;
			void closingContext.close().catch((error: unknown) => {
				console.error('[Headphone audio] Could not close audio context:', error);
			});
		}
		statusSubscribers.clear();
		levelSubscribers.clear();
		setStatus('idle');
	}

	return {
		toggle,
		stop,
		dispose,
		subscribeStatus(callback) {
			statusSubscribers.add(callback);
			callback(status);
			return () => statusSubscribers.delete(callback);
		},
		subscribeLevels(callback) {
			levelSubscribers.add(callback);
			return () => levelSubscribers.delete(callback);
		}
	};
}
