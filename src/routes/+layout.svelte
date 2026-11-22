<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { afterNavigate } from '$app/navigation';
	import type { LayoutProps } from './$types';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import SkipLink from '#lib/components/SkipLink.svelte';

	let { children }: LayoutProps = $props();

	// After a navigation that swaps the page, move focus to the main landmark. The
	// browser restores focus to the previous page during client-side navigation by
	// default, which leaves a keyboard or screen-reader user on content that is no
	// longer there. `main` has `tabindex="-1"`, so it is focusable. The initial page
	// load is reported as a navigation of type `enter`, and on that one we keep
	// focus at the document instead of dropping the reader into the main landmark.
	afterNavigate(({ type }) => {
		if (type === 'enter') {
			return;
		}

		document.getElementById('main')?.focus();
	});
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
