<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '#lib/components/Seo.svelte';
	import { getPostComponent } from '#lib/content/post-components.js';
	import { formatDate } from '#lib/utils/date.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The compiled Markdown is a component, not data, so it cannot travel
	// through `load`. We look it up by slug instead — and because each post is
	// its own chunk, looking one up fetches one post.
	const Post = $derived(await getPostComponent(data.post.slug));
</script>

<Seo
	title={data.post.title}
	description={data.post.summary}
	path={`/blog/${data.post.slug}`}
	type="article"
/>

<article class="mx-auto max-w-3xl">
	<header class="border-b border-border pb-6">
		<p class="text-sm text-muted-foreground">
			<time datetime={data.post.date.toISOString()}>{formatDate(data.post.date)}</time>
		</p>

		<h1 class="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{data.post.title}</h1>

		<p class="mt-3 text-lg text-muted-foreground">{data.post.summary}</p>
	</header>

	<div class="prose mt-8">
		{#if Post}
			<Post />
		{/if}
	</div>
</article>

<p class="mx-auto mt-12 max-w-3xl">
	<a href={resolve('/blog')} class="font-medium text-primary hover:underline">← All posts</a>
</p>
