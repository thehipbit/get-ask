<script lang="ts">
	import { site } from '#lib/config.js';

	interface Props {
		/** The title of the page. The site name is added for you. */
		title?: string;
		/** The description of the page. */
		description?: string;
		/** The path of the page, used to build the canonical URL. */
		path?: string;
		/** Open Graph has two kinds of page. Most pages are `website`. */
		type?: 'website' | 'article';
		/**
		 * The canonical URL of the page.
		 *
		 * Leave it out and it is built from `path`. Set it to `false` for a
		 * page that should not claim one — a 404 has no address of its own.
		 */
		canonical?: string | false;
	}

	let {
		title,
		description = site.description,
		path = '/',
		type = 'website',
		canonical
	}: Props = $props();

	const pageTitle = $derived(title ? `${title} — ${site.name}` : site.title);
	const canonicalUrl = $derived(
		canonical === false ? undefined : (canonical ?? new URL(path, site.url).href)
	);
</script>

<!--
	The head tags that every page needs.

	Search engines read the title, the description and the canonical URL. Social
	networks read the Open Graph tags, and show them when somebody shares a
	link.

	There is no image here yet. A social image has to be a real 1200 by 630
	picture, and we add one when there is artwork to put on it.
-->
<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={description} />

	{#if canonicalUrl}
		<link rel="canonical" href={canonicalUrl} />
	{/if}

	<meta property="og:type" content={type} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={description} />
	{#if canonicalUrl}
		<meta property="og:url" content={canonicalUrl} />
	{/if}
	<meta property="og:site_name" content={site.name} />
	<meta property="og:locale" content={site.locale} />

	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={description} />
</svelte:head>
