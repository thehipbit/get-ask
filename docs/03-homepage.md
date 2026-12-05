# Chapter 03 — Homepage

**What you will build:** the front door of the site — a hero, three feature cards, the accessibility
pitch and a waitlist call to action — plus the first two components from
[shadcn-svelte](https://www.shadcn-svelte.com/).

The homepage is also the first page we render ahead of time: it never changes between requests, so
it becomes a static HTML file at build time.

**Time:** about 30 minutes.

> This chapter assumes chapter 02 is done, including its `npm install`.

---

## 1. The brief

The homepage has four jobs, in this order:

1. Say what ASK is, in one sentence a visitor can repeat.
2. Show three reasons to believe it.
3. Explain the accessibility promise — this is the product, so it has to be the argument.
4. Get the visitor onto the waitlist.

Everything on this page is static. There is no database call, no form, no JavaScript beyond
SvelteKit's hydration.

The copy in this chapter is **placeholder copy**. It is written to be plausible, not final — you will
replace it with the real marketing text later.

## 2. Bring in two components

The homepage needs a button and a card. We take them from shadcn-svelte, which does something
unusual: instead of installing a component library, it **writes the component source into your
repository**. You own the files afterwards, and you can change them.

### Configure the CLI

The CLI reads a `components.json` file in the project root. We write it by hand so that every value
in it is explained:

```json
{
	"$schema": "https://shadcn-svelte.com/schema.json",
	"tailwind": {
		"css": "src/routes/layout.css",
		"baseColor": "neutral"
	},
	"aliases": {
		"lib": "#lib",
		"utils": "#lib/utils/cn",
		"components": "#lib/components",
		"ui": "#lib/components/ui",
		"hooks": "#lib/hooks"
	},
	"typescript": true,
	"registry": "https://shadcn-svelte.com/registry"
}
```

Four things in there are worth knowing:

- `tailwind.css` points at our global stylesheet — the file where the component colours come from.
- `tailwind.baseColor` decides the default palette of the generated components. It cannot be changed
  later.
- `aliases` tells the CLI where to put files and what import paths to write into them. We use the
  `#lib` alias from chapter 00, and the `ui` alias points at `src/lib/components/ui`. The
  `hooks` alias points at a directory this project does not use yet — the CLI only resolves the
  path, so nothing breaks.
- `registry` is where the component source is fetched from.

### Mirror the `#lib` alias in the TypeScript config

The CLI looks for an alias in two places: the `paths` map of `tsconfig.json`, and the `imports`
map of `package.json`. Ours only exists in `package.json`, so the CLI already finds it — the
`add` command works without the step below.

We add it anyway, because plenty of other tools (editors, type checkers, bundler plugins) only read
`tsconfig.json`. In `tsconfig.json`, inside `compilerOptions`, add a `paths` block:

```jsonc
// The `#lib` alias, mirrored from the "imports" map in package.json so that
// tools which read tsconfig (the shadcn-svelte CLI, for one) can resolve it.
"paths": {
	"#lib": ["./src/lib/index.ts"],
	"#lib/*": ["./src/lib/*"]
}
```

### The one helper the components need

The generated components import two things from a `cn` helper: a function that merges class names,
and a type that adds a bindable `ref` to a set of element attributes. Create
`src/lib/utils/cn.ts`:

```ts
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merge class names.
 *
 * `clsx` handles conditional class lists, `tailwind-merge` resolves conflicts
 * between Tailwind utilities — so the last `px-*` wins instead of both ending
 * up in the class attribute.
 */
export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}

/**
 * Add a bindable `ref` to a set of element attributes.
 *
 * The shadcn components use it so `bind:this` works with a typed element.
 */
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
```

Note the path: `src/lib/utils/cn.ts`, not `src/lib/utils.ts`. Our `src/lib/utils/` directory already
exists (it holds the slug helper from chapter 00), and the `utils` alias in `components.json` points
at `#lib/utils/cn` to match.

The helper needs two dependencies:

```sh
npm install clsx tailwind-merge
```

### Add the components

```sh
npx shadcn-svelte@1.8.1 add button card -y
```

- `1.8.1` pins the CLI. The component source itself is fetched live from the registry, so if
  upstream changes you may see a diff — that is a registry change, not a mistake.
- `-y` skips the confirmation prompt.

The CLI writes:

```text
src/lib/components/ui/button/   button.svelte, index.ts
src/lib/components/ui/card/     card.svelte, card-header.svelte, card-title.svelte,
                                card-description.svelte, card-content.svelte,
                                card-footer.svelte, card-action.svelte, index.ts
```

and adds `tailwind-variants` to `package.json`.

### Do not lint code you do not own

The generated button links with a plain `href`, which trips the rule we met in chapter 02
(`svelte/no-navigation-without-resolve`). We are not going to edit vendored files, so we relax the
rule for that directory. In `eslint.config.js`, add a block before the last one:

```js
{
	// Vendored shadcn-svelte components. We do not own these files, so the
	// rules we apply to our own code do not apply to them.
	files: ['src/lib/components/ui/**'],
	rules: {
		'svelte/no-navigation-without-resolve': 'off'
	}
},
```

## 3. Teach the components our colours

The shadcn components expect a set of semantic colour names: `background`, `foreground`, `primary`,
`card`, `muted`, `border` and more. If we do nothing, they fall back to their own default palette
and the homepage looks like it was bought from a different shop.

So we map those names onto our brand. Replace `src/routes/layout.css` with:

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
 *
 * The shadcn-svelte components expect a set of semantic names — background,
 * foreground, primary, card, muted, border and so on. We keep those names and
 * point them at our own brand colours, so the components look like the rest of
 * the site instead of looking like a different project.
 */
@theme {
	/* Type and shape. */
	--font-sans:
		ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
	--radius-card: 0.75rem;
}

/* The raw values. Everything below is a name; these are the colours. */
:root {
	--radius: 0.625rem;

	/* The brand scale: one hue, six steps. */
	--brand-100: oklch(0.93 0.04 275);
	--brand-300: oklch(0.78 0.1 275);
	--brand-500: oklch(0.6 0.16 275);
	--brand-600: oklch(0.52 0.17 275);
	--brand-700: oklch(0.44 0.15 275);
	--brand-800: oklch(0.36 0.12 275);

	--background: oklch(0.99 0.004 275);
	--foreground: oklch(0.24 0.015 275);

	--card: oklch(1 0 0);
	--card-foreground: oklch(0.24 0.015 275);

	--primary: var(--brand-600);
	--primary-foreground: oklch(0.99 0.004 275);

	--secondary: var(--brand-100);
	--secondary-foreground: var(--brand-800);

	--muted: oklch(0.96 0.006 275);
	--muted-foreground: oklch(0.48 0.02 275);

	--accent: var(--brand-100);
	--accent-foreground: var(--brand-800);

	--destructive: oklch(0.55 0.2 25);

	--border: oklch(0.89 0.008 275);
	--input: oklch(0.89 0.008 275);
	--ring: var(--brand-600);
}

/*
 * Dark mode.
 *
 * The class is opt-in: it is toggled by the manual switch in the header, and
 * the reader can also ask the operating system for dark colours — but the
 * class is what we style against, because we do not want the site to follow
 * the system while the palette is still being worked on.
 *
 * Every token below is the dark counterpart of the light value in `:root`.
 * The values are picked so text keeps a contrast ratio of at least 4.5:1
 * against its background in dark mode as well — the same WCAG 2.2 AA bar the
 * light palette was checked against in chapter 02.
 */
.dark {
	/* Surfaces and text, stepped down from the light values. */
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

/*
 * Map the raw values onto Tailwind's colour utilities.
 *
 * `inline` means the utility uses the value as written, so `--color-primary`
 * resolves to `var(--primary)` at the point of use instead of copying the
 * colour into the theme. That is what makes a `.dark` block able to override
 * the colours later.
 */
@theme inline {
	--color-brand-100: var(--brand-100);
	--color-brand-300: var(--brand-300);
	--color-brand-500: var(--brand-500);
	--color-brand-600: var(--brand-600);
	--color-brand-700: var(--brand-700);
	--color-brand-800: var(--brand-800);

	--color-background: var(--background);
	--color-foreground: var(--foreground);
	--color-surface: var(--card);
	--color-card: var(--card);
	--color-card-foreground: var(--card-foreground);
	--color-primary: var(--primary);
	--color-primary-foreground: var(--primary-foreground);
	--color-secondary: var(--secondary);
	--color-secondary-foreground: var(--secondary-foreground);
	--color-muted: var(--muted);
	--color-muted-foreground: var(--muted-foreground);
	--color-accent: var(--accent);
	--color-accent-foreground: var(--accent-foreground);
	--color-destructive: var(--destructive);
	--color-border: var(--border);
	--color-input: var(--input);
	--color-ring: var(--ring);

	--radius-sm: calc(var(--radius) - 4px);
	--radius-md: calc(var(--radius) - 2px);
	--radius-lg: var(--radius);
	--radius-xl: calc(var(--radius) + 4px);
}

/*
 * Dark mode is opt-in through a class, not the operating system setting. The
 * shadcn components ship `dark:` variants; without this line Tailwind would
 * apply them automatically whenever the reader's system is dark, and our
 * light-only palette would look broken. Chapter 13 adds the dark palette.
 */
@custom-variant dark (&:is(.dark *));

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
		outline: 2px solid var(--color-primary);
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

Three parts are worth pointing out:

- **`:root` holds the raw values.** These are the actual colours.
- **`@theme inline` maps them onto Tailwind's utilities.** `--color-primary: var(--primary)` is
  what turns `bg-primary` into our brand colour. The `inline` keyword means the utility resolves
  the variable where it is used, which is what lets a `.dark` block override the palette later.
- **`@custom-variant dark (&:is(.dark *))` makes dark mode opt-in.** The shadcn components ship
  `dark:` variants. Without this line Tailwind would apply them automatically when the reader's
  system is dark — and our light-only palette would look broken. We add the dark palette in
  chapter 13.

Our brand scale lives in `:root` as `--brand-100` … `--brand-800`, and the semantic tokens point
at it: `--primary: var(--brand-600)`. Change `--brand-600` and the primary buttons follow — the
brand really is the single source of truth.

The `@theme inline` block then maps both onto Tailwind's utilities, so `bg-brand-600` and
`bg-primary` end up as the same colour.

## 4. Build the homepage

Four new files.

### The hero

`src/lib/components/Hero.svelte`:

```svelte
<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
</script>

<section class="mx-auto max-w-3xl py-8 text-center sm:py-16">
	<p class="mb-4 text-sm font-semibold tracking-wide text-primary uppercase">
		Under development — join the waitlist
	</p>

	<h1 class="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
		Surveys that work for everyone
	</h1>

	<p class="mx-auto mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">
		ASK is a survey kit that treats accessibility as a feature rather than a retrofit. Build a
		questionnaire once, and let everyone answer it — with a keyboard, with a screen reader, with
		joystick, with whatever they happen to be using.
	</p>

	<div class="mt-10 flex flex-wrap items-center justify-center gap-3">
		<Button size="lg" href={resolve('/up-to-date')}>Join the waitlist</Button>
		<Button size="lg" variant="outline" href={resolve('/blog')}>Read the blog</Button>
	</div>
</section>
```

Two details: the buttons are `<a>` elements, because the shadcn `Button` renders a link when you
give it an `href`; and the URLs go through `resolve()`, as in chapter 02.

### A feature card

`src/lib/components/FeatureCard.svelte`:

```svelte
<script lang="ts">
	import { Card, CardDescription, CardHeader, CardTitle } from '#lib/components/ui/card/index.js';

	let {
		title,
		description
	}: {
		title: string;
		description: string;
	} = $props();
</script>

<Card class="h-full">
	<CardHeader>
		<CardTitle class="text-lg">{title}</CardTitle>
		<CardDescription class="text-base">{description}</CardDescription>
	</CardHeader>
</Card>
```

The card takes a `title` and a `description` as props. That is the whole component — the shadcn
`Card` handles the styling.

### The waitlist call to action

`src/lib/components/WaitlistCta.svelte`:

```svelte
<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
</script>

<section class="rounded-xl bg-muted px-6 py-12 text-center sm:px-12">
	<h2 class="text-2xl font-semibold tracking-tight sm:text-3xl">Get ASK when it is ready</h2>

	<p class="mx-auto mt-4 max-w-xl text-muted-foreground">
		We are building in the open and shipping in small pieces. Join the waitlist and we will tell you
		the moment early access opens — no newsletters, no drip campaigns.
	</p>

	<div class="mt-8">
		<Button size="lg" href={resolve('/up-to-date')}>Join the waitlist</Button>
	</div>
</section>
```

### The page itself

`src/routes/+page.svelte`:

```svelte
<script lang="ts">
	import FeatureCard from '#lib/components/FeatureCard.svelte';
	import Hero from '#lib/components/Hero.svelte';
	import WaitlistCta from '#lib/components/WaitlistCta.svelte';

	const features = [
		{
			title: 'Built on the standard',
			description:
				'WCAG 2.2 AA is the baseline, not the ceiling. Every question type is tested with keyboard and screen reader users before it ships.'
		},
		{
			title: 'Keyboard first',
			description:
				'Every interaction works without a mouse. Focus order, focus rings and skip links are part of the design, not a patch applied at the end.'
		},
		{
			title: 'Reads properly out loud',
			description:
				'Real semantic markup, real labels, real error messages. If a screen reader cannot read a question, it does not ship.'
		}
	];
</script>

<Hero />

<section aria-labelledby="features-heading" class="py-12">
	<h2 id="features-heading" class="text-2xl font-semibold tracking-tight sm:text-3xl">
		What you get
	</h2>

	<ul class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
		{#each features as feature (feature.title)}
			<li>
				<FeatureCard title={feature.title} description={feature.description} />
			</li>
		{/each}
	</ul>
</section>

<section aria-labelledby="accessibility-heading" class="py-12">
	<div class="grid gap-8 md:grid-cols-2 md:items-center">
		<div>
			<h2 id="accessibility-heading" class="text-2xl font-semibold tracking-tight sm:text-3xl">
				Accessibility is not something we add later
			</h2>

			<p class="mt-4 text-muted-foreground">
				Most survey tools treat accessibility as an export format. ASK is built the other way round:
				the accessible version is the only version. There is no "accessible mode" to switch on, and
				nothing is held back for later.
			</p>
		</div>

		<ul class="space-y-3 text-muted-foreground">
			<li>
				<div class="flex gap-3">
					<span aria-hidden="true" class="font-semibold text-primary">✓</span>
					<span>Questions that announce their type, their label and their options.</span>
				</div>
			</li>
			<li>
				<div class="flex gap-3">
					<span aria-hidden="true" class="font-semibold text-primary">✓</span>
					<span>Errors that say what went wrong and how to fix it.</span>
				</div>
			</li>
			<li>
				<div class="flex gap-3">
					<span aria-hidden="true" class="font-semibold text-primary">✓</span>
					<span>Progress that never relies on colour alone.</span>
				</div>
			</li>
			<li>
				<div class="flex gap-3">
					<span aria-hidden="true" class="font-semibold text-primary">✓</span>
					<span>Works on a phone, on a slow connection, on a screen reader.</span>
				</div>
			</li>
		</ul>
	</div>
</section>

<WaitlistCta />
```

Four accessibility details:

- Every `<section>` has an `aria-labelledby` pointing at its heading, so a screen reader can jump
  between sections by name.
- The feature list is a real `<ul>` with `<li>` items — a list of things is a list in the markup.
  The grid sits on the `<ul>`, not on the `<li>`s, so every item is still a list item.
- The checklist keeps its layout on an inner `<div>`, not on the `<li>`. Safari decides whether a
  list is a list by looking for real list items, and a `<li>` that is a flex container is not one:
  `display: flex` on the `<li>` would cost the checklist its list semantics. The base styles from
  chapter 02 keep the markers invisible without emptying the list out of the accessibility tree.
- The checkmarks are decorative: `aria-hidden="true"` hides them, because the text next to them
  already says the same thing.

## 5. Render it ahead of time

The homepage never changes between requests. Tell SvelteKit to render it at build time by creating
`src/routes/+page.ts`:

```ts
// The homepage never changes between requests, so it is rendered to plain HTML
// at build time and served as a static file.
export const prerender = true;
```

A file with only `+page.ts` (and no `+page.server.ts`) is a _universal_ load module: it runs on the
server and in the browser. `prerender` is a page option, so it works here.

Now build and look at what came out:

```sh
npm run build
```

There is a new `index.html` in the output — that is the homepage, frozen at build time. The Worker
will serve it as a static file without running any JavaScript for the initial paint.

## 6. Check the result

```sh
npm run dev
```

Open <http://localhost:5173>. You should see the hero, three cards, the accessibility section and
the call to action, with the buttons in the brand colour.

Then check the code:

```sh
npm run check
npm run lint
npm test
```

All must pass.

## 7. Update the status tables

In `README.md`, in the **Status** table, replace the row for chapter 03:

```text
| 03      | Homepage                                                          | planned |
```

with:

```text
| 03      | [Homepage](docs/03-homepage.md)                                   | done    |
```

In `docs/README.md`, in the chapter table, replace the row for chapter 03:

```text
| 03  | Homepage                                                     | The static landing page                                                            |
```

with:

```text
| 03  | [Homepage](03-homepage.md)                                   | The static landing page                                                            |
```

And update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 03–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 04–15 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

Prettier also reformats the ten vendored `src/lib/components/ui/**` files: the registry ships
double quotes and its own indentation, the project uses single quotes and tabs. That is expected —
and it means a later `shadcn-svelte update` will show a large diff, because the upstream files
and the formatted ones have drifted apart.

## 8. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. Then look at what changed:

```sh
git status --porcelain
```

You should see the new components, the vendored `ui/` directory, `components.json`, the rewritten
`layout.css` and `+page.svelte`, the new `+page.ts`, the two edited config files, the two status
tables, and `docs/03-homepage.md`.

## 9. Commit

```sh
git add -A
git commit -m "feat: build the homepage with shadcn-svelte components"
```

That is the end of chapter 03. Next: [Chapter 04 — Blog](04-blog.md).
