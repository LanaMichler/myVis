<script lang="ts">
	import { asset } from '$app/paths';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<div
	class="page-background"
	aria-hidden="true"
	style={`--page-background: url("${asset('images/webpage-bg.jpg')}")`}
></div>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link
		href="https://fonts.googleapis.com/css2?family=Kavivanar&family=Khand:wght@600&display=swap"
		rel="stylesheet"
	/>
</svelte:head>

{@render children()}

<style>
	:global(*) {
		box-sizing: border-box;
	}

	:global(html) {
		min-width: 320px;
		background: #000;
		scroll-behavior: smooth;
	}

	:global(body) {
		min-width: 320px;
		min-height: 100vh;
		margin: 0;
		background: #000;
		color: #fff;
		font-family: 'Khand', sans-serif;
		font-size: 24px;
		font-weight: 600;
		isolation: isolate;
	}

	.page-background {
		position: fixed;
		z-index: -1;
		top: 50%;
		left: 50%;
		width: 100vh;
		height: 100vw;
		transform: translate(-50%, -50%) rotate(90deg);
		background-image: var(--page-background);
		background-position: center;
		background-repeat: repeat;
		background-size: 864px 576px;
		pointer-events: none;
	}
</style>
