<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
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

	// The theme. Dark mode is opt-in through a class on <html>, toggled here by
	// hand (chapter 13) and remembered between visits in `localStorage`. The
	// saved value is applied before first paint by the script in `src/app.html`.
	let isDark = $state(false);

	function toggleTheme(): void {
		isDark = !isDark;
		document.documentElement.classList.toggle('dark', isDark);
		localStorage.setItem('theme', isDark ? 'dark' : 'light');
	}

	// The saved theme is applied before first paint by the script in `app.html`;
	// here we read it back so the switch shows the theme that is actually on.
	onMount(() => {
		isDark = localStorage.getItem('theme') === 'dark';
	});
</script>

<header class="border-b border-border bg-surface">
	<div class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
		<Wordmark />

		<div class="flex items-center gap-3">
			<button
				type="button"
				onclick={toggleTheme}
				aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
				class="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
			>
				{#if isDark}
					<svg
						xmlns="http://www.w3.org/2000/svg"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						class="size-5"
						aria-hidden="true"
					>
						<path d="M12 3v2" />
						<path d="M12 19v2" />
						<path d="M3 12h2" />
						<path d="M19 12h2" />
						<path d="M5.6 5.6l1.4 1.4" />
						<path d="M17 17l1.4 1.4" />
						<path d="M18.4 5.6l-1.4 1.4" />
						<path d="M6.6 17.4l-1.4-1.4" />
					</svg>
				{:else}
					<svg
						xmlns="http://www.w3.org/2000/svg"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						class="size-5"
						aria-hidden="true"
					>
						<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />
					</svg>
				{/if}
			</button>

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
	</div>
</header>
