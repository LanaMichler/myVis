<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { scaleLinear } from 'd3-scale';
	import { LOCALE, type HeadphoneMonth } from '../aggregateHeadphone';

	const strings = {
		chartLabel: 'Headphone listening levels for 2026',
		noData: 'No headphone data for 2026 found.',
		axisUnit: 'dB(A)',
		myAverage: 'MY AVERAGE',
		criticalThreshold: 'CRITICAL THRESHOLD',
		who: 'WHO',
		noMonthData: 'no headphone data',
		maxLevel: 'Max level',
		longestSession: 'Longest session',
		noSessionData: 'No session data',
		dB: 'dB'
	} as const;

	type Props = {
		months: HeadphoneMonth[];
		overallAvgDb: number | null;
		criticalDb: number;
		liveLevels?: number[] | null;
		interactive?: boolean;
	};

	let {
		months,
		overallAvgDb,
		criticalDb,
		liveLevels = null,
		interactive = true
	}: Props = $props();

	const PLOT_TOP = 70;
	const BASELINE = 540;
	const AXIS_X = 280;
	const BAR_START = 350;
	const BAR_END = 1215;
	const BAR_SLOT = (BAR_END - BAR_START) / 12;
	const BAR_WIDTH = BAR_SLOT * 0.6;
	const LINE_START = BAR_START - 18;
	const LINE_END = BAR_END + 12;
	const VIEWBOX_LEFT = 0;
	const VIEWBOX_TOP = PLOT_TOP - 48;
	const VIEWBOX_RIGHT = LINE_END + 26 + 390 + 12;
	const VIEWBOX_BOTTOM = BASELINE + 32;
	const numberFormat = new Intl.NumberFormat(LOCALE, {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1
	});

	let monthlyValues = $derived(
		months
			.filter(
				(month): month is HeadphoneMonth & { avgDb: number } =>
					month.avgDb !== null
			)
			.map((month) => month.avgDb)
	);
	let hasData = $derived(overallAvgDb !== null && monthlyValues.length > 0);
	let minimumReference = $derived(
		Math.min(...monthlyValues, criticalDb, ...(overallAvgDb === null ? [] : [overallAvgDb]))
	);
	let maximumReference = $derived(
		Math.max(...monthlyValues, criticalDb, ...(overallAvgDb === null ? [] : [overallAvgDb]))
	);
	let domainLower = $derived(Math.floor((minimumReference - 5) / 5) * 5);
	let domainUpper = $derived(Math.ceil((maximumReference + 3) / 5) * 5);
	let viewBox = $derived(
		`${VIEWBOX_LEFT} ${VIEWBOX_TOP} ${VIEWBOX_RIGHT - VIEWBOX_LEFT} ${VIEWBOX_BOTTOM - VIEWBOX_TOP}`
	);
	let dbScale = $derived(
		scaleLinear().domain([domainLower, domainUpper]).range([BASELINE, PLOT_TOP])
	);
	let tickStep = $derived(domainUpper - domainLower > 40 ? 10 : 5);
	let ticks = $derived.by(() => {
		const values = [domainLower];
		for (
			let value = Math.floor(domainLower / tickStep) * tickStep + tickStep;
			value < domainUpper;
			value += tickStep
		) {
			values.push(value);
		}
		if (domainUpper !== domainLower) values.push(domainUpper);
		return values;
	});
	let averageY = $derived(overallAvgDb === null ? BASELINE : dbScale(overallAvgDb));
	let criticalY = $derived(dbScale(criticalDb));
	let referencesOverlap = $derived(Math.abs(averageY - criticalY) < 30);
	let averageLabelY = $derived(
		averageY + (referencesOverlap ? (averageY <= criticalY ? -18 : 18) : 7)
	);
	let criticalLabelY = $derived(
		criticalY + (referencesOverlap ? (criticalY < averageY ? -18 : 18) : 7)
	);
	let mobileAverageLabelY = $derived(
		averageY - (referencesOverlap && averageY <= criticalY ? 36 : 14)
	);
	let mobileCriticalLabelY = $derived(
		criticalY - (referencesOverlap && criticalY < averageY ? 36 : 14)
	);
	let axisTicks = $derived(ticks.map((value) => ({ value, y: dbScale(value) })));
	let formattedOverallAverage = $derived(
		overallAvgDb === null ? '' : formatDb(overallAvgDb)
	);
	let dataBarHeights = $derived(
		months.map((month) =>
			month.avgDb === null ? 0 : BASELINE - dbScale(month.avgDb)
		)
	);
	let displayedHeights = $state<number[]>([]);
	let prefersReducedMotion = $state(false);
	let returnTransition: { from: number[]; startedAt: number; duration: number } | null = null;
	let wasLive = false;
	let animationFrame: number | null = null;
	let lastFrameTime = 0;
	let chartElement = $state<HTMLDivElement | null>(null);
	let activeTooltip = $state<{
		month: HeadphoneMonth;
		left: number;
		top: number;
	} | null>(null);
	let tooltipAnnouncement = $derived(
		activeTooltip
			? `${activeTooltip.month.label}. ${strings.maxLevel}: ${formatDb(activeTooltip.month.maxDb ?? 0)} ${strings.dB}. ${strings.longestSession}: ${formatSession(activeTooltip.month)}`
			: ''
	);
	const dateFormat = new Intl.DateTimeFormat(LOCALE, {
		day: 'numeric',
		month: 'long',
		year: 'numeric'
	});

	onMount(() => {
		const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
		const updatePreference = () => (prefersReducedMotion = mediaQuery.matches);
		updatePreference();
		mediaQuery.addEventListener('change', updatePreference);
		return () => mediaQuery.removeEventListener('change', updatePreference);
	});

	onDestroy(() => {
		if (animationFrame !== null) cancelAnimationFrame(animationFrame);
	});

	$effect(() => {
		const targets = dataBarHeights;
		const isLive = liveLevels !== null;
		const reducedMotion = prefersReducedMotion;

		if (untrack(() => displayedHeights.length) !== targets.length) {
			displayedHeights = [...targets];
		}

		if (isLive) {
			wasLive = true;
			returnTransition = null;
		} else if (wasLive) {
			wasLive = false;
			returnTransition = {
				from: untrack(() => [...displayedHeights]),
				startedAt: performance.now(),
				duration: reducedMotion ? 150 : 600
			};
		} else if (!returnTransition) {
			displayedHeights = [...targets];
		}

		if (animationFrame === null && (isLive || returnTransition !== null)) {
			lastFrameTime = 0;
			animationFrame = requestAnimationFrame(animateBars);
		}
	});

	function animateBars(time: number): void {
		animationFrame = null;
		if (liveLevels !== null) {
			const elapsed = lastFrameTime === 0 ? 16 : Math.min(64, time - lastFrameTime);
			const chartHeight = BASELINE - PLOT_TOP;
			displayedHeights = months.map((month, index) => {
				if (month.avgDb === null) return 0;
				const level = Math.max(0, Math.min(1, liveLevels?.[index] ?? 0));
				const amplitude = prefersReducedMotion
					? 0.3 + 0.4 * level
					: 0.15 + 0.85 * level;
				const target = chartHeight * amplitude;
				const current = displayedHeights[index] ?? dataBarHeights[index] ?? 0;
				const smoothingMs = target > current ? 35 : 220;
				const amount = 1 - Math.exp(-elapsed / smoothingMs);
				return current + (target - current) * amount;
			});
			lastFrameTime = time;
			animationFrame = requestAnimationFrame(animateBars);
			return;
		}

		if (returnTransition) {
			const progress = Math.min(
				1,
				(time - returnTransition.startedAt) / returnTransition.duration
			);
			const eased = 1 - (1 - progress) ** 3;
			displayedHeights = dataBarHeights.map((target, index) => {
				const start = returnTransition?.from[index] ?? target;
				return start + (target - start) * eased;
			});
			if (progress >= 1) {
				returnTransition = null;
				return;
			}
			animationFrame = requestAnimationFrame(animateBars);
		}
	}

	function formatDb(value: number): string {
		return numberFormat.format(value);
	}

	function barLabel(month: HeadphoneMonth): string {
		return month.avgDb === null
			? `${month.label}: ${strings.noMonthData}`
			: `${month.label}: average ${formatDb(month.avgDb)} dB(A)`;
	}

	function formatSession(month: HeadphoneMonth): string {
		if (month.longestSessionMin === null || month.longestSessionDate === null) {
			return strings.noSessionData;
		}
		return `${month.longestSessionMin} minutes, ${dateFormat.format(month.longestSessionDate)}`;
	}

	function showTooltip(month: HeadphoneMonth, target: SVGRectElement): void {
		if (!interactive || !chartElement) return;
		const chartBounds = chartElement.getBoundingClientRect();
		const targetBounds = target.getBoundingClientRect();
		const tooltipWidth = Math.min(220, chartBounds.width - 16);
		const left = Math.max(
			8,
			Math.min(targetBounds.left - chartBounds.left, chartBounds.width - tooltipWidth - 8)
		);
		const top = Math.max(
			8,
			Math.min(targetBounds.top - chartBounds.top - 94, chartBounds.height - 98)
		);
		activeTooltip = { month, left, top };
	}

	function closeTooltip(): void {
		activeTooltip = null;
	}

	function handleChartKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && activeTooltip) {
			event.preventDefault();
			event.stopPropagation();
			closeTooltip();
		}
	}
</script>

<svelte:window onkeydown={handleChartKeydown} />

{#if !hasData}
	<div class="headphone-empty text-panel">
		<p>{strings.noData}</p>
	</div>
{:else}
	<div class="headphone-chart" bind:this={chartElement}>
		<svg
			id="hp-chart"
			class="headphone-svg"
			class:interactive
			class:is-live={liveLevels !== null}
			class:reduced-motion={prefersReducedMotion}
			viewBox={viewBox}
			role="group"
			aria-label={strings.chartLabel}
			overflow="visible"
		>
			<defs>
				<filter
					id="hp-rough-edge"
					x="-20%"
					y="-20%"
					width="140%"
					height="140%"
					filterUnits="objectBoundingBox"
				>
					<feTurbulence
						type="fractalNoise"
						baseFrequency="0.05"
						numOctaves="2"
						seed="11"
						result="hp-noise"
					/>
					<feDisplacementMap in="SourceGraphic" in2="hp-noise" scale="5" />
				</filter>
			</defs>

			<image
				class="headphones-icon"
				href="/images/headphones.png"
				x="40"
				y={(PLOT_TOP + BASELINE - 160) / 2}
				width="160"
				height="160"
				preserveAspectRatio="xMidYMid meet"
				aria-hidden="true"
			/>

			<text class="axis-unit" x={AXIS_X} y={PLOT_TOP - 28} text-anchor="end">
				{strings.axisUnit}
			</text>
			<line
				class="db-axis"
				x1={AXIS_X}
				x2={AXIS_X}
				y1={PLOT_TOP}
				y2={BASELINE}
				filter="url(#hp-rough-edge)"
			/>
			{#each axisTicks as tick (tick.value)}
				<line
					class="axis-tick"
					x1={AXIS_X - 9}
					x2={AXIS_X + 2}
					y1={tick.y}
					y2={tick.y}
					filter="url(#hp-rough-edge)"
				/>
				<text class="axis-label" x={AXIS_X - 17} y={tick.y + 7} text-anchor="end">
					{tick.value}
				</text>
			{/each}

			<line
				class="baseline"
				x1={AXIS_X + 2}
				x2={LINE_END}
				y1={BASELINE}
				y2={BASELINE}
				filter="url(#hp-rough-edge)"
			/>

			{#each months as month, index (month.month)}
				{@const x = BAR_START + index * BAR_SLOT + (BAR_SLOT - BAR_WIDTH) / 2}
				{#if month.avgDb === null}
					<rect
						class="empty-bar-stub"
						x={x}
						y={BASELINE - 5}
						width={BAR_WIDTH}
						height="5"
						role="img"
						aria-label={barLabel(month)}
					/>
				{:else}
					{@const barHeight = displayedHeights[index] ?? dataBarHeights[index] ?? 0}
					<rect
						class="month-bar"
						x={x}
						y={BASELINE - barHeight}
						width={BAR_WIDTH}
						height={barHeight}
						filter="url(#hp-rough-edge)"
						role="button"
						tabindex={interactive ? 0 : -1}
						aria-label={barLabel(month)}
						aria-haspopup="true"
						aria-expanded={activeTooltip?.month.month === month.month}
						aria-describedby={activeTooltip?.month.month === month.month ? 'hp-chart-tooltip' : undefined}
						onclick={(event) => showTooltip(month, event.currentTarget)}
						onpointerenter={(event) => showTooltip(month, event.currentTarget)}
						onpointerleave={(event) => {
							if (document.activeElement !== event.currentTarget) closeTooltip();
						}}
						onfocus={(event) => showTooltip(month, event.currentTarget)}
						onblur={closeTooltip}
						onkeydown={(event) => {
							if (event.key === 'Escape') {
								handleChartKeydown(event);
							} else if (event.key === 'Enter' || event.key === ' ') {
								event.preventDefault();
								showTooltip(month, event.currentTarget);
							}
						}}
					/>
				{/if}
			{/each}

			<g class="reference-markers">
				<line
					class="average-line"
					x1={LINE_START}
					x2={LINE_END}
					y1={averageY}
					y2={averageY}
					filter="url(#hp-rough-edge)"
					vector-effect="non-scaling-stroke"
				/>
				<line
					class="critical-line"
					x1={LINE_START}
					x2={LINE_END}
					y1={criticalY}
					y2={criticalY}
					filter="url(#hp-rough-edge)"
					vector-effect="non-scaling-stroke"
				/>
				<text class="reference-label average-label" x={LINE_END + 26} y={averageLabelY}>
					{strings.myAverage} · {formattedOverallAverage} dB
				</text>
				<text class="reference-label critical-label" x={LINE_END + 26} y={criticalLabelY}>
					{strings.criticalThreshold} · {criticalDb} dB ({strings.who})
				</text>
				<text
					class="reference-label mobile-reference-label average-label"
					x={VIEWBOX_RIGHT - 24}
					y={mobileAverageLabelY}
					text-anchor="end"
				>
					{strings.myAverage} · {formattedOverallAverage} dB
				</text>
				<text
					class="reference-label mobile-reference-label critical-label"
					x={VIEWBOX_RIGHT - 24}
					y={mobileCriticalLabelY}
					text-anchor="end"
				>
					{strings.criticalThreshold} · {criticalDb} dB ({strings.who})
				</text>
			</g>
		</svg>
		{#if activeTooltip && interactive}
			<div
				class="chart-tooltip"
				id="hp-chart-tooltip"
				role="tooltip"
				style:left="{activeTooltip.left}px"
				style:top="{activeTooltip.top}px"
			>
				<strong>{activeTooltip.month.label}</strong>
				<span>{strings.maxLevel}: {formatDb(activeTooltip.month.maxDb ?? 0)} {strings.dB}</span>
				<span>{strings.longestSession}: {formatSession(activeTooltip.month)}</span>
			</div>
		{/if}
		<span class="visually-hidden" aria-live="polite">{tooltipAnnouncement}</span>
	</div>
{/if}

<style>
	.headphone-chart {
		position: relative;
		width: min(1196px, 100%);
		margin: 0 auto;
		overflow: visible;
	}

	.headphone-svg {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
		scroll-margin-top: 124px;
	}

	.headphones-icon {
		pointer-events: none;
	}

	.db-axis,
	.axis-tick,
	.baseline {
		fill: none;
		stroke: #fff;
		stroke-width: 3;
	}

	.axis-tick {
		stroke-width: 2;
	}

	.month-bar {
		fill: #fff;
		cursor: help;
	}

	.headphone-svg.interactive .month-bar:hover {
		fill: #ffafa3;
	}

	.headphone-svg:not(.interactive) .month-bar {
		pointer-events: none;
	}

	.headphone-svg.interactive .month-bar:focus {
		fill: #ffafa3;
		outline: none;
	}

	.headphone-svg.interactive .month-bar:focus-visible {
		stroke: #ffafa3;
		stroke-width: 4;
	}

	.headphone-svg.is-live:not(.reduced-motion) .month-bar {
		filter: url(#hp-rough-edge) drop-shadow(0 0 7px rgb(255 255 255 / 55%));
	}

	.chart-tooltip {
		position: absolute;
		z-index: 2;
		display: grid;
		width: min(220px, calc(100% - 16px));
		gap: 2px;
		padding: 8px 10px;
		background: rgb(32 32 32 / 96%);
		color: #fff;
		font-family: 'Khand', sans-serif;
		font-size: 14px;
		font-weight: 600;
		line-height: 1.2;
		pointer-events: none;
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

	.empty-bar-stub {
		fill: rgb(255 255 255 / 28%);
	}

	.average-line {
		stroke: #ffafa3;
		stroke-width: 5;
		stroke-linecap: round;
	}

	.critical-line {
		stroke: #ff0004;
		stroke-width: 7;
		stroke-linecap: round;
	}

	.axis-unit,
	.axis-label,
	.reference-label {
		font-family: 'JURASSIC', sans-serif;
		font-weight: 600;
	}

	.axis-unit {
		fill: #fff;
		font-size: 24px;
	}

	.axis-label {
		fill: #fff;
		font-size: 24px;
	}

	.reference-label {
		font-size: 24px;
		font-weight: 700;
	}

	.average-label {
		fill: #ffafa3;
	}

	.critical-label {
		fill: #ff2100;
	}

	.mobile-reference-label {
		display: none;
	}

	.headphone-empty {
		width: min(1196px, calc(100% - 48px));
		margin: 0 auto;
	}

	.headphone-empty p {
		margin: 0;
		font-family: 'Khand', sans-serif;
		font-size: 24px;
		font-weight: 600;
		line-height: 1.2;
	}

	@media (max-width: 700px) {
		.headphones-icon {
			width: 120px;
			height: 120px;
			transform: translateY(20px);
		}

		.axis-unit,
		.axis-label,
		.reference-label {
			font-size: 70px;
		}

		.reference-label {
			display: none;
		}

		.mobile-reference-label {
			display: inline;
		}
	}
</style>
