<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '#lib/components/Seo.svelte';
	import WaitlistForm from '#lib/components/WaitlistForm.svelte';
	import { formatDate } from '#lib/utils/date.js';
	import { toParagraphs } from '#lib/utils/text.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The newest announcement is the one the page is about; the rest are a list.
	const latest = $derived(data.announcements[0]);
	const older = $derived(data.announcements.slice(1));
</script>

<Seo
	title="Up to Date"
	description="The latest announcement from ASK, the accessible survey kit, and the way to join the waitlist."
	path="/up-to-date"
/>

<article class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Up to Date</h1>

	<p class="mt-4 text-lg text-muted-foreground">
		The latest announcement, the waitlist, and what we have written about lately. This page changes
		when something happens, so it is worth a look when you come back.
	</p>

	{#if latest}
		<section aria-labelledby="announcement-heading" class="mt-10">
			<h2 id="announcement-heading" class="text-2xl font-semibold tracking-tight">
				Latest announcement
			</h2>

			<article class="mt-6 rounded-xl border border-border bg-card p-6 sm:p-8">
				<p class="text-sm text-muted-foreground">
					<time datetime={latest.publishedAt.toISOString()}>{formatDate(latest.publishedAt)}</time>
				</p>

				<h3 class="mt-2 text-2xl font-semibold tracking-tight">{latest.title}</h3>

				{#each toParagraphs(latest.body) as paragraph, index (index)}
					<p class="mt-4 text-muted-foreground">{paragraph}</p>
				{/each}
			</article>

			{#if older.length > 0}
				<h3 class="mt-10 text-xl font-semibold tracking-tight">Earlier announcements</h3>

				<ul class="mt-4 space-y-4">
					{#each older as announcement (announcement.slug)}
						<li class="border-l-2 border-border pl-4">
							<p class="text-sm text-muted-foreground">
								<time datetime={announcement.publishedAt.toISOString()}>
									{formatDate(announcement.publishedAt)}
								</time>
							</p>

							<p class="mt-1 font-medium">{announcement.title}</p>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	<section aria-labelledby="waitlist-heading" class="mt-12">
		<h2 id="waitlist-heading" class="text-2xl font-semibold tracking-tight">Join the waitlist</h2>

		<p class="mt-4 text-muted-foreground">
			We will email you to confirm your address, and once more when ASK is ready to try. No
			newsletters, no drip campaigns, and your address is never sold or shared.
		</p>

		<WaitlistForm {form} />
	</section>

	<section aria-labelledby="blog-heading" class="mt-12">
		<h2 id="blog-heading" class="text-2xl font-semibold tracking-tight">From the blog</h2>

		<ul class="mt-6 space-y-6">
			{#each data.posts as post (post.slug)}
				<li>
					<p class="text-sm text-muted-foreground">
						<time datetime={post.date.toISOString()}>{formatDate(post.date)}</time>
					</p>

					<h3 class="mt-1 text-lg font-semibold">
						<a href={resolve('/blog/[slug]', { slug: post.slug })} class="hover:underline">
							{post.title}
						</a>
					</h3>

					<p class="mt-1 text-muted-foreground">{post.summary}</p>
				</li>
			{/each}
		</ul>

		<p class="mt-6">
			<a href={resolve('/blog')} class="font-medium text-primary hover:underline">All posts</a>
		</p>
	</section>
</article>
