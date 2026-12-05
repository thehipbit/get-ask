# Chapter 12 — Smaller downloads

**What you will build:** two changes that stop the site downloading more than a reader asked for.

1. Each blog post becomes its own chunk, so opening one post does not download the other two.
2. The browser stops downloading a post the moment you point at a link — it waits until you press
   the mouse down.

**Time:** about 30 minutes.

> This chapter assumes chapter 11 is done.

---

## 1. The brief

Chapter 05 made the blog index small. It said this about the post page:

> It would be nice if each post were its own chunk, so that opening one post did not download the
> other two. […] We are not turning on an experimental compiler flag to save 60 kB on a page with
> three posts. When the blog is big enough for it to matter, we will.

Two things have changed since then. The blog has a page that lists every post, and the site has a
`data-sveltekit-preload-data` attribute that nobody in this tutorial wrote about. Both of them make
the site download more than it needs to.

Let us look at the first one.

## 2. Measuring it

Build the site and see where the post bodies ended up:

```sh
npm run build
grep -rl 'this blog doubles as a changelog' .svelte-kit/output/client/
```

```text
.svelte-kit/output/client/_app/immutable/nodes/5.CENlrC3u.js
```

One file. All three posts are in it, because the content layer imports every Markdown file at once:

```ts
const modules = import.meta.glob('/src/content/blog/*.md', { eager: true });
```

`eager: true` means "import these now, at build time". The bundler cannot split them afterwards,
because the code that uses them is a map of every post:

```ts
export function getPostComponent(slug: string): Component | undefined {
	const entry = Object.entries(modules).find(([path]) => path.endsWith(`/${slug}.md`));

	return entry?.[1].default;
}
```

So a reader who opens **one** post downloads **all three**. To see how much that is, we need a way
to ask what a route costs.

### A measurement script

Add `scripts/bundle-size.mjs`:

```js
/**
 * How much JavaScript does a route cost a reader?
 *
 * A route in a built SvelteKit site is a "node" file in
 * `.svelte-kit/output/client/_app/immutable/nodes/`. It imports other chunks,
 * and those import more. This script walks that graph and adds the sizes up.
 *
 * It reports two numbers, because they answer different questions:
 *
 *   eager     what the browser downloads to render the route
 *   on demand what it downloads later, when the reader goes somewhere else
 *
 * A dynamic `import()` — the thing `import.meta.glob` without `eager: true`
 * produces — is a chunk the browser only fetches when it is needed, so it is
 * counted separately.
 *
 * Usage:
 *
 *   node scripts/bundle-size.mjs            # every route
 *   node scripts/bundle-size.mjs /blog      # one route
 */

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const CLIENT = '.svelte-kit/output/client/_app/immutable';
const ENTRY = `${CLIENT}/entry`;

/** The `app.*.js` entry file, which is where the route table lives. */
function findEntry() {
	const file = readdirSync(ENTRY).find((name) => name.startsWith('app.') && name.endsWith('.js'));

	if (!file) {
		throw new Error(`No entry file in ${ENTRY}. Run \`npm run build\` first.`);
	}

	return `${ENTRY}/${file}`;
}

/** The static imports of a file: `import ... from "..."`. */
function staticImports(file) {
	const code = readFileSync(file, 'utf8');
	const found = [];

	for (const match of code.matchAll(/from\s*["']([^"']+)["']/g)) {
		found.push(match[1]);
	}

	return found;
}

/** The dynamic imports of a file: `import("...")`. */
function dynamicImports(file) {
	const code = readFileSync(file, 'utf8');
	const found = [];

	// Vite writes these with backticks, so both spellings have to match.
	for (const match of code.matchAll(/import\(\s*["'`]([^"'`]+)["'`]\s*\)/g)) {
		found.push(match[1]);
	}

	return found;
}

/**
 * Every file a reader downloads for `file`, and every file they might later.
 *
 * The eager set is closed over static imports. The on-demand set is closed
 * over dynamic imports, minus anything already in the eager set — a chunk the
 * reader has already downloaded does not count twice.
 */
function walk(file) {
	const eager = new Set();
	const onDemand = new Set();

	const visit = (target, into) => {
		if (eager.has(target) || into.has(target)) return;

		into.add(target);

		for (const specifier of staticImports(target)) {
			const dependency = resolve(dirname(target), specifier);

			if (existsSync(dependency)) visit(dependency, into);
		}
	};

	visit(file, eager);

	// Now the chunks the browser only fetches when it needs them.
	for (const loaded of [...eager]) {
		for (const specifier of dynamicImports(loaded)) {
			const dependency = resolve(dirname(loaded), specifier);

			if (!existsSync(dependency)) continue;

			visit(dependency, onDemand);

			// Anything the eager set already had is already on the reader's disk.
			for (const shared of [...onDemand]) {
				if (eager.has(shared)) onDemand.delete(shared);
			}
		}
	}

	return { eager, onDemand };
}

/** The routes, and the node file each one loads. */
function routes() {
	const code = readFileSync(findEntry(), 'utf8');

	const nodes = [...code.matchAll(/import\(`\.\.\/nodes\/([^`]+)`\)/g)].map((match) => match[1]);

	const dictionary = code.slice(code.indexOf('i={'), code.indexOf('},a='));
	const table = Object.fromEntries(
		[...dictionary.matchAll(/"([^"]+)":\[(-?\d+)/g)].map((match) => [match[1], Number(match[2])])
	);

	return Object.entries(table).map(([route, id]) => ({
		route,
		// A negative id is the ones' complement of the node index, and it means
		// the route has a server load. See `parse.js` in the SvelteKit client.
		file: `${CLIENT}/nodes/${nodes[id < 0 ? ~id : id]}`
	}));
}

function kib(bytes) {
	return `${(bytes / 1024).toFixed(1)} KiB`;
}

const wanted = process.argv[2];
const found = routes().filter(({ route }) => !wanted || route === wanted);

if (found.length === 0) {
	console.error(`No route called "${wanted}".`);
	process.exit(1);
}

console.log('route              node       eager      on demand');
console.log('------------------ ---------- ---------- ----------');

for (const { route, file } of found) {
	const { eager, onDemand } = walk(file);

	const eagerBytes = [...eager].reduce((total, f) => total + statSync(f).size, 0);
	const onDemandBytes = [...onDemand].reduce((total, f) => total + statSync(f).size, 0);
	const nodeBytes = statSync(file).size;

	console.log(
		route.padEnd(18) +
			kib(nodeBytes).padStart(10) +
			kib(eagerBytes).padStart(11) +
			kib(onDemandBytes).padStart(11)
	);
}
```

Run it:

```sh
node scripts/bundle-size.mjs
```

```text
route              node       eager      on demand
------------------ ---------- ---------- ----------
/                    6.8 KiB  129.1 KiB    0.0 KiB
/about               1.9 KiB   50.2 KiB    0.0 KiB
/blog                2.5 KiB   55.6 KiB    0.0 KiB
/blog/[slug]        88.7 KiB  142.8 KiB    0.0 KiB
/confirm             4.8 KiB  173.3 KiB    0.0 KiB
/privacy             2.4 KiB   50.7 KiB    0.0 KiB
/terms               2.5 KiB   50.8 KiB    0.0 KiB
/up-to-date          6.7 KiB  129.0 KiB    0.0 KiB
```

The post route's own file is **88.7 KiB**. Chapter 05 brought the index down to 2.5 KiB; the post
route is still carrying every post in the site.

> The kilobytes come from one clean `npm run build`. They drift a little with the dependency
> versions, so read them as approximate. The shape is the point: the post route is enormous, and
> everything it carries arrives whether the reader wants it or not.

## 3. One chunk per post

The fix is to stop importing the posts eagerly, and let the bundler make one chunk per file.

### The metadata moves to the server

First, the frontmatter of a post is data, and data belongs on the server. Move the content layer
into `src/lib/server/`, so that SvelteKit's server-only rule applies to it:

```sh
git mv src/lib/content/posts.ts src/lib/server/posts.ts
git mv src/lib/content/posts.spec.ts src/lib/server/posts.spec.ts
```

Then update the four files that import it:

```sh
grep -rl "content/posts.js" src/ | xargs sed -i '' "s|content/posts.js|server/posts.js|"
```

That is `src/routes/blog/+page.server.ts`, `src/routes/rss.xml/+server.ts`,
`src/routes/sitemap.xml/+server.ts` and `src/routes/up-to-date/+page.server.ts`. They are all server
files already, so nothing changes for them.

While you are in `src/lib/server/posts.ts`, the glob asks for the metadata alone, and the compiled
Markdown goes away entirely. Replace the whole file with this:

```ts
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

/** The frontmatter of a blog post, as zod understands it. */
export type PostFrontmatter = z.infer<typeof postSchema>;

/** A post's frontmatter plus the slug it is published under. */
export type Post = PostFrontmatter & { slug: string };

/**
 * The frontmatter of every post in `src/content/blog`.
 *
 * `import.meta.glob` is a Vite feature: the file names are known at build
 * time, so Vite replaces this call with an import of every matching file. The
 * result is that adding a post is enough — no index to update.
 *
 * `import: 'metadata'` asks for the `metadata` export only. A compiled post
 * module exports two things: the frontmatter, and the component that renders
 * the post. This module is only ever imported by the server, so nothing here
 * needs the component — and asking for the metadata alone keeps the compiled
 * Markdown out of the JavaScript the browser downloads.
 */
const frontmatter = import.meta.glob('/src/content/blog/*.md', {
	eager: true,
	import: 'metadata'
}) as Record<string, unknown>;

function readPost(path: string, metadata: unknown): Post {
	// "/src/content/blog/hello.md" -> "hello"
	const slug = path.split('/').pop()?.replace(/\.md$/, '') ?? '';

	const result = postSchema.safeParse(metadata);

	if (!result.success) {
		throw new Error(`Invalid frontmatter in ${path}:\n${z.prettifyError(result.error)}`);
	}

	return { slug, ...result.data };
}

const allPosts = Object.entries(frontmatter)
	.map(([path, metadata]) => readPost(path, metadata))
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
```

Three things changed in there, and one thing went away.

`import: 'metadata'` asks for one named export instead of the whole module. A compiled post exports
two things: the frontmatter, and the component that renders the post. The server only needs the
first.

The `readPost` function changes to match, because the glob now gives it the frontmatter directly
rather than a module.

And `getPostComponent()` is no longer here, along with the `Component` import and the `PostModule`
type it needed. The component lookup moves to its own file in the next section, where it can be
lazy.

### The components become lazy

Now the other half. The compiled Markdown has to reach the browser — the page is rendered in the
browser, not only on the server — but it should reach it **one post at a time**.

Create `src/lib/content/post-components.ts`:

```ts
import type { Component } from 'svelte';

/**
 * The compiled Markdown component of every post in `src/content/blog`.
 *
 * The glob is lazy, so each post is a separate chunk in the built site. A
 * reader who opens one post downloads one post's worth of JavaScript, not the
 * whole blog.
 *
 * The metadata lives in `#lib/server/posts.js` instead, because the frontmatter
 * of every post is small but the compiled Markdown is not, and the browser has
 * no reason to have either of them until it asks for a post.
 */
const loaders = import.meta.glob('/src/content/blog/*.md') as Record<
	string,
	() => Promise<{ default: Component }>
>;

/**
 * The compiled Markdown component for a post.
 *
 * The component is not data — it cannot be sent to the browser as JSON — so
 * the page component looks it up by slug instead of receiving it from `load`.
 * The lookup is asynchronous, because the component is a separate chunk that
 * the browser has to fetch.
 */
export async function getPostComponent(slug: string): Promise<Component | undefined> {
	const entry = Object.entries(loaders).find(([path]) => path.endsWith(`/${slug}.md`));

	if (!entry) return undefined;

	const module = await entry[1]();

	return module.default;
}
```

The difference from the old code is one word: `eager: true` is gone. Without it, `import.meta.glob`
returns a map of **loader functions** instead of a map of modules:

```ts
{
	'/src/content/blog/building-in-the-open.md': () => import('/src/content/blog/building-in-the-open.md'),
	// ...
}
```

Vite sees a dynamic `import()` and gives that file a chunk of its own. One post, one chunk.

The lookup is now `async`, because fetching a chunk is asynchronous.

### The post page gets a server load

The metadata was coming from a universal `+page.ts`, which runs in the browser as well as on the
server. Now it comes from the server, so the load file changes:

```sh
git mv src/routes/blog/[slug]/+page.ts src/routes/blog/[slug]/+page.server.ts
```

The body of the file barely changes — the import moves to the server module:

```ts
import { error } from '@sveltejs/kit';
import { getPost, getPosts } from '#lib/server/posts.js';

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

/**
 * The post's metadata.
 *
 * The body is not here. The body is a compiled Markdown component, and a
 * component is code rather than data — it cannot travel through `load`, and it
 * cannot be serialised into the page the way the frontmatter can. The page
 * component imports the one post it needs instead; see
 * `#lib/content/post-components.js`.
 */
export function load({ params }) {
	const post = getPost(params.slug);

	if (!post) {
		error(404, 'That post does not exist.');
	}

	return { post };
}
```

### The page component waits for the component

`src/routes/blog/[slug]/+page.svelte` changes in two places. The import:

<!-- prettier-ignore -->
```svelte
import { getPostComponent } from '#lib/content/post-components.js';
```

And the lookup:

```svelte
<!-- The compiled Markdown is a component, not data, so it cannot travel -->
<!-- through `load`. We look it up by slug instead — and because each post is -->
<!-- its own chunk, looking one up fetches one post. -->
const Post = $derived(await getPostComponent(data.post.slug));
```

There is an `await` in there, and Svelte does not allow that by default:

```text
Cannot use `await` in deriveds and template expressions, or at the top level of a component,
unless the `experimental.async` compiler option is `true`
```

Turn it on in `vite.config.ts`:

<!-- prettier-ignore -->
```ts
sveltekit({
	compilerOptions: {
		// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
		runes: ({ filename }) =>
			filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
		// `await` at the top level of a component, and inside `$derived`.
		// The blog post page uses it to load the compiled Markdown of the
		// post it is showing, which is a chunk of its own.
		experimental: {
			async: true
		}
	},
	// ...
})
```

This is the flag chapter 05 said it was not worth turning on. It is still experimental, and it is
still a trade. What changed is the size of the thing on the other side of the trade: three posts on
one page is not much of a blog.

> **What `await` in `$derived` does to the server.** Svelte renders the post on the server as well
> as in the browser. When the server renders it, it waits for the `await` to finish, so the HTML
> that comes back has the whole post in it — which is what you want for a page that search engines
> and screen readers have to make sense of.

### Measuring it

Build and look again:

```sh
npm run build
node scripts/bundle-size.mjs
```

```text
route              node       eager      on demand
------------------ ---------- ---------- ----------
/                    6.8 KiB  130.9 KiB    0.0 KiB
/about               1.9 KiB   52.7 KiB    0.0 KiB
/blog                2.5 KiB   57.5 KiB    0.0 KiB
/blog/[slug]         2.3 KiB   58.8 KiB    6.9 KiB
/confirm             4.8 KiB  173.4 KiB    0.0 KiB
/privacy             2.4 KiB   53.1 KiB    0.0 KiB
/terms               2.5 KiB   53.3 KiB    0.0 KiB
/up-to-date          6.7 KiB  130.8 KiB    0.0 KiB
```

The post route's own file went from **88.7 KiB to 2.3 KiB**. The posts are still there — they are
the 6.9 KiB in the "on demand" column, and they only arrive when a reader opens a post.

Check that there is one chunk per post now:

```sh
grep -rl 'this blog doubles as a changelog' .svelte-kit/output/client/
grep -rl 'does a lot of work in product teams' .svelte-kit/output/client/
```

```text
.svelte-kit/output/client/_app/immutable/chunks/StFbJj8X.js
.svelte-kit/output/client/_app/immutable/chunks/BxYfS--F.js
```

Two different files. Before this chapter, both of those were in the same one.

> The file names end in a hash that Vite computes from the contents, so yours will not have the
> same name. What matters is that there are two of them, and that there was one before.

And the whole site got smaller, because the frontmatter of every post — and zod, which checks it —
no longer ships to the browser:

```sh
find .svelte-kit/output/client -name '*.js' | xargs wc -c | tail -1
```

```text
223301 total
```

That was 304613 before.

### What a reader actually downloads

The numbers above are about files. The number that matters is bytes on a reader's connection. Open
the built site, and watch the network tab while you open one post:

```sh
npm run preview
```

Open <http://localhost:4173/blog>, click one post, and look at what the browser fetched. Three
files:

```text
1432  /_app/immutable/nodes/5.Nk2apkNu.js          the page
 533  /blog/why-we-are-building-ask/__data.json     the frontmatter
1296  /_app/immutable/chunks/ScQfzTkD.js            the post
```

About three kilobytes, and one of them is the post you asked for.

## 4. Downloading on hover

The second thing nobody in this tutorial wrote about is in `src/app.html`:

<!-- prettier-ignore -->
```html
<body data-sveltekit-preload-data="hover">
```

It was in the scaffold. It has been there since chapter 00, and it has been quietly deciding how
much of the site every reader downloads.

Here is what it does. Move the mouse over a link to a blog post, and after twenty milliseconds the
browser starts fetching that post — even if you never click. Point the mouse at the blog index, and
you have downloaded:

```sh
node scripts/bundle-size.mjs /blog
```

Before this chapter, that was enough to pull in every post on the site.

### Hover is the wrong signal

A hover is a possibility: the pointer is near the link. A mouse-down is an intent: the reader has
decided. On a touch screen there is no hover at all, so SvelteKit already has a second trigger, and
it fires on `touchstart`.

Both are handled by the same code, and the attribute chooses between them:

```js
// node_modules/@sveltejs/kit/src/runtime/client/utils.js
'preload-data': ['', 'false', 'tap', 'hover'],
```

The values are priorities, and the lowest one wins:

```js
const PRELOAD_PRIORITIES = {
	tap: 1,
	hover: 2,
	viewport: 3,
	eager: 4,
	false: -1
};
```

The mouse-over handler asks for `hover`, and the mouse-down handler asks for `tap`:

```js
container.addEventListener('mouseover', (event) => {
	// ...
	void preload(a, PRELOAD_PRIORITIES.hover);
});

container.addEventListener('mousedown', tap);
container.addEventListener('touchstart', tap, { passive: true });
```

And the guard is a comparison:

```js
if (priority <= options.preload_data) {
	// fetch it
}
```

So with `preload_data` set to `tap` (1):

- the mouse-over handler asks for priority 2, and `2 <= 1` is false — nothing happens
- the mouse-down handler asks for priority 1, and `1 <= 1` is true — the fetch starts

One word in `src/app.html`:

<!-- prettier-ignore -->
```html
<body data-sveltekit-preload-data="tap">
```

### What the reader gets

The reader who clicks still gets the fast navigation, because the fetch starts on mouse-down and
is usually finished before the mouse comes up. The reader who does not click now downloads nothing
at all.

|         | reader clicks                   | reader does not click |
| ------- | ------------------------------- | --------------------- |
| `hover` | 27.8 kB, then 0 kB at the click | 27.8 kB, wasted       |
| `tap`   | 27.8 kB, then 0 kB at the click | 0 kB                  |

> The 27.8 kB is the size of the old post chunk, compressed. It is what moving the mouse across the
> blog index used to cost, before the previous section.

There is one trade to name. A keyboard reader — someone tabbing to a link and pressing enter — never
presses the mouse, so nothing is preloaded. Their navigation is a normal one, just not a
pre-warmed one.

## 5. Update the status tables

Mark chapter 12 as done.

In `README.md`, in the **Status** table, replace the row for chapter 12 — the Accessibility row the
plan had sitting there — with the row for the chapter you just built:

```text
| 12      | Accessibility                                                     | planned |
```

with:

```text
| 12      | [Smaller downloads](docs/12-smaller-downloads.md)                   | done    |
```

And move the four chapters that were planned after it down by one, so they read 13, 14, 15 and 16.
That is the renumbering: the chapter you just built took the slot the plan had for chapter 12, the
chapter that was planned for chapter 12 — Accessibility — moved down a row to 13, and the chapters
planned after that — Testing, CI and Deploy — moved down a row to 14, 15 and 16.

In `docs/README.md`, in the chapter table, replace the row for chapter 12:

```text
| 12  | Accessibility                                                | WCAG 2.2 AA hardening and automated checks                                         |
```

with:

```text
| 12  | [Smaller downloads](12-smaller-downloads.md)              | One chunk per post, and no downloading on hover                                      |
```

And move the four rows after it down by one as well. Then replace:

```text
Chapters 12–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 13–16 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 6. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. Then look at the result:

```sh
npm run dev
```

Open <http://localhost:5173/blog>, open a post, and check that it still reads. Then build and open
the built site, and use the network tab:

```sh
npm run preview
```

Move the mouse across the blog index without clicking anything. Nothing should be downloaded. Then
click a post, and check that only that post's chunk arrives.

## 7. Commit

```sh
git add -A
git commit -m "feat: give each post its own chunk and preload on intent, not hover"
```

That is the end of chapter 12. Next: [Chapter 13 — Accessibility](13-accessibility.md).
