<script module lang="ts">
	export const START_ANGLE = 150;
	export const END_ANGLE = 390;
	export const R_INNER = 364;
	export const R_MIN = 42;
	export const R_MAX = 600;
	export const SCALE_MODE: 'global' | 'perMonth' = 'global';
	export const VIEWBOX_PADDING = 24;
	export const EAR_SCALE = 0.58;
	export const EAR_OFFSET_Y = -R_INNER * 0.08;
	export const PLAY_OFFSET_Y = EAR_OFFSET_Y + EAR_SCALE * R_INNER;
	const MAX_LABEL_WIDTH = 260;

	export function computeBarPolygon(index: number, length: number, slotCount: number): string {
		const randomA = Math.sin((index + 1) * 127.1) * 43758.5453;
		const randomB = Math.sin((index + 1) * 269.5) * 24634.6345;
		const jitter = (randomA - Math.floor(randomA) - 0.5) * 4;
		const lean = (randomB - Math.floor(randomB) - 0.5) * 12;
		const angle =
			((START_ANGLE +
				((index + 0.5) / Math.max(1, slotCount)) * (END_ANGLE - START_ANGLE) +
				jitter) *
				Math.PI) /
			180;
		const radialX = Math.cos(angle);
		const radialY = Math.sin(angle);
		const tangentX = -radialY;
		const tangentY = radialX;
		const baseRadius = R_INNER;
		const tipRadius = R_INNER + Math.max(2, length);
		const shoulderRadius = Math.max(baseRadius + 1, tipRadius - Math.min(24, length * 0.25));
		const slotArc = (R_INNER * ((END_ANGLE - START_ANGLE) * Math.PI / 180)) / Math.max(1, slotCount);
		const halfWidth = Math.max(22, Math.min(104, slotArc * 0.4));
		const points = [
			[baseRadius * radialX - halfWidth * tangentX, baseRadius * radialY - halfWidth * tangentY],
			[
				shoulderRadius * radialX - (halfWidth * 0.7) * tangentX,
				shoulderRadius * radialY - (halfWidth * 0.7) * tangentY
			],
			[tipRadius * radialX + lean * tangentX, tipRadius * radialY + lean * tangentY],
			[
				shoulderRadius * radialX + (halfWidth * 0.75) * tangentX,
				shoulderRadius * radialY + (halfWidth * 0.75) * tangentY
			],
			[baseRadius * radialX + halfWidth * tangentX, baseRadius * radialY + halfWidth * tangentY]
		];
		return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
	}

	export function computeViewBox(slotCount: number): string {
		let minX = Number.POSITIVE_INFINITY;
		let maxX = Number.NEGATIVE_INFINITY;
		let minY = Number.POSITIVE_INFINITY;
		let maxY = Number.NEGATIVE_INFINITY;

		for (let index = 0; index < slotCount; index += 1) {
			for (const point of computeBarPolygon(index, R_MAX, slotCount).split(' ')) {
				const [x, y] = point.split(',').map(Number);
				if (x === undefined || y === undefined) continue;
				minX = Math.min(minX, x);
				maxX = Math.max(maxX, x);
				minY = Math.min(minY, y);
				maxY = Math.max(maxY, y);
			}
		}

		if (!Number.isFinite(minX)) {
			minX = -R_INNER;
			maxX = R_INNER;
			minY = -R_INNER;
			maxY = R_INNER / 2;
		}

		minX = Math.min(minX, -(R_INNER + R_MAX + MAX_LABEL_WIDTH + 28));
		maxX = Math.max(maxX, R_INNER + R_MAX + MAX_LABEL_WIDTH + 28);
		minY = Math.min(minY, -(R_INNER + R_MAX + 48));
		maxY += 24;

		const left = Math.floor(minX - VIEWBOX_PADDING);
		const top = Math.floor(minY - VIEWBOX_PADDING);
		const width = Math.ceil(maxX - minX + VIEWBOX_PADDING * 2);
		const height = Math.ceil(maxY - minY + VIEWBOX_PADDING * 2);
		return `${left} ${top} ${width} ${height}`;
	}
</script>

<script lang="ts">
	import { scaleSqrt } from 'd3-scale';
	import { untrack } from 'svelte';
	import type { GenreStat, MonthData } from '../data/types';

	type Selection = { month: MonthData; genre: GenreStat };
	type Props = {
		data: MonthData[];
		genreOrder: string[];
		maxGenreMs: number;
		activeMonth: number;
		playing: boolean;
		onselect?: (selection: Selection | null, anchor?: { x: number; y: number }) => void;
		ontoggleplay?: () => void;
	};

	let { data, genreOrder, maxGenreMs, activeMonth, playing, onselect, ontoggleplay }: Props = $props();
	let hoveredGenre = $state<string | null>(null);
	let focusedGenre = $state<string | null>(null);
	let selectedGenre = $state<string | null>(null);
	let displayLengths = $state<Record<string, number>>({});
	let animationFrame = 0;
	let initialized = false;

	const TRANSITION_MS = 500;
	let currentMonth = $derived(data.find((month) => month.month === activeMonth) ?? data[0]);
	const chartAnimationScale = $derived(
		scaleSqrt<number>()
			.domain([
				0,
				SCALE_MODE === 'perMonth'
					? Math.max(1, ...(currentMonth?.genres ?? []).map((genre) => genre.totalMs))
					: Math.max(1, maxGenreMs)
			])
			.range([R_MIN, R_MAX])
			.clamp(true)
	);
	let currentStats = $derived<Record<string, GenreStat>>(
		Object.fromEntries((currentMonth?.genres ?? []).map((genre) => [genre.genre, genre]))
	);
	let currentViewBox = $derived(computeViewBox(genreOrder.length));
	let viewBoxValues = $derived(currentViewBox.split(' ').map(Number));
	let overlayLeft = $derived(
		(viewBoxValues[0] !== undefined && viewBoxValues[2]
			? ((-viewBoxValues[0]) / viewBoxValues[2]) * 100
			: 50)
	);
	let overlayTop = $derived(
		(viewBoxValues[1] !== undefined && viewBoxValues[3]
			? ((PLAY_OFFSET_Y - viewBoxValues[1]) / viewBoxValues[3]) * 100
			: 50)
	);
	let earSize = EAR_SCALE * 2 * R_INNER;
	let selectedStat = $derived(
		selectedGenre === null ? undefined : currentStats[selectedGenre]
	);

	function targetLength(genre: string): number {
		const stat = currentStats[genre];
		return stat ? chartAnimationScale(stat.totalMs) : 2;
	}

	$effect(() => {
		const order = [...genreOrder];
		const targetLengths = order.map(targetLength);
		const previousLengths = untrack(() =>
			order.map((genre) => displayLengths[genre] ?? (initialized ? 2 : 0))
		);
		if (!initialized) {
			initialized = true;
			displayLengths = Object.fromEntries(
				order.map((genre, index) => [genre, targetLengths[index] ?? 2])
			);
			return;
		}

		if (animationFrame) cancelAnimationFrame(animationFrame);
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			displayLengths = Object.fromEntries(order.map((genre, index) => [genre, targetLengths[index] ?? 2]));
			return;
		}

		const startedAt = performance.now();
		const animate = (now: number) => {
			const progress = Math.min(1, (now - startedAt) / TRANSITION_MS);
			const eased = 1 - (1 - progress) ** 3;
			displayLengths = Object.fromEntries(
				order.map((genre, index) => [
					genre,
					(previousLengths[index] ?? 0) +
						((targetLengths[index] ?? 2) - (previousLengths[index] ?? 0)) * eased
				])
			);
			if (progress < 1) animationFrame = requestAnimationFrame(animate);
		};
		animationFrame = requestAnimationFrame(animate);
		return () => cancelAnimationFrame(animationFrame);
	});

	$effect(() => {
		if (!selectedGenre) return;
		const month = currentMonth;
		const genre = selectedStat;
		const index = genreOrder.indexOf(selectedGenre);
		if (month && genre) {
			requestAnimationFrame(() => onselect?.({ month, genre }, index >= 0 ? getAnchor(index) : undefined));
		}
		else {
			selectedGenre = null;
			onselect?.(null);
		}
	});

	function angleFor(index: number): number {
		const randomValue = Math.sin((index + 1) * 127.1) * 43758.5453;
		const jitter = (randomValue - Math.floor(randomValue) - 0.5) * 4;
		return (
			(START_ANGLE +
				((index + 0.5) / Math.max(1, genreOrder.length)) * (END_ANGLE - START_ANGLE) +
				jitter) *
			Math.PI /
			180
		);
	}

	function labelPosition(index: number, length: number, stat: GenreStat) {
		const angle = angleFor(index);
		const radius = R_INNER + length + 8;
		const x = Math.cos(angle) * radius;
		const y = Math.sin(angle) * radius;
		const trackText = trackLabel(stat);
		const estimatedWidth = Math.min(260, Math.max(stat.genre.length * 8, trackText.length * 7));
		const [left, top, width, height] = currentViewBox.split(' ').map(Number);
		const right = (left ?? -1000) + (width ?? 2000);
		const bottom = (top ?? -800) + (height ?? 1200);
		const horizontalPadding = VIEWBOX_PADDING;
		if (y < 0) {
			return {
				x: Math.max(
					(left ?? -1000) + horizontalPadding + estimatedWidth / 2,
					Math.min(right - horizontalPadding - estimatedWidth / 2, x)
				),
				y: Math.max((top ?? -800) + horizontalPadding + 20, y - 10),
				anchor: 'middle'
			};
		}
		if (x >= 0) {
			return {
				x: Math.max(
					(left ?? -1000) + horizontalPadding,
					Math.min(right - horizontalPadding - estimatedWidth, x + 16)
				),
				y: Math.max((top ?? -800) + horizontalPadding + 20, Math.min(bottom - horizontalPadding - 20, y)),
				anchor: 'start'
			};
		}
		return {
			x: Math.max(
				(left ?? -1000) + horizontalPadding + estimatedWidth,
				Math.min(right - horizontalPadding, x - 16)
			),
			y: Math.max((top ?? -800) + horizontalPadding + 20, Math.min(bottom - horizontalPadding - 20, y)),
			anchor: 'end'
		};
	}

	function isHighlighted(genre: string): boolean {
		return hoveredGenre === genre || focusedGenre === genre || selectedGenre === genre;
	}

	function isDimmed(genre: string): boolean {
		return selectedGenre !== null && selectedGenre !== genre;
	}

	function getAnchor(index: number): { x: number; y: number } | undefined {
		const polygon = document.getElementById(`genre-bar-${index}`) as SVGPolygonElement | null;
		const svg = polygon?.ownerSVGElement;
		const matrix = svg?.getScreenCTM();
		if (!polygon || !svg || !matrix) return undefined;
		const tip = computeBarPolygon(index, displayLengths[genreOrder[index] ?? ''] ?? R_MIN, genreOrder.length)
			.split(' ')[2]
			?.split(',')
			.map(Number);
		if (!tip || tip[0] === undefined || tip[1] === undefined) return undefined;
		const point = svg.createSVGPoint();
		point.x = tip[0];
		point.y = tip[1];
		const screenPoint = point.matrixTransform(matrix);
		return { x: screenPoint.x, y: screenPoint.y };
	}

	function toggleSelection(genre: string, index: number): void {
		selectedGenre = selectedGenre === genre ? null : genre;
		if (selectedGenre === null) onselect?.(null);
		else if (currentMonth && currentStats[genre]) {
			onselect?.({ month: currentMonth, genre: currentStats[genre] }, getAnchor(index));
		}
	}

	function clearSelection(): void {
		selectedGenre = null;
		onselect?.(null);
	}

	function focusAdjacent(currentIndex: number, direction: -1 | 1): void {
		for (let step = 1; step <= genreOrder.length; step += 1) {
			const index = (currentIndex + direction * step + genreOrder.length) % genreOrder.length;
			const genre = genreOrder[index];
			if (!genre || !currentStats[genre]) continue;
			document.getElementById(`genre-bar-${index}`)?.focus();
			break;
		}
	}

	function handleKeydown(event: KeyboardEvent, genre: string, index: number): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			toggleSelection(genre, index);
		} else if (event.key === 'Escape') {
			event.preventDefault();
			clearSelection();
		} else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			focusAdjacent(index, event.key === 'ArrowRight' ? 1 : -1);
		}
	}

	function statLabel(stat: GenreStat): string {
		const hours = Math.round(stat.totalMs / 3_600_000);
		return `${displayGenre(stat.genre)}, ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
	}

	function displayGenre(genre: string): string {
		return genre === 'Sonstige' ? 'Other' : genre;
	}

	function trackLabel(stat: GenreStat): string {
		if (stat.topTrack.plays === 0) return 'No track data';
		const label = `${stat.topTrack.title} – ${stat.topTrack.artist}`;
		return label.length > 32 ? `${label.slice(0, 29)}…` : label;
	}
</script>

<div class="chart-shell">
	<svg
		class="radial-chart"
		viewBox={currentViewBox}
		role="group"
		aria-label={`${currentMonth?.label ?? 'Month'}: radial chart of genres listened to`}
		onpointerdown={(event) => {
			if (event.target === event.currentTarget) clearSelection();
		}}
	>
		<defs>
			<filter
				id="rough-edge"
				x="-25%"
				y="-25%"
				width="150%"
				height="150%"
				filterUnits="objectBoundingBox"
			>
				<feTurbulence
					type="fractalNoise"
					baseFrequency="0.04"
					numOctaves="2"
					seed="8"
					result="noise"
				/>
				<feDisplacementMap in="SourceGraphic" in2="noise" scale="6" />
			</filter>
		</defs>

		{#each genreOrder as genre, index (genre)}
			{@const stat = currentStats[genre]}
			{@const length = displayLengths[genre] ?? (stat ? targetLength(genre) : 2)}
			{@const highlighted = isHighlighted(genre) && stat !== undefined}
			{@const label = stat ? labelPosition(index, length, stat) : { x: 0, y: 0, anchor: 'middle' }}
			<polygon
				id={`genre-bar-${index}`}
				class="genre-bar"
				class:highlighted
				class:selected={selectedGenre === genre}
				class:dimmed={isDimmed(genre)}
				data-genre-bar
				points={computeBarPolygon(index, length, genreOrder.length)}
				fill={stat?.color ?? '#898989'}
				style={`--genre-color: ${stat?.color ?? '#777777'}; pointer-events: ${stat ? 'auto' : 'none'};`}
				filter="url(#rough-edge)"
				tabindex={stat ? 0 : -1}
				role="button"
				aria-label={stat ? statLabel(stat) : undefined}
				aria-pressed={stat ? selectedGenre === genre : undefined}
				aria-hidden={stat ? undefined : 'true'}
				aria-describedby={highlighted && selectedGenre === null ? `genre-label-${index}` : undefined}
				onpointerenter={() => {
					if (stat) hoveredGenre = genre;
				}}
				onpointerleave={() => (hoveredGenre = null)}
				onfocus={() => {
					if (stat) focusedGenre = genre;
				}}
				onblur={() => (focusedGenre = null)}
				onclick={(event) => {
					event.stopPropagation();
					if (stat) toggleSelection(genre, index);
				}}
				onkeydown={(event) => {
					if (!stat) return;
					if (event.key === 'Enter' || event.key === ' ') {
						event.preventDefault();
						toggleSelection(genre, index);
					} else {
						handleKeydown(event, genre, index);
					}
				}}
			/>
			{#if highlighted && stat && selectedGenre === null}
				<text
					id={`genre-label-${index}`}
					class="genre-label"
					x={label.x}
					y={label.y}
					text-anchor={label.anchor}
					style={`--genre-color: ${stat.color};`}
					pointer-events="none"
				>
					<tspan class="label-genre" x={label.x} dy="0">{displayGenre(stat.genre)}</tspan>
					<tspan class="label-track" x={label.x} dy="20">{trackLabel(stat)}</tspan>
				</text>
			{/if}
		{/each}

		<image
			class="hearing-icon"
			href="/images/hearing.png"
			x={-earSize / 2}
			y={EAR_OFFSET_Y - earSize / 2}
			width={earSize}
			height={earSize}
			preserveAspectRatio="xMidYMid meet"
			pointer-events="none"
		/>
	</svg>
	<button
		class="radial-play-button"
		class:playing
		type="button"
		style={`--button-left: ${overlayLeft}%; --button-top: ${overlayTop}%;`}
		aria-label={playing ? 'Pause playback' : 'Start playback'}
		aria-pressed={playing}
		onclick={ontoggleplay}
	>
		{#if playing}
			<span class="pause-icon" aria-hidden="true"><i></i><i></i></span>
		{:else}
			<span class="play-icon" aria-hidden="true"></span>
		{/if}
	</button>
</div>

<style>
	.chart-shell {
		position: relative;
		width: 100%;
		min-width: 0;
		margin: 0 auto;
		overflow: visible;
	}

	.radial-chart {
		display: block;
		width: 100%;
		height: auto;
		max-height: calc(100vh - 220px);
		overflow: visible;
	}

	.radial-play-button {
		position: absolute;
		z-index: 10;
		top: var(--button-top);
		left: var(--button-left);
		display: grid;
		width: clamp(48px, 5vw, 76px);
		aspect-ratio: 1;
		transform: translate(-50%, 18px);
		place-items: center;
		padding: 0;
		border: 0;
		background: transparent;
		filter: drop-shadow(0 2px 4px rgb(0 0 0 / 85%));
		cursor: pointer;
		transition:
			transform 180ms ease,
			filter 180ms ease;
	}

	.radial-play-button:hover {
		transform: translate(-50%, 18px) scale(1.08);
		filter: drop-shadow(0 0 8px rgb(255 255 255 / 75%));
	}

	.radial-play-button:focus-visible {
		outline: 3px solid white;
		outline-offset: 4px;
	}

	.play-icon {
		width: 0;
		height: 0;
		margin-left: 7px;
		border-top: 20px solid transparent;
		border-bottom: 20px solid transparent;
		border-left: 30px solid #fff;
	}

	.pause-icon {
		display: flex;
		height: 62%;
		gap: 7px;
		align-items: stretch;
	}

	.pause-icon i {
		display: block;
		width: 9px;
		border-radius: 2px;
		background: #fff;
	}

	.genre-bar {
		cursor: pointer;
		transition:
			filter 200ms ease,
			opacity 200ms ease,
			transform 200ms ease;
		transform-box: fill-box;
		transform-origin: center;
	}

	.genre-bar.highlighted:not(.selected) {
		filter: url(#rough-edge) brightness(1.35) drop-shadow(0 0 7px var(--genre-color));
		transform: scale(1.035);
	}

	.genre-bar.selected {
		filter:
			url(#rough-edge)
			brightness(1.2)
			drop-shadow(0 0 10px var(--genre-color))
			drop-shadow(0 0 18px var(--genre-color));
		transform: scale(1.045);
	}

	.genre-bar.dimmed {
		opacity: 0.55;
	}

	.genre-bar:focus-visible {
		outline: none;
		filter: url(#rough-edge) drop-shadow(0 0 2px #fff) drop-shadow(0 0 6px #fff);
	}

	.genre-label {
		fill: #fff;
		font-family: 'Khand', sans-serif;
		font-size: 14px;
		font-weight: 600;
		paint-order: stroke;
		stroke: rgb(35 12 16 / 85%);
		stroke-linejoin: round;
		stroke-width: 3px;
		filter: drop-shadow(0 1px 3px rgb(0 0 0 / 90%));
	}

	.label-genre {
		fill: var(--genre-color);
		font-family: 'Kavivanar', cursive;
		font-size: 16px;
	}

	.label-track {
		fill: #fff;
		font-size: 12px;
	}

	.hearing-icon {
		filter: drop-shadow(0 0 4px rgb(30 12 12 / 80%));
	}

	@media (max-width: 720px) {
		.genre-label {
			font-size: 15px;
		}

		.label-genre {
			font-size: 18px;
		}

		.label-track {
			font-size: 12px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.genre-bar,
		.radial-play-button {
			transition: none;
		}
	}
</style>
