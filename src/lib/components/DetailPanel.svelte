<script lang="ts">
	import type { GenreStat, MonthData } from '../data/types';

	type Selection = { month: MonthData; genre: GenreStat };
	type Props = {
		selection: Selection | null;
		onclose?: () => void;
	};

	let { selection, onclose }: Props = $props();

	function formatDuration(milliseconds: number): string {
		const totalMinutes = Math.round(milliseconds / 60_000);
		const hours = Math.floor(totalMinutes / 60);
		const minutes = totalMinutes % 60;
		if (hours === 0) return `${minutes} minutes`;
		return minutes === 0 ? `${hours} hours` : `${hours} hours ${minutes} minutes`;
	}
</script>

{#if selection}
	<aside
		class="detail-panel text-panel"
		style={`--genre-color: ${selection.genre.color};`}
		aria-live="polite"
		aria-labelledby="genre-detail-title"
	>
		<button class="close-button" type="button" aria-label="Close details" onclick={onclose}>×</button>
		<p class="month"><span>Month</span>{selection.month.label}</p>
		<h2 id="genre-detail-title">{selection.genre.genre === 'Sonstige' ? 'Other' : selection.genre.genre}</h2>
		<dl class="genre-stats">
			<div>
				<dt>Playtime</dt>
				<dd>{formatDuration(selection.genre.totalMs)}</dd>
			</div>
			<div>
				<dt>Most-listened-to band</dt>
				<dd>{selection.genre.topTrack.artist || 'No track data'}</dd>
			</div>
			<div>
				<dt>Most-listened-to song</dt>
				<dd>{selection.genre.topTrack.plays > 0 ? selection.genre.topTrack.title : 'No track data'}</dd>
			</div>
			<div>
				<dt>Play count</dt>
				<dd>
					{selection.genre.topTrack.plays}
					{selection.genre.topTrack.plays === 1 ? 'time' : 'times'}
				</dd>
			</div>
			<div>
				<dt>Total listening time</dt>
				<dd>{formatDuration(selection.genre.topTrack.ms)}</dd>
			</div>
		</dl>
	</aside>
{/if}

<style>
	.detail-panel.text-panel {
		position: absolute;
		z-index: 30;
		top: 50%;
		right: 0;
		width: min(370px, calc(100% - 32px));
		max-height: min(72vh, 760px);
		overflow-y: auto;
		padding: clamp(26px, 3vw, 38px);
		transform: translateY(-50%);
		animation: panel-enter 150ms ease-out both;
	}

	@keyframes panel-enter-mobile {
		from {
			opacity: 0;
			transform: scale(0.97);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	.detail-panel.text-panel h2 {
		margin: 0 30px 8px 0;
		color: var(--genre-color);
		font-family: 'Kavivanar', cursive;
		font-size: clamp(32px, 2.5vw, 42px);
		font-weight: 400;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	.detail-panel.text-panel p {
		margin: 16px 0 0;
		font-family: 'Khand', sans-serif;
		font-size: clamp(21px, 1.6vw, 24px);
		font-weight: 600;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}

	.detail-panel.text-panel p.month {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0 0 10px;
		color: rgb(255 255 255 / 78%);
		font-size: 19px;
		font-weight: 600;
	}

	.detail-panel.text-panel p.month span,
	.genre-stats dt {
		color: rgb(255 255 255 / 88%);
		font-family: 'Khand', sans-serif;
		font-size: clamp(19px, 1.4vw, 22px);
		font-weight: 600;
		line-height: 1.2;
	}

	.genre-stats {
		display: grid;
		gap: 14px;
		margin: 20px 0 0;
		font-family: 'Khand', sans-serif;
	}

	.genre-stats div {
		min-width: 0;
	}

	.genre-stats dt {
		margin: 0;
	}

	.genre-stats dd {
		margin: 2px 0 0;
		font-size: 22px;
		font-weight: 600;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	.close-button {
		position: absolute;
		top: 16px;
		right: 17px;
		width: 36px;
		height: 36px;
		border: 0;
		background: transparent;
		color: white;
		font: inherit;
		font-size: 32px;
		line-height: 1;
		cursor: pointer;
	}

	.close-button:hover,
	.close-button:focus-visible {
		color: #ffafa3;
	}

	.close-button:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}

	@keyframes panel-enter {
		from {
			opacity: 0;
			transform: translateY(-50%) scale(0.97);
		}
		to {
			opacity: 1;
			transform: translateY(-50%) scale(1);
		}
	}

	@media (max-width: 1100px) {
		.detail-panel.text-panel {
			position: relative;
			z-index: 30;
			top: auto;
			right: auto;
			left: auto;
			transform: none;
			width: min(100%, 760px);
			max-height: none;
			margin: 20px auto 0;
			padding: clamp(24px, 5vw, 36px);
			animation-name: panel-enter-mobile;
		}

		.detail-panel.text-panel h2 {
			font-size: clamp(30px, 5vw, 40px);
		}

		.detail-panel.text-panel p {
			font-size: clamp(20px, 3vw, 23px);
		}
	}

	@media (max-width: 520px) {
		.detail-panel.text-panel {
			width: calc(100% - 24px);
			margin-top: 16px;
			padding: 26px 22px;
		}

		.detail-panel.text-panel h2 {
			font-size: 30px;
		}

		.detail-panel.text-panel p {
			font-size: 20px;
			line-height: 1.35;
		}

		.detail-panel.text-panel p.month {
			font-size: 17px;
		}

		.detail-panel.text-panel p.month span,
		.genre-stats dt {
			font-size: 18px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.detail-panel {
			animation: none;
		}
	}
</style>
