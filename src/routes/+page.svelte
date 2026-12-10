<script lang="ts">
	import { asset } from '$app/paths';
	import { onMount } from 'svelte';
	import DetailPanel from '../lib/components/DetailPanel.svelte';
	import RadialChart from '../lib/components/RadialChart.svelte';
	import Timeline from '../lib/components/Timeline.svelte';
	import { aggregateYear, getFirstMonthWithData } from '../lib/data/aggregate';
	import { SWITCH_MONTH, YEAR } from '../lib/data/config';
	import { loadData } from '../lib/data/loadData';
	import { buildHeadphoneSummary } from '../lib/headphone/aggregateHeadphone';
	import {
		subscribePlayerLevels,
		subscribePlayerStatus,
		type PlayerStatus
	} from '../lib/headphone/audio/clipPlayer';
	import HeadphoneChart from '../lib/headphone/components/HeadphoneChart.svelte';
	import PlayExampleButton from '../lib/headphone/components/PlayExampleButton.svelte';
	import {
		headphoneLoadDiagnostics,
		loadHeadphoneData
	} from '../lib/headphone/loadHeadphoneData';
	import type { GenreStat, MonthData } from '../lib/data/types';

	const yearData = aggregateYear(loadData(), YEAR, SWITCH_MONTH);
	const headphoneSummary = buildHeadphoneSummary(loadHeadphoneData());
	const mobileWelcomeStrings = {
		message: 'This website is best experienced on Desktop devices.',
		continue: 'continue anyway'
	} as const;
	const imagePath = (
		filename: 'witch-symbol.png' | 'spotify-logo.png' | 'apple-logo.png' | 'hearingDamage.png'
	) => asset(`images/${filename}`);
	let activeMonth = $state(getFirstMonthWithData(yearData.months));
	let mobileWelcomeDismissed = $state(false);
	let playing = $state(false);
	let headphoneStatus = $state<PlayerStatus>('idle');
	let headphoneLevels = $state<number[] | null>(null);
	let selection = $state<{ month: MonthData; genre: GenreStat } | null>(null);

	onMount(() => {
		const unsubscribeStatus = subscribePlayerStatus((status) => {
			headphoneStatus = status;
			if (status !== 'playing') headphoneLevels = null;
		});
		const unsubscribeLevels = subscribePlayerLevels((levels) => {
			headphoneLevels = levels;
		});
		const rowsByYear = Object.entries(headphoneLoadDiagnostics.rowsByYear)
			.sort(([yearA], [yearB]) => Number(yearA) - Number(yearB))
			.map(([year, count]) => `${year}: ${count}`)
			.join(', ');
		const skipped = Object.entries(headphoneLoadDiagnostics.skipped)
			.map(([reason, count]) => `${reason}: ${count}`)
			.join(', ');
		const monthsWithData = headphoneSummary.months.filter((month) => month.avgDb !== null).length;
		console.info(
			`[Headphone data] rows by year: ${rowsByYear || 'none'} -> using ${headphoneSummary.year} (others ignored); rows skipped: ${skipped}; invalid/missing listening minutes defaulted to 1: ${headphoneLoadDiagnostics.defaultedMinutes}; months with data: ${monthsWithData}; overallAvgDb: ${headphoneSummary.overallAvgDb}`
		);
		return () => {
			unsubscribeStatus();
			unsubscribeLevels();
		};
	});

	function handleGenreSelection(
		value: { month: MonthData; genre: GenreStat } | null
	): void {
		selection = value;
	}

	function closeDetails(): void {
		selection = null;
	}

	function handleOutsidePointer(event: PointerEvent): void {
		if (!selection || !(event.target instanceof Element)) return;
		if (event.target.closest('.detail-panel, .genre-bar')) return;
		closeDetails();
	}

	function handleGlobalKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') closeDetails();
		if (event.key !== ' ' || event.repeat) return;
		const target = event.target;
		if (target instanceof Element && target.matches('button, input, select, textarea, [role="button"], [role="slider"]')) {
			return;
		}
		if (target instanceof HTMLElement && target.isContentEditable) {
			return;
		}
		event.preventDefault();
		playing = !playing;
	}

</script>

<svelte:window
	onpointerdown={handleOutsidePointer}
	onkeydown={handleGlobalKeydown}
/>

<svelte:head>
	<title>Louder then it should be</title>
	<meta
		name="description"
		content="A year of music listening and its impact on hearing health."
	/>
</svelte:head>

<div class="site-content" class:welcome-active={!mobileWelcomeDismissed}>
<header class="site-header" id="top">
	<div class="header-inner">
		<a
			class="home-link"
			href="#top"
			aria-label="Louder then it should be — back to top"
			onclick={(event) => {
				event.preventDefault();
				window.scrollTo({ top: 0, behavior: 'smooth' });
			}}
		>
			<h1>Louder then it should be</h1>
		</a>

		<nav aria-label="Page sections">
			<a href="#the-music">The Music</a>
			<span class="separator" aria-hidden="true">§</span>
			<a href="#health-aspect">The Health Aspect</a>
		</nav>
	</div>
</header>

<main>
	<section class="intro" aria-labelledby="intro-title">
		<div class="intro-inner">
			<div class="intro-copy text-panel">
				<h2 id="intro-title">Music is everything</h2>
				<p>
					I listen to a lot of music in my free time. I spend almost every free minute listening
					to music, except when I have to listen to someone talk. It was clear to me that I wanted
					to visualise the music I listened to throughout 2026.
				</p>
				<p>
					Of course, listening to music through headphones can expose your ears to unhealthy
					volume levels. So I paired my music data with my Apple Health data to see how often my
					listening levels exceeded the recommended limit.
				</p>
			</div>

			<img
				class="witch-symbol"
				src={imagePath('witch-symbol.png')}
				alt="White hand-drawn circular witch symbol"
				width="455"
				height="455"
			/>
		</div>
	</section>

	<section class="music" id="the-music" aria-labelledby="music-title">
		<div class="music-inner">
			<div class="music-logos" aria-label="Spotify and Apple Music">
				<img class="spotify-logo" src={imagePath('spotify-logo.png')} alt="Spotify" />
				<img class="apple-logo" src={imagePath('apple-logo.png')} alt="Apple" />
			</div>

			<div class="music-copy text-panel">
				<h2 id="music-title">The Music</h2>
				<p>
					I listened to my favourite music on Spotify for most of the year. In the middle of
					2026, I cancelled my Spotify subscription and switched from free alternative to free alternative
					for a few Months before settling on Apple Music where i got three months for free. With subscribing to
					Apple Music i could listen to all my favorite music again
				</p>
				<p>
					I sadly could not recover all my data, especially from the free music apps I used, but
					I got all the data from Spotify and Apple Music making this visualisation still valuable because the
					core message still stands. I switched from Spotify and listened to less music in the months that followed.
				</p>
			</div>
		</div>
	</section>

	<section class="radial-section" 	aria-label="Music listened to throughout the year">
		<div class="chart-layout">
			<div class="chart-column">
				<RadialChart
					data={yearData.months}
					genreOrder={yearData.genreOrder}
					maxGenreMs={yearData.maxGenreMs}
					{activeMonth}
					{playing}
					ontoggleplay={() => (playing = !playing)}
					onselect={handleGenreSelection}
				/>
				<Timeline
					months={yearData.months}
					switchMonth={SWITCH_MONTH}
					bind:activeMonth
					bind:playing
				/>
			</div>
			<DetailPanel
				{selection}
				onclose={closeDetails}
			/>
		</div>
		<div class="radial-context text-panel">
			<p>
				Looking at the chart, you can see how the bars shrink right after the switch from Spotify before growing back
				again in October. It’s also funny to see how metal dominates the overall Streaming timeline, Still
				genres like Hip-Hop and Pop get their fair share of screen time and stick around as a steady contrast throughout the year.
			</p>
		</div>
	</section>

	<section class="health" id="health-aspect" aria-labelledby="health-title">
		<div class="health-inner">
			<div class="health-copy text-panel">
				<h2 id="health-title">The Health Aspect</h2>
				<p>
                		To see how loud my listening habits actually were, I exported my Apple Health data.
                		Unlike my streaming history, iOS tracks headphone volume in dB(A) automatically in the
                		background, giving me a complete picture across the year regardless of which music app I used.
                	</p>
				<p>
                		Looking at the numbers, I was genuinely surprised by how consistently high my volume was—not
                		a single month stayed in a healthy range.
                	</p>
			</div>
			<img
				class="hearing-damage"
				src={imagePath('hearingDamage.png')}
				alt="Distressed white ear crossed by a pale pink diagonal line"
				width="455"
				height="455"
				loading="lazy"
			/>
		</div>
	</section>

	<section class="headphone-section">
		<HeadphoneChart
			months={headphoneSummary.months}
			overallAvgDb={headphoneSummary.overallAvgDb}
			liveLevels={headphoneStatus === 'playing' ? headphoneLevels : null}
			interactive={headphoneStatus !== 'playing'}
		/>
		<PlayExampleButton />
		<div class="headphone-context text-panel">
		    <p>
            		Connecting this back to the
            		first chart is what surprised me most: even in the summer when I listened to way less music, because me leaving Spotify
            		my volume stayed above my yearly average, peaking in October right when I got Apple Music
            		before finally dropping in November.
            </p>
			<p>
            		Since realising how loudly and for how long I listened to music, I've been trying to keep
            		my volume at a moderate level. I also enabled the “Loud Sounds” feature on my headphones
            		to reduce exposure to high volume, and when being in my apartment I use a speaker instead,
            		reducing the time my ears are exposed to loud music drastically. I even plan to buy
            		headphones with noise cancelling so I can listen to music on lower volume levels without
            		hearing what's going on around me.
            	</p>
			<p class="hearing-reminder">
				:3
			</p>
		</div>
	</section>
</main>
</div>

<div
	class="mobile-welcome"
	class:visible={!mobileWelcomeDismissed}
	role="dialog"
	aria-modal="true"
	aria-label="Desktop experience recommendation"
>
	<div class="mobile-welcome-content">
		<p>{mobileWelcomeStrings.message}</p>
		<button type="button" onclick={() => (mobileWelcomeDismissed = true)}>
			{mobileWelcomeStrings.continue}
		</button>
	</div>
</div>

<style>
	.site-content {
		display: contents;
	}

	.mobile-welcome {
		display: none;
	}

	.mobile-welcome-content {
		display: grid;
		justify-items: center;
		gap: 24px;
		width: min(100%, 520px);
		padding: 32px;
		text-align: center;
	}

	.mobile-welcome-content p {
		margin: 0;
		font-family: 'Kavivanar', cursive;
		font-size: clamp(24px, 6vw, 36px);
		line-height: 1.25;
	}

	.mobile-welcome-content button {
		padding: 10px 24px;
		border: 1px solid rgb(255 255 255 / 75%);
		background: rgb(32 32 32 / 80%);
		color: #fff;
		font: 600 20px 'Khand', sans-serif;
		text-transform: lowercase;
		cursor: pointer;
	}

	.mobile-welcome-content button:focus-visible {
		outline: 3px solid #ffafa3;
		outline-offset: 4px;
	}

	.mobile-welcome-content button:hover {
		color: #ffafa3;
	}

	.site-header {
		position: sticky;
		top: 0;
		z-index: 100;
		width: 100%;
		height: 111px;
		background: #000;
	}

	.site-header::after {
		position: absolute;
		right: 0;
		bottom: -10px;
		left: 0;
		height: 14px;
		background: #000;
		clip-path: polygon(
			0 0, 100% 0, 100% 54%, 99.3% 79%, 98.8% 43%, 98.1% 94%, 97.4% 61%,
			96.8% 100%, 96.1% 48%, 95.5% 82%, 94.7% 32%, 94% 91%, 93.3% 64%,
			92.6% 100%, 91.9% 52%, 91.1% 75%, 90.4% 25%, 89.7% 94%, 89% 55%,
			88.2% 100%, 87.5% 70%, 86.8% 39%, 86% 93%, 85.3% 58%, 84.6% 100%,
			83.8% 44%, 83.1% 78%, 82.4% 20%, 81.7% 95%, 80.9% 63%, 80.2% 100%,
			79.5% 47%, 78.7% 83%, 78% 32%, 77.3% 100%, 76.6% 58%, 75.8% 89%,
			75.1% 23%, 74.4% 75%, 73.6% 100%, 72.9% 46%, 72.2% 84%, 71.5% 31%,
			70.7% 96%, 70% 59%, 69.3% 100%, 68.5% 41%, 67.8% 78%, 67.1% 18%,
			66.4% 91%, 65.6% 53%, 64.9% 100%, 64.2% 68%, 63.4% 35%, 62.7% 86%,
			62% 100%, 61.3% 48%, 60.5% 78%, 59.8% 25%, 59.1% 96%, 58.3% 56%,
			57.6% 100%, 56.9% 38%, 56.2% 82%, 55.4% 20%, 54.7% 91%, 54% 62%,
			53.2% 100%, 52.5% 47%, 51.8% 76%, 51.1% 31%, 50.3% 98%, 49.6% 55%,
			48.9% 100%, 48.1% 42%, 47.4% 85%, 46.7% 24%, 46% 94%, 45.2% 60%,
			44.5% 100%, 43.8% 48%, 43% 79%, 42.3% 18%, 41.6% 91%, 40.9% 56%,
			40.1% 100%, 39.4% 36%, 38.7% 82%, 37.9% 26%, 37.2% 96%, 36.5% 62%,
			35.8% 100%, 35% 45%, 34.3% 77%, 33.6% 22%, 32.8% 93%, 32.1% 54%,
			31.4% 100%, 30.7% 40%, 29.9% 84%, 29.2% 28%, 28.5% 97%, 27.7% 58%,
			27% 100%, 26.3% 46%, 25.6% 79%, 24.8% 20%, 24.1% 91%, 23.4% 61%,
			22.6% 100%, 21.9% 38%, 21.2% 83%, 20.5% 25%, 19.7% 95%, 19% 55%,
			18.3% 100%, 17.5% 44%, 16.8% 77%, 16.1% 16%, 15.4% 94%, 14.6% 58%,
			13.9% 100%, 13.2% 34%, 12.4% 82%, 11.7% 23%, 11% 96%, 10.3% 62%,
			9.5% 100%, 8.8% 47%, 8.1% 78%, 7.3% 20%, 6.6% 93%, 5.9% 55%,
			5.2% 100%, 4.4% 39%, 3.7% 85%, 3% 24%, 2.2% 96%, 1.5% 58%, 0.8% 100%, 0 48%
		);
		content: '';
		pointer-events: none;
	}

	.header-inner {
		display: flex;
		width: min(1196px, calc(100% - 64px));
		height: 100%;
		align-items: center;
		justify-content: space-between;
		margin: 0 auto;
	}

	h1 {
		margin: 0;
		font-family: 'Kavivanar', cursive;
		font-size: 40px;
		font-weight: 400;
		line-height: 1;
		white-space: nowrap;
	}

	.home-link {
		color: inherit;
		text-decoration: none;
	}

	nav {
		display: flex;
		align-items: center;
		gap: 33px;
		font-size: 24px;
		line-height: 1;
		white-space: nowrap;
	}

	a {
		color: inherit;
		text-decoration: none;
		transition: color 160ms ease;
	}

	a:hover,
	a:focus-visible {
		color: #ffafa3;
	}

	a:focus-visible {
		border-radius: 2px;
		outline: 2px solid currentColor;
		outline-offset: 5px;
	}

	.separator {
		font-size: 32px;
		line-height: 0.75;
	}

	.intro {
		padding: 78px 0;
	}

	.intro-inner {
		display: grid;
		width: min(1196px, calc(100% - 64px));
		grid-template-columns: minmax(0, 695fr) minmax(0, 455fr);
		align-items: center;
		gap: 46px;
		margin: 0 auto;
	}

	:global(.text-panel) {
		position: relative;
		padding: 24px;
		background: rgb(32 32 32 / 80%);
		clip-path: polygon(
			0.8% 2%, 4% 1%, 6% 2%, 10% 0, 13% 1%, 17% 0.5%, 20% 1.5%, 24% 0,
			28% 1%, 32% 0, 36% 1%, 41% 0.5%, 45% 1.5%, 50% 0, 55% 1%, 60% 0,
			64% 1%, 69% 0.5%, 73% 1.5%, 78% 0, 83% 1%, 88% 0, 93% 1%, 97% 0.5%,
			100% 2%, 99% 7%, 100% 12%, 99% 17%, 100% 22%, 99% 28%, 100% 34%,
			99% 40%, 100% 47%, 99% 53%, 100% 59%, 99% 65%, 100% 71%, 99% 77%,
			100% 83%, 99% 89%, 100% 95%, 98% 100%, 94% 99%, 90% 100%, 86% 99%,
			81% 100%, 77% 99%, 72% 100%, 67% 99%, 62% 100%, 57% 99%, 52% 100%,
			47% 99%, 42% 100%, 37% 99%, 32% 100%, 27% 99%, 22% 100%, 17% 99%,
			12% 100%, 8% 99%, 4% 100%, 0 98%, 1% 93%, 0 87%, 1% 81%, 0 75%,
			1% 69%, 0 63%, 1% 57%, 0 51%, 1% 45%, 0 39%, 1% 33%, 0 27%, 1% 21%,
			0 15%, 1% 9%
		);
	}

	:global(.text-panel h2) {
		margin: 0 0 12px;
		font-family: 'Kavivanar', cursive;
		font-size: 32px;
		font-weight: 400;
		line-height: 1.2;
	}

	:global(.text-panel p) {
		margin: 0;
		font-family: 'Khand', sans-serif;
		font-size: 24px;
		font-weight: 600;
		line-height: 1.2;
	}

	:global(.text-panel p + p) {
		margin-top: 28px;
	}

	.witch-symbol {
		display: block;
		width: 100%;
		height: auto;
	}

	.music {
		padding: 72px 0 20px;
	}

	.radial-section {
		width: 100%;
		margin: 0 auto;
		padding: 0 0 112px;
		overflow: visible;
	}

	.chart-layout {
		position: relative;
		width: min(calc(100% - 48px), 1400px, calc((100vh - 220px) * 1.66));
		margin: 0 auto;
		overflow: visible;
	}

	.chart-column {
		width: 100%;
		min-width: 0;
	}

	.health {
		padding: 24px 0 96px;
	}

	.health-inner {
		display: grid;
		width: min(1196px, calc(100% - 64px));
		grid-template-columns: minmax(0, 695fr) minmax(0, 455fr);
		align-items: center;
		gap: 46px;
		margin: 0 auto;
	}

	.hearing-damage {
		display: block;
		width: 100%;
		height: auto;
	}

	.headphone-section {
		padding-bottom: 120px;
	}

	.headphone-context {
		width: min(695px, calc(100% - 64px));
		margin: 24px auto 0;
	}

	.radial-context {
		width: min(695px, calc(100% - 64px));
		margin: 12px auto 0;
	}

	.music-inner {
		display: grid;
		width: min(1196px, calc(100% - 64px));
		grid-template-columns: minmax(0, 455fr) minmax(0, 695fr);
		align-items: center;
		gap: 46px;
		margin: 0 auto;
	}

	.music-logos {
		position: relative;
		width: 100%;
		aspect-ratio: 1;
	}

	.music-logos img {
		position: absolute;
		display: block;
		width: 72%;
		height: auto;
	}

	.spotify-logo {
		z-index: 1;
		top: 0;
		left: 0;
	}

	.apple-logo {
		z-index: 2;
		right: 0;
		bottom: 0;
	}

	@media (max-width: 900px) {
		.intro-inner,
		.music-inner,
		.health-inner {
			width: min(695px, calc(100% - 64px));
			grid-template-columns: minmax(0, 1fr);
			gap: 32px;
		}

		@media (max-width: 1100px) {
			.chart-layout {
				width: min(calc(100% - 32px), 760px);
			}
		}

		.witch-symbol,
		.music-logos,
		.hearing-damage {
			width: min(100%, 455px);
			justify-self: center;
		}

		.music-logos,
		.hearing-damage {
			grid-row: 2;
		}
	}

	@media (max-width: 720px) {
		.site-content.welcome-active {
			display: none;
		}

		.mobile-welcome.visible {
			position: fixed;
			z-index: 1000;
			inset: 0;
			display: grid;
			place-items: center;
			overflow-y: auto;
			background: transparent;
			color: #fff;
		}

		.site-header {
			height: auto;
			min-height: 111px;
		}

		.header-inner {
			width: calc(100% - 40px);
			min-height: 111px;
			flex-wrap: wrap;
			gap: 8px 20px;
			padding: 18px 0;
		}

		h1 {
			font-size: clamp(28px, 7vw, 40px);
		}

		nav {
			gap: clamp(12px, 4vw, 33px);
			font-size: clamp(18px, 4.2vw, 24px);
		}

		.separator {
			font-size: 26px;
		}

		.intro {
			padding: 54px 0;
		}

		.intro-inner {
			width: calc(100% - 40px);
			gap: 32px;
		}

		.text-panel {
			padding: 20px;
		}

		.text-panel h2 {
			font-size: 28px;
		}

		.text-panel p {
			font-size: 20px;
			line-height: 1.25;
		}

		.text-panel p + p {
			margin-top: 20px;
		}

		.witch-symbol {
			width: min(100%, 420px);
		}

		.music {
			padding: 36px 0 20px;
		}

		.music-inner {
			width: calc(100% - 40px);
		}

		.health {
			padding: 0 0 64px;
		}

		.health-inner {
			width: calc(100% - 40px);
			gap: 28px;
		}

		.radial-section {
			width: 100%;
			padding: 0 0 80px;
		}

		.health {
			padding-top: 16px;
		}

		.headphone-section {
			padding-bottom: 80px;
		}

		.headphone-context {
			width: calc(100% - 40px);
			margin-top: 32px;
		}

		.radial-context {
			width: calc(100% - 40px);
			margin-top: 8px;
		}

		.music-logos,
		.hearing-damage {
			width: min(100%, 360px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		a {
			transition: none;
		}
	}
</style>
