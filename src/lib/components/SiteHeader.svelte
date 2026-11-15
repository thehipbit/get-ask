<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Wordmark from '#lib/components/Wordmark.svelte';

	const links = [
		{ href: '/', label: 'Home' },
		{ href: '/blog', label: 'Blog' },
		{ href: '/up-to-date', label: 'Up to Date' }
	] as const;

	// "/" is only current on the home page; the other links stay current on their
	// sub-pages, for example /blog/a-post.
	function isCurrent(href: string): boolean {
		return href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
	}
</script>

<header class="border-b border-border bg-surface">
	<div class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
		<Wordmark />

		<nav aria-label="Main">
			<ul class="flex items-center gap-1">
				{#each links as link (link.href)}
					<li>
						<a
							href={resolve(link.href)}
							aria-current={isCurrent(link.href) ? 'page' : undefined}
							class="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground"
							class:bg-brand-100={isCurrent(link.href)}
							class:text-brand-700={isCurrent(link.href)}
						>
							{link.label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>
	</div>
</header>
