# Chapter 13 — Accessibility

**What you will build:** the last hardening pass before the site goes live — a dark palette with a
manual switch, focus management for screen-reader and keyboard users, and automated accessibility
checks with axe-core.

**Time:** about 45 minutes.

> This chapter assumes chapter 12 is done.

---

## 1. The brief

The product is ASK — the accessible survey kit. The website is the proof: every feature we build is
held to the same standard it asks of survey answers. And the site itself has to practise what it
preaches, because nobody reads a page of accessibility advice and then ships a site that fails the
first check.

We target **WCAG 2.2 AA**.

Three pieces of work, in the order we do them.

**The site needs a dark palette.** The design system in chapter 02 defined the light palette and
promised a dark one; the shadcn components already ship `dark:` variants; and `src/routes/layout.css`
already carried the line that makes those variants opt-in through a class:

```css
@custom-variant dark (&:is(.dark *));
```

The line was there, but the palette it switched to did not exist, and nothing in the app could turn
the class on. Chapter 13 adds the dark values and the switch that toggles the class.

**Focus has to survive the app.** SvelteKit navigates without reloading the page. When it swaps the
content of the page, it does not move the focus, and it does not tell anybody about it. A keyboard
user who just pressed a link can therefore end up on a page whose content has already changed under
them, and a screen reader user is never informed. The same gap sits after a failed form submit: the
error is announced with `role="alert"`, but the focus stays where the user was typing, so a keyboard
user has to find the message by hand.

**The checks have to be automated.** We wrote down the manual checklist in chapter 02 and follow it
by hand. The automated half should run on every page, in the same commit that changes the markup.

## 2. The dark palette

The dark values live in the same file as the light ones, in a `.dark` block that comes after the
light `:root` block and before the `@theme inline` block:

```css
.dark {
	--background: oklch(0.16 0.02 275);
	--foreground: oklch(0.92 0.02 275);
	--card: oklch(0.2 0.03 275);
	--card-foreground: oklch(0.92 0.02 275);

	--primary: oklch(0.7 0.08 275);
	--primary-foreground: oklch(0.16 0.02 275);

	--secondary: oklch(0.24 0.03 275);
	--secondary-foreground: oklch(0.9 0.02 275);

	--muted: oklch(0.24 0.03 275);
	--muted-foreground: oklch(0.72 0.03 275);

	--accent: oklch(0.24 0.03 275);
	--accent-foreground: oklch(0.9 0.02 275);

	--destructive: oklch(0.62 0.18 25);

	--border: oklch(0.3 0.03 275);
	--input: oklch(0.3 0.03 275);
	--ring: oklch(0.7 0.08 275);

	/* The brand scale, retuned for a dark background. The mid steps have to be
	   light enough that white text keeps its contrast on them. */
	--brand-100: oklch(0.28 0.05 275);
	--brand-300: oklch(0.75 0.1 275);
	--brand-500: oklch(0.65 0.15 275);
	--brand-600: oklch(0.7 0.08 275);
	--brand-700: oklch(0.78 0.1 275);
	--brand-800: oklch(0.85 0.05 275);

	/*
	 * Code. On a dark background the same hues need a higher lightness to clear
	 * 4.5:1 against the darker code background (`--muted`).
	 */
	--code-comment: oklch(0.75 0.03 275);
	--code-keyword: oklch(0.68 0.16 25);
	--code-string: oklch(0.68 0.1 150);
	--code-attribute: oklch(0.68 0.13 250);
	--code-function: oklch(0.68 0.11 300);
	--code-number: oklch(0.66 0.12 60);
	--code-punctuation: oklch(0.75 0.03 275);
}
```

The values are the dark counterparts of the light tokens in `:root`. The point of the design system
is that one token is the single source of truth, so the semantic tokens — `background`, `foreground`,
`primary`, `muted` and friends — are what the components read, and the `.dark` block overrides those.

The contrast has to hold in both modes. We check by hand, the way chapter 02 asked, and the numbers
for the pairs that carry text:

| Pair                           | Light     | Dark      | Verdict |
| ------------------------------ | --------- | --------- | ------- |
| Foreground on background       | 16.0:1    | 15.31:1   | pass    |
| Muted foreground on background | 6.37:1    | 7.81:1    | pass    |
| Primary on background          | 5.62:1    | 7.19:1    | pass    |
| Destructive on background      | 5.22:1    | 4.89:1    | pass    |
| Code token on muted            | 5.8–6.9:1 | 5.1–7.4:1 | pass    |

All of them clear the 4.5:1 bar for normal text, and the code tokens clear it in both modes. The
numbers were computed from the OKLCH values; a failing pair is a failing pair, and a failing pair is
fixed by changing the token, not by lowering the bar.

## 3. The manual toggle

The class alone is not enough: a reader has to be able to turn the thing on. We build a manual
switch in the header.

First, the saved theme has to reach the page before first paint, or the reader who chose dark mode
gets a flash of the light palette before the class lands. The script lives in `src/app.html` and
adds the class to the `<html>` element:

```html
<script>
	// Apply the saved theme before first paint, so a reader who chose dark
	// mode does not get a flash of the light palette first. The class lives
	// on <html>; Tailwind's `dark:` variants pick it up through the custom
	// variant declared in `src/routes/layout.css`.
	try {
		if (localStorage.getItem('theme') === 'dark') {
			document.documentElement.classList.add('dark');
		}
	} catch {
		// Private browsing and similar: fall back to light mode.
	}
</script>
```

Then the switch itself, in `src/lib/components/SiteHeader.svelte`. The state lives in the component,
the class lives on the document, and the choice is remembered:

<!-- prettier-ignore -->
```svelte
<script lang="ts">
	// ...the navigation from chapter 02...

	// The theme. Dark mode is opt-in through a class on `<html>`, toggled here by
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

<button
	type="button"
	onclick={toggleTheme}
	aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
	class="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
>
	<svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    width="1em"
    height="1em"
    class="size-5"
    aria-hidden="true"
  >
    <path class="hidden dark:inline" d="M12 4V2m0 18v2M6.414 6.414L5 5m12.728 12.728l1.414 1.414M4 12H2m18 0h2m-4.271-5.586L19.143 5M6.415 17.728L5 19.142M12 17a5 5 0 1 1 0-10a5 5 0 0 1 0 10" />
    <path class="inline dark:hidden" d="M9 6a9 9 0 0 0 9 9c.91 0 1.787-.134 2.614-.385A9 9 0 0 1 12 21A9 9 0 0 1 9.386 3.386A9 9 0 0 0 9 6" />
  </svg>
</button>
```

The button is a real button, not a styled link: it has a name that changes with the state, an icon
that is hidden from assistive technology, and a visible focus ring. The state is never carried by
colour alone — the accessible name says what the switch does.

## 4. Focus management

Two gaps, two fixes.

**After a client-side navigation**, focus should move to the main landmark. The fix is one callback
in `src/routes/+layout.svelte`:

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

The callback receives the navigation it belongs to, and SvelteKit reports the initial page load as a
navigation of type `enter`. On that one the fix does nothing, so focus stays at the document — a fresh
visitor should not land inside the main landmark before they have reached the navigation. Every later
navigation swapped the page, so it moves focus to the main landmark.

**After a failed form submit**, focus should move to the field that was wrong. The fix is an effect
in `src/lib/components/WaitlistForm.svelte`. The form hands its errors down through the `form`
prop, so an `$effect` keyed on that prop moves focus as soon as an error appears:

```ts
let emailInput = $state<HTMLInputElement | null>(null);
let consentInput = $state<HTMLInputElement | null>(null);

$effect(() => {
	if (form?.emailError) {
		emailInput?.focus();
	} else if (form?.consentError) {
		consentInput?.focus();
	}
});
```

The two fields use them through `bind:this`, on the email input and on the consent checkbox.

## 5. Automated checks with axe-core

Install the engine:

```sh
npm install --save-dev axe-core
```

Then run it on a page. The browser test project already runs component tests in Chromium through
Vitest, and axe is a browser library, so it runs there.

Create `src/routes/+page.svelte.test.ts`:

```ts
import { expect, test } from 'vitest';
import axe from 'axe-core';
import { render } from 'vitest-browser-svelte';
import Page from './+page.svelte';

test('the homepage has no accessibility violations', async () => {
	const { container } = await render(Page);
	const results = await axe.run(container);
	expect(results.violations).toEqual([]);
});
```

The client test project picks it up through its include pattern (`src/**/*.svelte.{test,spec}.{js,ts}`),
and `npm test` runs it in Chromium while the plain unit tests run in Node.

What the automated checks cover: landmarks, heading order, a page has a heading, forms have labels,
links have names, lists are lists, and colour contrast. The checks that need a human reading order,
a keyboard-only flow or a screen reader going out loud stay manual — the automated checks are the
floor, not the ceiling.

## 6. Update the status tables

Mark chapter 13 as done.

In `README.md`, in the **Status** table, replace the row for chapter 13:

```text
| 13      | Accessibility                                                     | planned |
```

with:

```text
| 13      | [Accessibility](docs/13-accessibility.md)                     | done    |
```

Nothing moves: chapters 15, 16 and 17 stay where they are, still planned.

In `docs/README.md`, replace:

```text
| 13  | Accessibility                                                | WCAG 2.2 AA hardening and automated checks                                         |
```

with:

```text
| 13  | [Accessibility](13-accessibility.md)                    | WCAG 2.2 AA hardening and automated checks                                         |
```

And update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 14–16 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 15–17 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 7. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. `npm test` runs both projects — the new axe test runs in Chromium, the rest in
Node.

Then, with the dev server running, look at the site:

1. Toggle dark mode from the header and read the homepage in dark.
2. Turn it off again.
3. Press the skip link, and check the focus ring.
4. Go to <http://localhost:5173/up-to-date>, submit the form with an invalid email, and check that
   focus lands on the error.

## 8. Commit

```sh
git add -A
git commit -m "feat: add the accessibility hardening"
```

That is the end of chapter 13. Next: [Chapter 14 — Testing](14-testing.md).
