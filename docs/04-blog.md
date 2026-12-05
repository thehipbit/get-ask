# Chapter 04 — Blog

**What you will build:** a blog. Three posts written in Markdown, frontmatter checked at build
time, an index page that features the newest post, and a page per post.

Like the homepage, the whole blog is rendered ahead of time: nothing about a post changes between
requests, so there is no reason to run the Worker for it.

**Time:** about 45 minutes.

> This chapter assumes chapter 03 is done, including its `npm install`.

---

## 1. The brief

The blog has four parts:

1. The **posts** — Markdown files in `src/content/blog/`, with metadata in the frontmatter.
2. The **content layer** — one module that finds the files, checks the metadata and hands back
   both the data and the rendered Markdown.
3. The **index page** at `/blog` — the newest post as a featured card, the earlier ones as a list.
4. The **post page** at `/blog/[slug]` — one post, with its title, date and body.

The posts in this chapter are **placeholder copy**. They are plausible, not final.

## 2. Why we build the content layer ourselves

SvelteKit has never shipped a built-in content collection API — there is no `defineCollection` to
import and no `<svelte:content>` element. Third-party packages can do this, but the three pieces
we need are all here already, and building the layer ourselves keeps every line of it visible:

- **mdsvex** compiles the Markdown into a Svelte component. It is already wired up: the `sv`
  scaffold added `mdsvex()` to the `preprocess` list in `vite.config.ts` and added `.md` to the
  `extensions` list.
- **Vite's `import.meta.glob`** finds the files. The list of posts is known at build time, so
  adding a post does not mean editing an index.
- **zod** checks the frontmatter. A post with a missing title fails the build, with a message that
  names the file — not a blank page at runtime.

That is about eighty lines of code, and every line of it is visible.

## 3. The content layer

### Install zod

```sh
npm install zod
```

### Let TypeScript know about `import.meta.glob`

`import.meta.glob` is a Vite feature, and Vite ships its own type declarations for it. SvelteKit
already pulls them in transitively, so this step is not strictly required — but listing
`vite/client` in `types` keeps the dependency visible instead of hidden.

In `tsconfig.json`:

```jsonc
"types": ["$app/types", "node", "vite/client", "./worker-configuration.d.ts"],
```

### The module

Create `src/lib/content/posts.ts`:

```ts
import type { Component } from 'svelte';
import { z } from 'zod';

/**
 * The frontmatter every blog post must have.
 *
 * Zod checks it while the site is being built. A post with a missing title, a
 * date written as "last tuesday" or a typo in a tag name fails the build with
 * a message that names the file — instead of breaking a page at runtime.
 */
export const postSchema = z.object({
	title: z.string().min(1).max(200).trim(),
	summary: z.string().min(1).max(500).trim(),
	date: z.coerce.date().transform((v) => new Date(v)),
	tags: z.array(z.string()).default([]),
	draft: z.boolean().default(false)
});

/** The frontmatter of a post, as zod understands it. */
export type PostFrontmatter = z.infer<typeof postSchema>;

/** A post's frontmatter plus the slug it is published under. */
export type Post = PostFrontmatter & { slug: string };

/**
 * What mdsvex gives us for every Markdown file: the compiled component, and
 * the frontmatter as plain (unvalidated) data.
 */
type PostModule = {
	default: Component;
	metadata: unknown;
};

/**
 * Every Markdown file in `src/content/blog`.
 *
 * `import.meta.glob` is a Vite feature: the file names are known at build
 * time, so Vite replaces this call with an import of every matching file. The
 * result is that adding a post is enough — no index to update.
 */
const modules = import.meta.glob('/src/content/blog/*.md', { eager: true }) as Record<
	string,
	PostModule
>;

function readPost(path: string, module: PostModule): Post {
	// "/src/content/blog/hello.md" -> "hello"
	const slug = path.split('/').pop()?.replace(/\.md$/, '') ?? '';

	const result = postSchema.safeParse(module.metadata);

	if (!result.success) {
		throw new Error(`Invalid frontmatter in ${path}:\n${z.prettifyError(result.error)}`);
	}

	return { slug, ...result.data };
}

const allPosts = Object.entries(modules)
	.map(([path, module]) => readPost(path, module))
	.sort((a, b) => b.date.getTime() - a.date.getTime());

/**
 * Every published post, newest first. Drafts are left out.
 *
 * `allPosts` is already sorted, and `filter` keeps that order, so this list
 * is sorted too — there is no need to sort it again.
 */
const publishedPosts = allPosts.filter((post) => !post.draft);

/** A map of every published post keyed by slug, for O(1) lookup. */
const publishedPostsMap = new Map(publishedPosts.map((post) => [post.slug, post] as const));

/**
 * Every published post, newest first. Drafts are left out.
 *
 * Pass a `limit` to get only the newest few posts — `getPosts(3)` for the
 * three newest. A limit has to be a whole number of posts: `0`, a negative
 * number and a fraction are all mistakes, so the function refuses them
 * instead of quietly returning something else.
 */
export function getPosts(limit?: number): Post[] {
	if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
		throw new RangeError(`The post limit must be a whole number of posts, got ${limit}`);
	}

	return publishedPosts.slice(0, limit ?? publishedPosts.length);
}

/** One published post by slug, or `undefined` if there is no such post. */
export function getPost(slug: string): Post | undefined {
	return publishedPostsMap.get(slug);
}

/**
 * The compiled Markdown component for a post.
 *
 * The component is not data — it cannot be sent to the browser as JSON — so
 * the page component looks it up by slug instead of receiving it from `load`.
 */
export function getPostComponent(slug: string): Component | undefined {
	const entry = Object.entries(modules).find(([path]) => path.endsWith(`/${slug}.md`));

	return entry?.[1].default;
}
```

Seven things in there are worth pointing out.

**The schema is the contract.** `postSchema` says what every post must have: a title, a summary, a
date, tags and a draft flag. `z.coerce.date()` accepts both `2026-01-15` (which YAML turns into a
`Date`) and a quoted `"2026-01-15"` (a string). `tags` and `draft` have defaults, so a post only
has to spell out what is different.

**The glob finds the files.** `import.meta.glob('/src/content/blog/*.md', { eager: true })` is
replaced by Vite at build time with an import of every matching file. The pattern is relative to
the project root, not to this file. The keys are the paths, so the slug is the file name without
the extension: `why-we-are-building-ask.md` is published at `/blog/why-we-are-building-ask`.

One thing to know about `eager: true`: every post's compiled Markdown ends up in a single client
chunk, and the index page downloads it too — even if the reader never opens a post. For three
placeholder posts that is a rounding error. If the blog grows to hundreds of posts, the fix is a
route file per post, so each one ships only its own body.

**A bad post breaks the build.** `safeParse` does not throw; it returns a result. We check the
result and throw a message that names the file and lists every problem with it. A post with a
number instead of a summary and a date that is not a date produces:

```text
Invalid frontmatter in /src/content/blog/hello.md:
✖ Invalid input: expected string, received number
  → at summary
✖ Invalid input: expected date, received Date
  → at date
```

and the build stops there, with the file name in the message. (`z.prettifyError` is a zod 4 API —
it turns the list of problems into those two lines.)

**The component is not data.** A Svelte component cannot be sent to the browser as JSON, so
`load` cannot return it. That is why there are two functions: `getPost()` returns the frontmatter
(which _is_ data), and `getPostComponent()` returns the compiled Markdown, which the page component
looks up by slug.

**The published list is built once.** `allPosts` holds every post, drafts included, and it is
already sorted newest-first. `publishedPosts` is that list with the drafts taken out — and because
`filter` keeps the order, it is sorted too, without sorting it a second time. Both the list and the
map are built when the module loads, not on every call.

**A slug is a key, so a map beats a search.** `getPost()` used to walk the whole list with `find()`
and stop when it found a matching slug. `publishedPostsMap` holds the same posts keyed by slug, so
the lookup is one step instead of a scan — `map.get(slug)` instead of `list.find(...)`.

**A limit has to be a whole number of posts.** `getPosts(3)` hands back the three newest posts.
`0`, a negative number and `1.5` are not counts of posts at all, so `getPosts` throws a
`RangeError` rather than quietly returning something the caller did not ask for. A limit that is
not given means "all of them".

The import at the top of the file uses the `#lib` alias from chapter 00 — `#lib/content/posts.js`
is `src/lib/content/posts.ts`.

## 4. Dates

A date has to be written the same way everywhere, so it gets its own helper. Create
`src/lib/utils/date.ts`:

```ts
/**
 * Format a date the way a reader expects to see it.
 *
 * `en-GB` gives "15 January 2026" — day first, month as a word. A fixed
 * locale keeps the output the same on every machine, which matters because
 * the build output is compared against the committed files.
 */
const formatter = new Intl.DateTimeFormat('en-GB', {
	year: 'numeric',
	month: 'long',
	day: 'numeric'
});

export function formatDate(date: Date): string {
	return formatter.format(date);
}
```

The locale is fixed to `en-GB` on purpose. Without it, the output depends on the machine that ran
the build — and a build that produces different HTML on a different laptop is a build you cannot
compare against the committed files.

Two tests go with it, in `src/lib/utils/date.spec.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { formatDate } from './date';

describe('formatDate', () => {
	it('writes the date the way a reader expects', () => {
		expect(formatDate(new Date(2026, 0, 15))).toBe('15 January 2026');
	});

	it('is not affected by the time of day', () => {
		expect(formatDate(new Date(2026, 11, 31, 23, 59))).toBe('31 December 2026');
	});
});
```

## 5. The posts

Three files in `src/content/blog/`. The frontmatter is YAML; the body is Markdown.

### `src/content/blog/why-we-are-building-ask.md`

```md
---
title: Why we are building ASK
summary: Survey software treats accessibility as an export format. We think that is backwards, so we are starting from the other end.
date: 2026-01-15
tags:
  - about
  - accessibility
---

Most survey tools have an "accessible version" behind a toggle. You export a
document, upload it, and hope the result reads well with a screen reader. The
questions, the logic and the layout were designed for people who can see a
form, and accessibility arrives at the end, if at all.

ASK starts somewhere else.

## One version, and it is the accessible one

There is no accessible mode in ASK, because there is no other mode. Every
question type is built once, and it is built to be operated with a keyboard, a
screen reader, a switch or a joystick. If a question cannot be answered that
way, it does not ship.

That sounds like a constraint, and it is one — but it removes an entire class
of work later. A survey that was designed for a keyboard does not need an
accessibility pass. It needs a test.

## What that buys you

- Focus order that follows the reading order, always.
- Error messages that say what went wrong and how to fix it.
- Progress that never relies on colour alone.
- A form that works on a phone, on a slow connection, on a screen reader.

## Where we are

ASK is under active development. The public beta will be announced on this
blog and on the [Up to Date](/up-to-date) page. If you want early access, join
the waitlist.
```

### `src/content/blog/accessibility-is-a-feature-not-a-setting.md`

```md
---
title: Accessibility is a feature, not a setting
summary: Treating accessibility as an export format means it is always the thing that gets cut. Here is how we plan to keep it from being cut.
date: 2026-02-12
tags:
  - accessibility
  - process
---

The word "feature" does a lot of work in product teams. A feature is a thing
that can be scheduled, and scheduled things can be deprioritised. Accessibility
as a feature is accessibility as a candidate for the next sprint, and the next
sprint never comes.

So we are treating it as a property of the product instead.

## The test is the deliverable

Every question type in ASK goes through the same checklist before it is
considered done:

1. Can it be answered with the keyboard alone, in a sensible order?
2. Does a screen reader announce the question, its type and its options
   correctly?
3. Does the error state explain itself without colour?
4. Does it still work at 200% zoom, on a small screen, with reduced motion?

A question type that fails any of those is not "almost ready". It is not done.

## The uncomfortable part

This is slower than shipping the fast version. It is also cheaper: nobody has
to come back later and untangle a focus trap, re-label a group of radio
buttons, or work out why the error message is announced twice. We have watched
that work happen; we would rather not pay for it.

## What we are measuring

Not "does the audit pass". We run automated checks with
[axe-core](https://github.com/dequelabs/axe-core) on every page, and we do the
manual passes by hand. The automated checks are the floor, not the ceiling.
```

### `src/content/blog/building-in-the-open.md`

```md
---
title: Building in the open
summary: What we have shipped, what we are working on, and what is still a sketch. A running list, updated as things land.
date: 2026-03-19
tags:
  - news
  - roadmap
---

We are building ASK in the open. That means this blog doubles as a changelog:
if something shipped, it is written down here.

## Done

- The survey kit core: question types, branching logic, and a validation layer
  that explains itself.
- An accessibility test harness that runs on every build.
- This site, including the waitlist on the [Up to Date](/up-to-date) page.

## In progress

- Question authoring: a keyboard-first editor for people who write surveys,
  not just answer them.
- Import and export, so an existing survey can move in and out without being
  flattened.

## Still a sketch

- Shared question banks between teams.
- A reporting view that does not assume everyone can see a chart.

## Why write this down

Because a roadmap that lives in a chat window is not a roadmap. If we cannot
explain what we are doing in a paragraph, we do not understand it yet.
```

Two conventions worth keeping:

- The file name is the slug. No spaces, no capitals, dashes instead.
- The `date` is the publication date, in `YYYY-MM-DD`.

The `draft: true` flag is supported by the schema. A draft is validated like any other post, but
it is left out of `getPosts()` — so it is invisible without being deleted.

## 6. The index page

### `src/routes/blog/+page.ts`

```ts
import { getPosts } from '#lib/content/posts.js';

// The posts never change between requests, so the whole blog is rendered to
// static HTML at build time.
export const prerender = true;

export function load() {
	return { posts: getPosts() };
}
```

`prerender = true` does the same job as on the homepage: the page is rendered to HTML at build
time and served as a static file.

### `src/routes/blog/+page.svelte`

```svelte
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDate } from '#lib/utils/date.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const [latest, ...older] = $derived(data.posts);
</script>

<svelte:head>
	<title>Blog — ASK</title>
	<meta name="description" content="Notes on building ASK, the accessible survey kit." />
</svelte:head>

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
```

Three details:

- **Links go through `resolve()`**, as everywhere else — the ESLint rule
  `svelte/no-navigation-without-resolve` from chapter 02 enforces it. For a route with a
  parameter, `resolve()` takes the route id and the parameters:
  `resolve('/blog/[slug]', { slug: post.slug })`. The result is a URL (relative while the page is
  being rendered), and TypeScript checks that the parameter exists.
- **`data.posts` is read through `$derived`**, because `data` is a prop: it can change when the
  reader navigates. Reading a prop directly in the script body would capture its first value and
  never update.
- **The newest post is featured**, the rest are a list. The list is a real `<ul>`, and each post is
  an `<article>` with its own heading.
- **The list keeps its semantics.** The base styles from chapter 02 give every list an empty marker
  instead of `list-style: none`, so Safari keeps the list in the accessibility tree and VoiceOver
  announces how many posts there are.

## 7. The post page

### `src/routes/blog/[slug]/+page.ts`

```ts
import { error } from '@sveltejs/kit';
import { getPost, getPosts } from '#lib/content/posts.js';

export const prerender = true;

/**
 * The slugs to prerender.
 *
 * The crawler would find these by following the links on the blog index, but
 * listing them here means a broken link fails the build instead of quietly
 * producing a 404.
 */
export function entries() {
	return getPosts().map((post) => ({ slug: post.slug }));
}

export function load({ params }) {
	const post = getPost(params.slug);

	if (!post) {
		error(404, 'That post does not exist.');
	}

	return { post };
}
```

- `entries()` is a page option: it lists the slugs to prerender. The crawler would find them by
  following the links on the index page, but listing them here means a post that nobody links to
  still gets built, and it makes the set of pages explicit in the code.
- `error(404, ...)` is SvelteKit's way of saying "this page does not exist". It throws, so the
  code below it only runs when there really is a post.

### `src/routes/blog/[slug]/+page.svelte`

```svelte
<script lang="ts">
	import { resolve } from '$app/paths';
	import { getPostComponent } from '#lib/content/posts.js';
	import { formatDate } from '#lib/utils/date.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The compiled Markdown is a component, not data, so it cannot travel
	// through `load`. We look it up by slug instead.
	const Post = $derived(getPostComponent(data.post.slug));
</script>

<svelte:head>
	<title>{data.post.title} — ASK</title>
	<meta name="description" content={data.post.summary} />
</svelte:head>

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
```

The compiled Markdown is a component, so it is rendered as one:

```svelte
{#if Post}
	<Post />
{/if}
```

`Post` is a capitalised variable holding a component — that is how Svelte knows to render it
instead of printing it as text.

## 8. Styling the Markdown

Markdown arrives as plain HTML: headings, paragraphs, lists, all without classes. We give those
elements the spacing and colour they need with one class. Append this to `src/routes/layout.css`:

```css
/*
 * Long-form text.
 *
 * Markdown arrives as plain HTML — headings, paragraphs, lists — with no
 * classes on it. The `.prose` class gives those elements the spacing and
 * colour they need, without asking the Markdown to know about styling.
 */
@layer components {
	.prose {
		color: var(--color-foreground);
		font-size: 1.0625rem;
		line-height: 1.75;
	}

	.prose > * + * {
		margin-top: 1.25em;
	}

	.prose h2 {
		margin-top: 2em;
		font-size: 1.5rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.prose h3 {
		margin-top: 1.75em;
		font-size: 1.25rem;
		font-weight: 600;
		line-height: 1.4;
	}

	.prose ul {
		list-style-type: disc;
		padding-left: 1.5em;
	}

	.prose ol {
		list-style-type: decimal;
		padding-left: 1.5em;
	}

	.prose li + li {
		margin-top: 0.5em;
	}

	.prose a {
		color: var(--color-primary);
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}

	.prose code {
		background-color: var(--color-muted);
		border-radius: 0.25rem;
		padding: 0.15em 0.35em;
		font-size: 0.9em;
	}

	.prose pre {
		background-color: var(--color-muted);
		border-radius: 0.75rem;
		padding: 1rem;
		overflow-x: auto;
	}

	.prose pre code {
		background-color: transparent;
		padding: 0;
		font-size: 1em;
	}

	.prose blockquote {
		border-left: 4px solid var(--color-border);
		padding-left: 1rem;
		color: var(--color-muted-foreground);
	}

	.prose hr {
		border-color: var(--color-border);
	}
}
```

`@layer components` puts it in the same cascade layer as Tailwind's own component classes, so a
utility class on the element still wins.

## 9. One warning from mdsvex

The first time you build, you will see this for every Markdown file — three times per build pass,
so six times in a full `npm run build` (the server bundle and the client bundle are built
separately):

```text
`context="module"` is deprecated, use the `module` attribute instead
```

It comes from mdsvex, which still generates the old attribute in the wrapper it puts around every
Markdown file. There is nothing to fix in our code — the warning is about a file we do not own.
We silence that one warning code, and pass everything else through.

`onwarn` is an option of `vite-plugin-svelte`. SvelteKit's `sveltekit()` plugin forwards any
option it does not use itself, so it goes next to `compilerOptions` — not inside it.

In `vite.config.ts`, add an `onwarn` handler to the `sveltekit(...)` options:

<!-- prettier-ignore -->
```js
sveltekit({
	compilerOptions: {
		// ...
	},
	// mdsvex still generates `context="module"`, which Svelte 5 deprecates in
	// favour of `module`. The warning comes from the Markdown files, not from
	// code we wrote, and there is nothing we can fix in this project.
	onwarn(warning, handler) {
		if (warning.code === 'script_context_deprecated') return;
		handler(warning);
	},
	adapter: adapter(),
	// ...
});
```

## 10. Tests

The content layer deserves a test of its own, because "the posts are valid and sorted" is exactly
the sort of thing that silently breaks. Create `src/lib/content/posts.spec.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { getPost, getPosts } from './posts';

describe('getPost', () => {
	it('finds a post by its slug', () => {
		expect(getPost('why-we-are-building-ask')?.title).toBe('Why we are building ASK');
	});

	it('has no post for an unknown slug', () => {
		expect(getPost('no-such-post')).toBeUndefined();
	});
});

describe('getPosts', () => {
	it('publishes the posts newest first', () => {
		const dates = getPosts().map((post) => post.date.getTime());

		expect([...dates].sort((a, b) => b - a)).toEqual(dates);
	});

	it('gives every post a date and a summary', () => {
		for (const post of getPosts()) {
			expect(post.date instanceof Date).toBe(true);
			expect(post.summary.length).toBeGreaterThan(0);
		}
	});

	it('limits the list to the newest posts', () => {
		const posts = getPosts(2);

		expect(posts).toHaveLength(2);
		expect(posts).toEqual(getPosts().slice(0, 2));
	});

	it('returns every post when the limit is bigger than the blog', () => {
		expect(getPosts(100)).toEqual(getPosts());
	});

	it('refuses a limit that is not a whole number of posts', () => {
		expect(() => getPosts(0)).toThrow(/whole number of posts/);
		expect(() => getPosts(-1)).toThrow(/whole number of posts/);
		expect(() => getPosts(1.5)).toThrow(/whole number of posts/);
	});
});
```

Each function gets a `describe` of its own, named after the function — the same shape as the date
tests earlier in this chapter. Inside it, the `it` titles say what should happen rather than what is
being called: "publishes the posts newest first", "refuses a limit that is not a whole number of
posts". A failing test shows its name first, and that name should tell you what broke without
opening the file.

## 11. Update the status tables

In `README.md`, in the **Status** table, replace the row for chapter 04:

```text
| 04      | Blog                                                              | planned |
```

with:

```text
| 04      | [Blog](docs/04-blog.md)                                           | done    |
```

In `docs/README.md`, in the chapter table, replace the row for chapter 04:

```text
| 04  | Blog                                                         | Markdown posts, zod-validated frontmatter, blog list and post pages                |
```

with:

```text
| 04  | [Blog](04-blog.md)                                           | Markdown posts, zod-validated frontmatter, blog list and post pages                |
```

Then update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 04–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 05–15 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 12. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. Then look at what the build produced:

```sh
ls .svelte-kit/output/prerendered/pages/blog
```

Three files, one per post. The index page is `blog.html` — one folder up, at
`.svelte-kit/output/prerendered/pages/blog.html`.

To look at the result:

```sh
npm run dev
```

Open <http://localhost:5173/blog>, click through to a post, and check the date, the summary and
the styling of the body text.

## 13. Commit

```sh
git add -A
git commit -m "feat: add the blog with a zod-validated content layer"
```

That is the end of chapter 04. Next: [Chapter 05 — Blog polish](05-blog-polish.md).
