# Chapter 02 — Design system

**What you will build:** the visual language of the site and the shell that wraps every page — a skip
link, a header with navigation, a footer, and the design tokens that everything else will use.

**Time:** about 25 minutes.

> This chapter assumes chapter 01 is done, including its `npm install`.

---

## 1. Why tokens first

Every page we build from here on uses the same handful of colours, sizes and shapes. If each page
hard-codes its own values, the site drifts: one page gets a slightly darker grey, another a slightly
different blue, and nothing matches.

So we define the values **once**, as named tokens, and let every component use the names. When the
real brand arrives, we change the tokens and the whole site follows.

We are deliberately **not** installing a component library yet. Chapter 03 builds the homepage and
needs a button and a card, and that is when we add [shadcn-svelte](https://www.shadcn-svelte.com/)
— it writes component source into the repository, and a reader should see why before a tool dumps
files into their project.

## 2. How Tailwind v4 turns variables into utilities

Tailwind v4 has no `tailwind.config.js`. Instead, it reads your CSS. Every custom property you
declare inside an `@theme` block — in one of Tailwind's namespaces — becomes a utility class:

```css
@theme {
	--color-brand-600: oklch(0.52 0.17 275);
}
```

gives you `bg-brand-600`, `text-brand-600`, `border-brand-600` — and nothing else. This is the whole
configuration surface: a CSS file.

## 3. The palette

Two families, plus the neutral surfaces between them:

- **Brand** — one hue in six steps. The placeholder is a blue-violet; the real brand will replace
  these values and keep the names.
- **Surfaces and text** — background, surface, foreground, muted foreground, border.

Colours are written in **OKLCH**. It is perceptually uniform, so `oklch(0.5 …)` really is "half as
light" — which is what makes it possible to reason about contrast.

Replace the contents of `src/routes/layout.css` with:

```css
@import 'tailwindcss';

/*
 * Design tokens.
 *
 * Tailwind v4 reads this file and turns every `--color-*` entry below into a
 * utility class: `--color-brand-600` becomes `bg-brand-600`, `text-brand-600`,
 * `border-brand-600`.
 *
 * The palette is a placeholder. Replace the values, keep the names, and the
 * whole site follows. Colours are written in OKLCH because it is perceptually
 * uniform: two colours with the same lightness look equally light.
 */
@theme {
	/* Brand: one hue, six steps. */
	--color-brand-100: oklch(0.93 0.04 275);
	--color-brand-300: oklch(0.78 0.1 275);
	--color-brand-500: oklch(0.6 0.16 275);
	--color-brand-600: oklch(0.52 0.17 275);
	--color-brand-700: oklch(0.44 0.15 275);
	--color-brand-800: oklch(0.36 0.12 275);

	/* Surfaces and text. */
	--color-background: oklch(0.99 0.004 275);
	--color-surface: oklch(1 0 0);
	--color-foreground: oklch(0.24 0.015 275);
	--color-muted-foreground: oklch(0.48 0.02 275);
	--color-border: oklch(0.89 0.008 275);

	/* Type and shape. */
	--font-sans:
		ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
	--radius-card: 0.75rem;
}

/*
 * Base styles.
 *
 * Everything below is global. Component styles stay in the component.
 */
@layer base {
	html {
		scroll-behavior: smooth;
	}

	body {
		background-color: var(--color-background);
		color: var(--color-foreground);
		font-family: var(--font-sans);
		line-height: 1.6;
		-webkit-font-smoothing: antialiased;
	}

	/* A visible focus ring on everything that can be focused. Removing the
	   default outline without replacing it makes a site unusable by keyboard. */
	:focus-visible {
		outline: 2px solid var(--color-brand-600);
		outline-offset: 2px;
	}

	/*
	 * Lists keep their markers off, but they keep their semantics too.
	 *
	 * Tailwind's preflight sets `list-style: none` on every list, and Safari
	 * reads that as "this list is decorative": it drops the list out of the
	 * accessibility tree, so VoiceOver reads the items as loose text instead
	 * of a list. An empty marker string looks exactly the same — nothing is
	 * drawn — and Safari still treats the list as a list.
	 */
	ul,
	ol,
	menu {
		list-style-type: '';
	}

	/* Respect the operating system's "reduce motion" setting. */
	@media (prefers-reduced-motion: reduce) {
		html {
			scroll-behavior: auto;
		}

		*,
		*::before,
		*::after {
			animation-duration: 0.01ms !important;
			animation-iteration-count: 1 !important;
			transition-duration: 0.01ms !important;
		}
	}
}
```

Tailwind only emits the theme variables that are actually used. A step like `--radius-card` will
not appear in the built CSS until a component uses it — that is tree-shaking, not a broken token.

A few rules we follow, and check properly in chapter 13:

- Body text (`--color-foreground` on `--color-background`) must reach a contrast ratio of at least
  4.5:1.
- Large text and interface borders need 3:1.
- Colour never carries meaning on its own — the current page in the navigation is marked with
  `aria-current`, not only with a background colour.
- **Lists keep their semantics.** Tailwind's preflight removes the markers from every list, and
  Safari drops a list out of the accessibility tree when its markers are gone: VoiceOver reads the
  items as loose text instead of "list, four items". The base styles swap `list-style: none` for
  an empty marker string — nothing is drawn, and the list is still a list.

## 4. Base styles

Two global rules belong in the CSS file rather than in a component:

- **A visible focus ring.** `:focus-visible` gets a two-pixel outline. Removing the browser's
  default outline without replacing it makes a site unusable by keyboard.
- **Respect `prefers-reduced-motion`.** When the operating system asks for less motion, animation
  and transitions are switched off.

Both are in the `layout.css` you just pasted.

## 5. The shell

Four components, each with one job. They live in `src/lib/components/`.

Imports like `#lib/components/Wordmark.svelte` use the `#lib` alias from `package.json` — it points
at `src/lib`, so `#lib/...` is the same as `src/lib/...`.

### The skip link

The first thing a keyboard user reaches. It is invisible until it receives focus, then it appears in
the top-left corner. `sr-only` hides it visually but keeps it in the accessibility tree.

Create `src/lib/components/SkipLink.svelte`:

```svelte
<!--
	The first thing a keyboard user reaches. It is invisible until it receives
	focus, then it appears in the top-left corner.
-->
<a
	href="#main"
	class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-white"
>
	Skip to content
</a>
```

### The wordmark

The placeholder brand mark. It is a link to the home page.

Create `src/lib/components/Wordmark.svelte`:

```svelte
<!--
	The placeholder brand mark. Swap the letters and the styling for the real
	logo; keep it a link to the home page.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<a href={resolve('/')} class="inline-flex items-center gap-2 font-semibold tracking-tight">
	<span
		class="inline-flex size-8 items-center justify-center rounded-md bg-brand-600 text-sm font-bold text-white"
	>
		A
	</span>
	<span class="text-lg">ASK</span>
</a>
```

### The header

The header holds the wordmark, the main navigation and the manual theme switch. Three details are
worth copying:

- `aria-current="page"` marks the page you are on, so it is announced by screen readers.
- The links are written with `resolve()` instead of raw strings. The ESLint rule
  `svelte/no-navigation-without-resolve` enforces this: `resolve()` produces the correct URL when
  the site is deployed under a sub-path. Ignore the rule and you get a site that breaks the day
  someone puts it behind `/ask/`.
- The theme switch toggles a `dark` class on the `<html>` element. The class is what the `dark:`
  variants in the components react to, and it is what the dark palette in `layout.css` overrides.
  The switch itself arrives in chapter 13, together with the dark palette.

Create `src/lib/components/SiteHeader.svelte`:

```svelte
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

	// The theme. Dark mode is opt-in through a class on `<html>`, toggled here by
	// hand (chapter 13) and remembered between visits in `localStorage`.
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
```

### The footer

Create `src/lib/components/SiteFooter.svelte`:

```svelte
<footer class="border-t border-border bg-surface">
	<div
		class="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
	>
		<p>ASK — the Accessible Survey Kit. Under development.</p>
		<p>Placeholder content. The real site arrives in the next chapters.</p>
	</div>
</footer>
```

The legal links (About, Privacy) arrive in chapter 06.

## 6. Wiring the shell together

The root layout renders the shell around every page. Replace `src/routes/+layout.svelte` with:

```svelte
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
```

Two accessibility details in there:

- `<main id="main">` is the target the skip link points at. `tabindex="-1"` lets the browser move
  focus into it when the link is followed.
- `<nav aria-label="Main">` names the navigation landmark, so a screen-reader user can jump to it
  directly.

And one more, added in chapter 13: after every client-side navigation the focus moves to `<main>`, so
a keyboard or screen-reader user is not left on the previous page's context when the content swaps.
Without it, the browser keeps the focus where it was and the new page is simply not spoken. The
initial page load is left alone, so focus starts at the document rather than being dropped into
`<main>`.

## 7. Honest links

The navigation links to `/blog` and `/up-to-date`. Those pages do not exist yet, and a navigation
that leads to a 404 is worse than no navigation at all. So we add placeholders that say what is
coming.

Create `src/routes/blog/+page.svelte`:

<!-- prettier-ignore -->
```svelte
<h1>Blog</h1>
<p>Posts arrive in chapter 04.</p>
```

Create `src/routes/up-to-date/+page.svelte`:

<!-- prettier-ignore -->
```svelte
<h1>Up to Date</h1>
<p>The latest announcement and the waitlist form arrive in chapters 08 to 11.</p>
```

Chapter 04 replaces the blog placeholder with the real blog, and chapter 11 replaces the other one.

## 8. Check the result

Start the dev server:

```sh
npm run dev
```

Look at <http://localhost:5173>. You should see the header with the wordmark and three navigation
items, the page content in the middle, and the footer at the bottom.

Now try the keyboard:

1. Press **Tab** once. The skip link appears in the top-left corner.
2. Press **Enter**. The focus moves into the main content.
3. Press **Tab** a few times. The navigation links get a visible focus ring.

If you cannot see the focus ring, the styles in `layout.css` are not being applied.

Then check the type checker and the formatter:

```sh
npm run check
npm run format
```

Both must pass. `npm run check` is where a typo in a token name shows up: `bg-brand-60` instead of
`bg-brand-600` is not a type error, but a wrong colour is not a type error either — that is what the
accessibility checks in chapter 13 are for.

## 9. Update the status tables

Mark chapter 02 as done. In `README.md`, in the **Status** table, replace the row for chapter 02:

```text
| 02      | Design system                                                     | planned |
```

with:

```text
| 02      | [Design system](docs/02-design-system.md)                         | done    |
```

In `docs/README.md`, in the chapter table, replace the row for chapter 02:

```text
| 02  | Design system                                                | Brand tokens and the app shell                                                     |
```

with:

```text
| 02  | [Design system](02-design-system.md)                         | Brand tokens and the app shell                                                     |
```

And update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 02–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 03–15 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 10. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. Then confirm which files changed:

```sh
git status --porcelain
```

You should see the new components, the two placeholder pages, the rewritten `layout.css` and
`+layout.svelte`, the two status tables, and `docs/02-design-system.md` — the chapter file itself,
which chapter 01 step 8 copies into the project. Nothing else.

## 11. Commit

```sh
git add -A
git commit -m "feat: add design tokens and the app shell"
```

That is the end of chapter 02. Next: [Chapter 03 — Homepage](03-homepage.md).
