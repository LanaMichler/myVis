<script lang="ts">
	import { onDestroy } from 'svelte';
	import { GENRE_FAMILY_COLORS } from '../data/genres';
	import type { MonthData } from '../data/types';

	type Props = {
		months: MonthData[];
		switchMonth: number;
		activeMonth: number;
		playing?: boolean;
		onactivechange?: (month: number) => void;
	};

	let {
		months,
		switchMonth,
		activeMonth = $bindable(0),
		playing = $bindable(false),
		onactivechange
	}: Props = $props();
	let interval: ReturnType<typeof setInterval> | undefined;
	const monthCount = 12;
	let activeFamilies = $derived(
		[
			...new Set(
				(months[activeMonth]?.genres ?? []).map((genre) =>
					genre.family === 'Sonstige' ? 'Other' : genre.family
				)
			)
		]
	);

	function isGenreFamily(family: string): family is keyof typeof GENRE_FAMILY_COLORS {
		return Object.hasOwn(GENRE_FAMILY_COLORS, family === 'Other' ? 'Sonstige' : family);
	}

	function familyColor(family: string): string {
		return GENRE_FAMILY_COLORS[
			(isGenreFamily(family) ? family : family === 'Other' ? 'Sonstige' : 'Unknown')
		];
	}

	function setMonth(value: number): void {
		activeMonth = Math.max(0, Math.min(monthCount - 1, value));
		onactivechange?.(activeMonth);
	}

	function markerPosition(month: number): string {
		return `${((month + 0.5) / monthCount) * 100}%`;
	}

	function handleRangeInput(event: Event): void {
		const input = event.currentTarget;
		if (input instanceof HTMLInputElement) setMonth(Number(input.value));
	}

	function sourceForMonth(month: number): 'spotify' | 'apple' {
		return month < switchMonth ? 'spotify' : 'apple';
	}

	$effect(() => {
		if (!playing) {
			if (interval) clearInterval(interval);
			interval = undefined;
			return;
		}

		interval = setInterval(() => {
			setMonth((activeMonth + 1) % monthCount);
		}, 800);
		return () => {
			if (interval) clearInterval(interval);
			interval = undefined;
		};
	});

	onDestroy(() => {
		if (interval) clearInterval(interval);
	});
</script>

<div class="timeline" aria-label="Timeline from January to December">
	<div class="timeline-track">
		<div class="timeline-line" aria-hidden="true"></div>
		<div class="timeline-arrow timeline-arrow-left" aria-hidden="true"></div>
		<div class="timeline-arrow timeline-arrow-right" aria-hidden="true"></div>
		<div class="timeline-input-area">
			{#if switchMonth < monthCount}
				<div
					class="switch-marker"
					class:near-start={switchMonth < 2}
					class:near-end={switchMonth > 9}
					style={`left: ${markerPosition(switchMonth)}`}
				>
					<span>Switched to Apple Music</span>
				</div>
			{/if}
			<div
				class="month-pill"
				style={`left: ${markerPosition(activeMonth)}`}
				aria-hidden="true"
			></div>
			<input
				class="month-range"
				type="range"
				min="0"
				max={monthCount - 1}
				step="1"
				value={activeMonth}
				aria-label="Select month"
				aria-valuetext={months[activeMonth]?.label ?? 'January'}
				oninput={handleRangeInput}
				onkeydown={(event) => {
					if (event.key === 'ArrowLeft') setMonth(activeMonth - 1);
					if (event.key === 'ArrowRight') setMonth(activeMonth + 1);
				}}
			/>
		</div>
	</div>
	<div class="timeline-month-labels" aria-hidden="true">
		{#each months as month}
			<span class:current={month.month === activeMonth}>{month.label.slice(0, 3)}</span>
		{/each}
	</div>
	<div class="month-source-markers" aria-label="Music source for each month">
		{#each months as month}
			<div class="month-source">
				<img
					src={sourceForMonth(month.month) === 'spotify'
						? '/images/spotify-logo.png'
						: '/images/apple-logo.png'}
					alt={sourceForMonth(month.month) === 'spotify' ? 'Spotify' : 'Apple Music'}
					title={`${month.label}: ${sourceForMonth(month.month) === 'spotify' ? 'Spotify' : 'Apple Music'}`}
				/>
			</div>
		{/each}
	</div>
	<div class="active-source">
		<span class="active-month-name">{months[activeMonth]?.label ?? 'January'}</span>
		{#if months[activeMonth]?.source === 'mixed'}
			<span class="source-badge" aria-label="Mixed music sources">
				<img src="/images/spotify-logo.png" alt="Spotify" />
				<span>{Math.round((1 - (months[activeMonth]?.appleShare ?? 0)) * 100)}%</span>
				<img src="/images/apple-logo.png" alt="Apple Music" />
				<span>{Math.round((months[activeMonth]?.appleShare ?? 0) * 100)}%</span>
			</span>
		{:else}
			{@const activeSource = months[activeMonth]?.source === 'apple' ? 'apple' : 'spotify'}
			<span class="source-badge">
				<img
					src={activeSource === 'apple' ? '/images/apple-logo.png' : '/images/spotify-logo.png'}
					alt={activeSource === 'apple' ? 'Apple Music' : 'Spotify'}
				/>
				<span>{activeSource === 'apple' ? 'Apple Music' : 'Spotify'}</span>
			</span>
		{/if}
	</div>
	<div class="genre-legend" aria-label="Genre colors">
		{#each activeFamilies as family (family)}
			<div class="family-item">
				<span
					class="family-swatch"
					style={`--family-color: ${familyColor(family)}`}
				></span>
				<span>{family}</span>
			</div>
		{/each}
	</div>
</div>

<style>
	.timeline {
		position: relative;
		width: 100%;
		margin: var(--timeline-gap, 12px) auto 0;
		font-family: 'Khand', sans-serif;
		--timeline-marker-inset: 70px;
	}

	.timeline-track {
		position: relative;
		height: 58px;
		margin: 0;
	}

	.timeline-line {
		position: absolute;
		top: 24px;
		right: calc(var(--timeline-marker-inset) + 4.166667% - 18px);
		left: calc(var(--timeline-marker-inset) + 4.166667% - 18px);
		height: 9px;
		background: #fff;
		clip-path: polygon(
			0 38%, 3% 0, 6% 65%, 10% 18%, 14% 55%, 18% 0, 22% 70%, 27% 12%, 32% 58%,
			37% 0, 42% 72%, 47% 20%, 52% 62%, 57% 0, 62% 70%, 67% 16%, 72% 60%,
			77% 0, 82% 66%, 87% 14%, 92% 56%, 97% 0, 100% 50%, 97% 100%, 95% 58%, 0 62%
		);
	}

	.timeline-arrow {
		position: absolute;
		top: 18px;
		z-index: 1;
		width: 17px;
		height: 17px;
		border-top: 5px solid white;
		border-right: 5px solid white;
	}

	.timeline-arrow-left {
		left: calc(var(--timeline-marker-inset) + 4.166667% - 26px);
		transform: rotate(-135deg);
	}

	.timeline-arrow-right {
		right: calc(var(--timeline-marker-inset) + 4.166667% - 26px);
		transform: rotate(45deg);
	}

	.timeline-input-area {
		position: absolute;
		inset: 0 var(--timeline-marker-inset);
	}

	.switch-marker {
		position: absolute;
		top: 17px;
		z-index: 2;
		width: 4px;
		height: 23px;
		background: #ff9a62;
	}

	.switch-marker span {
		position: absolute;
		top: 25px;
		left: 50%;
		transform: translateX(-50%);
		padding: 2px 8px;
		border-radius: 2px;
		background: #211313;
		color: #ffb078;
		font-size: 13px;
		line-height: 1.1;
		white-space: nowrap;
		pointer-events: none;
	}

	.switch-marker.near-start span {
		left: 0;
		transform: none;
	}

	.switch-marker.near-end span {
		right: 0;
		left: auto;
		transform: none;
	}

	.month-pill {
		position: absolute;
		top: 14px;
		z-index: 3;
		width: 10px;
		height: 29px;
		transform: translateX(-50%);
		border-radius: 5px;
		background: #ff9a8a;
		pointer-events: none;
		transition: left 180ms ease, height 180ms ease;
	}

	.month-range {
		position: absolute;
		inset: 0;
		z-index: 4;
		left: 4.166667%;
		right: auto;
		width: 91.666666%;
		height: 58px;
		margin: 0;
		opacity: 0;
		appearance: none;
		cursor: grab;
		touch-action: none;
	}

	.month-range::-webkit-slider-thumb {
		width: 1px;
		height: 1px;
		appearance: none;
		background: transparent;
	}

	.month-range::-moz-range-thumb {
		width: 1px;
		height: 1px;
		border: 0;
		background: transparent;
	}

	.month-range:active {
		cursor: grabbing;
	}

	.month-range:focus-visible {
		opacity: 0.01;
		outline: 3px solid #fff;
		outline-offset: 3px;
	}

	.timeline-track:has(.month-range:focus-visible) .month-pill {
		outline: 2px solid white;
		outline-offset: 3px;
	}

	.month-source-markers,
	.timeline-month-labels {
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		margin: 0 var(--timeline-marker-inset);
		text-align: center;
	}

	.timeline-month-labels {
		margin-top: -1px;
	}

	.month-source-markers {
		margin-top: 3px;
	}

	.month-source {
		display: grid;
		min-width: 0;
		place-items: center;
	}

	.month-source img {
		width: 24px;
		height: 24px;
		object-fit: contain;
	}

	.timeline-month-labels {
		margin-top: 3px;
		color: #f3ecec;
		font-size: 17px;
		font-weight: 700;
		line-height: 1.1;
		text-shadow: 0 1px 3px rgb(0 0 0 / 85%);
	}

	.timeline-month-labels .current {
		color: #ffafa3;
		font-weight: 700;
	}

	.active-source {
		display: flex;
		min-height: 34px;
		align-items: center;
		justify-content: center;
		gap: 12px;
		margin-top: 4px;
	}

	.active-month-name {
		font-size: 21px;
		text-shadow: 0 1px 3px rgb(0 0 0 / 85%);
	}

	.source-badge {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 9px;
		border: 1px solid rgb(255 255 255 / 35%);
		border-radius: 999px;
		background: rgb(25 12 13 / 45%);
		font-size: 14px;
		font-weight: 600;
		line-height: 1;
	}

	.source-badge img {
		width: 18px;
		height: 18px;
		object-fit: contain;
	}

	.genre-legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 10px 22px;
		margin: 10px auto 0;
		color: #f3ecec;
		font-size: 15px;
		font-weight: 600;
		line-height: 1;
		text-shadow: 0 1px 3px rgb(0 0 0 / 85%);
	}

	.family-item {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-height: 24px;
		white-space: nowrap;
	}

	.family-swatch {
		width: 15px;
		height: 15px;
		border-radius: 4px;
		background: var(--family-color);
		box-shadow: 0 0 5px color-mix(in srgb, var(--family-color) 45%, transparent);
	}

	@media (max-width: 500px) {
		.timeline-track {
			height: 54px;
		}

		.timeline-line {
			top: 23px;
		}

		.timeline-arrow {
			top: 17px;
			width: 15px;
			height: 15px;
		}

		.month-pill {
			top: 13px;
			width: 9px;
			height: 27px;
		}

		.month-range {
			left: 4.166667%;
			right: auto;
			width: 91.666666%;
			height: 54px;
		}

		.month-source-markers,
		.timeline-month-labels {
			margin-right: var(--timeline-marker-inset);
			margin-left: var(--timeline-marker-inset);
		}

		.month-source img {
			width: 22px;
			height: 22px;
		}

		.timeline-month-labels {
			font-size: 15px;
			font-weight: 700;
		}

		.genre-legend {
			gap: 8px 14px;
			padding: 10px 12px;
			font-size: 13px;
		}

		.family-swatch {
			width: 14px;
			height: 14px;
		}

		.switch-marker span {
			max-width: 130px;
			font-size: 11px;
			white-space: normal;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.month-pill {
			transition: none;
		}
	}
</style>
