<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import SkipLink from '#lib/components/SkipLink.svelte';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<SkipLink />
<SiteHeader />

<main id="main" tabindex="-1" class="mx-auto min-h-[60vh] w-full max-w-5xl px-4 py-12">
	{@render children()}
</main>

<SiteFooter />
