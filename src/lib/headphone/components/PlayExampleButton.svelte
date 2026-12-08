<script lang="ts">
	import { onDestroy } from 'svelte';
	import songUrl from '#lib/data/example-song.mp3?url';
	import { createClipPlayer, type PlayerStatus } from '../audio/clipPlayer';

	const strings = {
		play: 'Play a short example',
		stop: 'Stop playback',
		loading: 'Loading audio…',
		error: 'Could not load audio. Try again.',
		guidance: 'For an immersive experience, use headphones at a comfortable listening level.',
		safetyNote: 'Listen briefly; prolonged exposure can damage your hearing.',
		playingAnnouncement: 'Audio example playing.',
		stoppedAnnouncement: 'Audio example stopped.',
		loadingAnnouncement: 'Loading audio example.',
		errorAnnouncement: 'Could not play audio example.'
	} as const;

	const player = createClipPlayer(songUrl);
	let status = $state<PlayerStatus>('idle');
	let announcement = $state('');
	const unsubscribe = player.subscribeStatus((nextStatus) => {
		status = nextStatus;
		announcement =
			nextStatus === 'loading'
				? strings.loadingAnnouncement
				: nextStatus === 'playing'
					? strings.playingAnnouncement
					: nextStatus === 'error'
						? strings.errorAnnouncement
						: announcement
							? strings.stoppedAnnouncement
							: '';
	});

	async function handleClick(): Promise<void> {
		await player.toggle();
	}

	onDestroy(() => {
		unsubscribe();
		player.dispose();
	});
</script>

<button
	class="example-button"
	class:playing={status === 'playing'}
	type="button"
	aria-label={status === 'playing' ? strings.stop : strings.play}
	aria-pressed={status === 'playing'}
	disabled={status === 'loading'}
	onclick={handleClick}
>
		{#if status === 'loading'}
		<span class="status-icon loading-icon" aria-hidden="true"></span>
			<span class="button-copy">{strings.loading}</span>
	{:else if status === 'playing'}
		<span class="status-icon pause-icon" aria-hidden="true"><i></i><i></i></span>
			<span class="button-copy">{strings.stop}</span>
	{:else}
		<span class="status-icon play-icon" aria-hidden="true"></span>
		<span class="button-copy">{status === 'error' ? strings.error : strings.play}</span>
			{/if}
			{#if status === 'idle' || status === 'playing'}
		<span class="warning-copy">{strings.guidance}</span>
		<span class="safety-note">{strings.safetyNote}</span>
			{/if}
	</button>
	<span class="visually-hidden" role="status" aria-live="polite">
		{announcement}
	</span>

	<style>
		.example-button {
			display: flex;
			max-width: calc(100% - 32px);
			min-height: 56px;
			align-items: center;
			justify-content: center;
			flex-wrap: wrap;
			gap: 12px;
			margin: 16px auto 0;
			padding: 8px 12px;
			border: 0;
			background: transparent;
			color: #fff;
			font-family: 'Kavivanar', cursive;
			font-size: 24px;
			cursor: pointer;
			transition: color 160ms ease;
		}

		.example-button:hover:not(:disabled) {
			color: #ffafa3;
		}

	.example-button:focus-visible {
		outline: 3px solid #ffafa3;
		outline-offset: 4px;
	}

	.example-button:disabled {
		cursor: wait;
		opacity: 0.8;
	}

	.button-copy {
		display: grid;
		gap: 0;
		text-align: left;
	}

	.warning-copy,
	.safety-note {
		flex-basis: 100%;
		margin-left: 32px;
		color: #ffafa3;
		line-height: 1;
	}

	.warning-copy {
		font-size: 20px;
	}

	.safety-note {
		font-size: 16px;
	}

	.status-icon {
		display: inline-block;
		flex: 0 0 auto;
	}

	.play-icon {
		width: 0;
		height: 0;
		margin-left: 4px;
		border-top: 11px solid transparent;
		border-bottom: 11px solid transparent;
		border-left: 16px solid currentColor;
	}

	.pause-icon {
		display: inline-flex;
		height: 20px;
		gap: 5px;
	}

	.pause-icon i {
		width: 5px;
		border-radius: 1px;
		background: currentColor;
	}

	.loading-icon {
		width: 18px;
		height: 18px;
		border: 2px solid rgb(255 255 255 / 35%);
		border-top-color: #fff;
		border-radius: 50%;
		animation: spin 700ms linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		clip-path: inset(50%);
	}

	@media (prefers-reduced-motion: reduce) {
		.example-button,
		.loading-icon {
			transition: none;
			animation-duration: 1.5s;
		}
	}
</style>
