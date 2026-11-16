<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '#lib/components/Seo.svelte';
	import { formatDate } from '#lib/utils/date.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const [latest, ...older] = $derived(data.posts);
</script>

<Seo title="Blog" description="Notes on building ASK, the accessible survey kit." path="/blog" />

<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Blog</h1>

<p class="mt-4 max-w-2xl text-muted-foreground">
	Notes on building ASK: what we have shipped, what we have learned, and what we are trying next.
</p>

{#if latest}
	<section aria-labelledby="latest-heading" class="mt-10">
		<h2 id="latest-heading" class="sr-only">Latest post</h2>

		<article class="rounded-xl border border-border bg-card p-6 sm:p-8">
			<p class="text-sm text-muted-foreground">
				<time datetime={latest.date.toISOString()}>{formatDate(latest.date)}</time>
			</p>

			<h3 class="mt-2 text-2xl font-semibold tracking-tight">
				<a href={resolve('/blog/[slug]', { slug: latest.slug })} class="hover:underline">
					{latest.title}
				</a>
			</h3>

			<p class="mt-3 text-muted-foreground">{latest.summary}</p>

			<p class="mt-4">
				<a
					href={resolve('/blog/[slug]', { slug: latest.slug })}
					class="font-medium text-primary hover:underline"
				>
					Read the post
				</a>
			</p>
		</article>
	</section>
{/if}

{#if older.length > 0}
	<section aria-labelledby="older-heading" class="mt-12">
		<h2 id="older-heading" class="text-2xl font-semibold tracking-tight">Earlier posts</h2>

		<ul class="mt-6 space-y-6">
			{#each older as post (post.slug)}
				<li>
					<article class="border-l-2 border-border pl-4">
						<p class="text-sm text-muted-foreground">
							<time datetime={post.date.toISOString()}>{formatDate(post.date)}</time>
						</p>

						<h3 class="mt-1 text-lg font-semibold">
							<a href={resolve('/blog/[slug]', { slug: post.slug })} class="hover:underline">
								{post.title}
							</a>
						</h3>

						<p class="mt-1 text-muted-foreground">{post.summary}</p>
					</article>
				</li>
			{/each}
		</ul>
	</section>
{/if}
