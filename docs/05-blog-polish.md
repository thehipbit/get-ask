# Chapter 05 — Blog polish

**What you will build:** three improvements to the blog from chapter 04.

1. Headings you can link to.
2. Code blocks that are readable, in colours that pass WCAG AA.
3. A blog index that does not download the posts themselves.

**Time:** about 30 minutes.

> This chapter assumes chapter 04 is done, including its `npm install`.

---

## 1. The brief

Chapter 04 got the blog working. Three things about it are still rough:

- **You cannot link to a section of a post.** A heading is just a heading; there is no `id` to point
  a link at.
- **Code blocks are unstyled.** mdsvex highlights them, but nothing tells the browser what colour
  a keyword is — so they come out as one flat block of text.
- **The blog index downloads every post.** A reader who opens `/blog` to see three titles also
  downloads the compiled Markdown of all three posts. That is 85 KiB of JavaScript they will never
  run.

None of these are hard. The third one is a two-word change, but the reasoning is worth a page, so
it comes last.

## 2. Headings you can link to

Markdown has no syntax for a heading id — that is an HTML concept. So something has to add it.

mdsvex runs your Markdown through [unified](https://unifiedjs.com/): remark parses it into a
Markdown tree, rehype turns that into an HTML tree, and plugins can change the tree on the way.
There is a plugin for exactly this job, called
[`rehype-slug`](https://github.com/rehypejs/rehype-slug), and it is part of the same ecosystem as
remark and rehype.

```sh
npm install rehype-slug
```

Then hand it to mdsvex. First, import it at the top of `vite.config.ts`, next to the mdsvex
import:

```js
import { mdsvex } from 'mdsvex';
import rehypeSlug from 'rehype-slug';
```

Then change the `preprocess` list:

```js
preprocess: [
	mdsvex({
		extensions: ['.svx', '.md'],
		// Give every heading an `id`, so a reader can link to a section.
		rehypePlugins: [rehypeSlug]
	})
],
```

That is the whole change. Build and look at the result:

```sh
npm run build
grep -o '<h2 id="[^"]*"' .svelte-kit/output/prerendered/pages/blog/why-we-are-building-ask.html
```

```text
<h2 id="one-version-and-it-is-the-accessible-one"
<h2 id="what-that-buys-you"
<h2 id="where-we-are"
```

Every heading now has an id, so `#where-we-are` is a link to that section.

Two things worth knowing about `rehype-slug`:

- The ids are GitHub-style: lower case, dashes instead of spaces, punctuation dropped. They are
  derived from the heading text, so if you change the heading, the link breaks — the same way it
  would on GitHub.
- If two headings have the same text, the second one gets `-1` added, so ids stay unique.

## 3. Code blocks that are readable

Here is the good news: **mdsvex already highlights code blocks.** It bundles
[Prism](https://prismjs.com/) and highlights any fenced block that names a language:

````md
```html
<label for="email">Email address</label>
```
````

The output is the same HTML with Prism's token classes wrapped around the coloured parts:

<!-- prettier-ignore -->
```html
<span class="token tag"><span class="token tag"><span class="token punctuation">&lt;</span>label</span> <span class="token attr-name">for</span>
```

What is missing is colour. Prism ships themes, but we are not going to load one: the site has its
own palette, and a theme would bring its own. So we colour the tokens ourselves.

### The colours

Add these at the **end** of the `:root` block in `src/routes/layout.css`, after the `--ring` token.
They go **inside** the block, so indent them with a tab, like the tokens already there:

<!-- prettier-ignore -->
```css
	/*
	 * Code.
	 *
	 * One colour per kind of token. Every one of these clears 4.5:1 against
	 * the code background (`--muted`), so a code block passes WCAG 2.2 AA for
	 * normal text.
	 */
	--code-comment: oklch(0.45 0.03 275);
	--code-keyword: oklch(0.5 0.16 25);
	--code-string: oklch(0.45 0.1 150);
	--code-attribute: oklch(0.45 0.13 250);
	--code-function: oklch(0.45 0.11 300);
	--code-number: oklch(0.45 0.12 60);
	--code-punctuation: oklch(0.45 0.02 275);
```

Contrast is not a detail here. A code block that fails 4.5:1 is unreadable for a good share of
readers, and this site is about readability — so the numbers are checked, not guessed. Every
colour above sits between 5.8:1 and 6.9:1 against the code background.

### The rules

Then add these rules to the `@layer components` block in the same file, after the `.prose` rules.
Again, they go **inside** the block, so indent every line with a tab:

<!-- prettier-ignore -->
```css
	/*
	 * Syntax highlighting.
	 *
	 * mdsvex highlights fenced code blocks with Prism and wraps the coloured
	 * parts in `.token` elements. Prism ships themes of its own, but we colour
	 * the tokens here instead, so they come from the same palette as the rest
	 * of the site — and so we can check their contrast.
	 */
	.prose .token.comment,
	.prose .token.prolog,
	.prose .token.doctype,
	.prose .token.cdata {
		color: var(--code-comment);
		font-style: italic;
	}

	.prose .token.punctuation {
		color: var(--code-punctuation);
	}

	.prose .token.tag,
	.prose .token.keyword,
	.prose .token.selector,
	.prose .token.important,
	.prose .token.atrule {
		color: var(--code-keyword);
	}

	.prose .token.attr-name,
	.prose .token.property {
		color: var(--code-attribute);
	}

	.prose .token.attr-value,
	.prose .token.string,
	.prose .token.char,
	.prose .token.builtin {
		color: var(--code-string);
	}

	.prose .token.function,
	.prose .token.class-name {
		color: var(--code-function);
	}

	.prose .token.boolean,
	.prose .token.number,
	.prose .token.constant,
	.prose .token.symbol {
		color: var(--code-number);
	}
```

### Something to look at

None of the three posts has a code block yet, so there is nothing to see. Add one to
`src/content/blog/accessibility-is-a-feature-not-a-setting.md`, at the end of the file:

````md
## A question, done properly

```html
<label for="email">Email address</label>
<input id="email" type="email" autocomplete="email" required />
```

The label is a real `<label>` pointing at a real input. A screen reader announces
the question when the field takes focus, and the browser's own validation
message appears in the right place.
````

The fenced block is `html`, so Prism highlights it as HTML.

## 4. An index page that stays small

### What is going wrong

In chapter 04 we wrote this:

```ts
const modules = import.meta.glob('/src/content/blog/*.md', { eager: true });
```

`eager: true` means every Markdown file is imported straight away, at build time. That is what
makes `getPosts()` work, and it is also the problem: the import brings the **compiled component**
of every post with it, and the browser gets all of it.

Worse, the blog index and the post page both use the content layer, so the bundler puts the posts
in a _shared chunk_ — a file both routes download. The result:

```text
/blog              node 2.6 KiB   with its chunks 138 KiB   ← 85 KiB of it is post bodies
/blog/[slug]       node 1.8 KiB   with its chunks 138 KiB
```

A reader who opens the blog index downloads the body of every post.

> The kilobytes come from one clean `npm run build`: the route file plus every chunk it imports.
> They drift a little with the dependency versions, so read them as approximate. The shape is the
> point — both routes carry the post bodies.

### The fix

The index page needs the post **metadata** — title, summary, date. It does not need the post
**content**. And metadata is data: it can be produced on the server and sent to the browser as
JSON.

So the index page gets a _server_ load. In SvelteKit, that is a `+page.server.ts` instead of a
`+page.ts`:

```sh
git mv src/routes/blog/+page.ts src/routes/blog/+page.server.ts
```

And the file gets a note explaining why it is a server file:

```ts
import { getPosts } from '#lib/content/posts.js';

// The posts never change between requests, so the whole blog is rendered to
// static HTML at build time.
export const prerender = true;

/**
 * The post list, loaded on the server.
 *
 * This is a `+page.server.ts`, not a `+page.ts`, and that is the whole point:
 * a server load never reaches the browser, so the browser never downloads the
 * compiled Markdown of every post just to show a list of titles.
 *
 * The post page is different — it needs the compiled Markdown itself, so it
 * keeps a universal `+page.ts`.
 */
export function load() {
	return { posts: getPosts() };
}
```

A universal `+page.ts` runs on the server _and_ in the browser. A `+page.server.ts` runs only on
the server — so the module it imports never reaches the browser at all.

Nothing else changes. The page component still reads `data.posts` in exactly the same way, because
the shape of the data is the same. The difference is who produces it.

### The post page is different

The post page keeps its universal `+page.ts`, because it needs the compiled Markdown itself — the
reader has to be able to see the post, and SvelteKit hydrates the page in the browser. The compiled
Markdown has to be in the browser bundle.

So the two routes have different shapes, and the reason is worth remembering:

| Route          | Load file         | Why                                                          |
| -------------- | ----------------- | ------------------------------------------------------------ |
| `/blog`        | `+page.server.ts` | It only needs metadata, which the server can do.             |
| `/blog/[slug]` | `+page.ts`        | It needs the compiled Markdown, so the browser needs it too. |

> **A note on that table.** It is right about today, and it will not be right for ever. The browser
> needs the compiled Markdown of the post it is showing — not of every post on the site. Chapter 12
> gives each post its own chunk, and the post page's load becomes a server load too.

### Measuring it

Build and compare:

```sh
npm run build
```

The posts now live in the post page's own route file, not in a shared chunk. You can see it:

```sh
grep -rl 'One version, and it is the accessible one' .svelte-kit/output/client/
```

Before this chapter, that matched a file under `chunks/` — the shared chunk that the blog index
also loaded. Now it matches only the route file for `/blog/[slug]`.

The numbers:

```text
/blog              node 2.5 KiB   with its chunks  53 KiB   ← was 138 KiB
/blog/[slug]       node 88.6 KiB  with its chunks 140 KiB
```

The index page is 85 KiB lighter. The post page is unchanged in size — it always had the posts in
it — but now it only loads them when a reader actually opens a post.

## 5. What we did not do

It would be nice if each post were its own chunk, so that opening one post did not download the
other two. That needs a dynamic `import()` inside the page component, and Svelte only allows
`await` at the top level of a component when the experimental `async` compiler option is on:

```text
Cannot use `await` in deriveds and template expressions, or at the top level of a component,
unless the `experimental.async` compiler option is `true`
```

We are not turning on an experimental compiler flag to save 60 kB on a page with three posts. When
the blog is big enough for it to matter, we will.

> **Chapter 12 does this.** It gives each post its own chunk, so opening one post does not download
> the other two, and it moves the post page's metadata to the server to match the index.

## 6. Update the status tables

Mark chapter 05 as done. In `README.md`, in the **Status** table, replace the row for chapter 05:

```text
| 05      | Blog polish                                                       | planned |
```

with:

```text
| 05      | [Blog polish](docs/05-blog-polish.md)                             | done    |
```

In `docs/README.md`, in the chapter table, replace the row for chapter 05:

```text
| 05  | Blog polish                                                  | Heading anchors, syntax highlighting, a blog index that stays small                |
```

with:

```text
| 05  | [Blog polish](05-blog-polish.md)                             | Heading anchors, syntax highlighting, a blog index that stays small                |
```

And update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 05–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 06–15 are not written yet. Each one will land here as a commit.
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

All four must pass. Then look at the result:

```sh
npm run dev
```

Open <http://localhost:5173/blog/why-we-are-building-ask>, check that a heading has an id (the
browser's status bar shows the link target when you hover over the heading, and
<kbd>Ctrl</kbd>+<kbd>F</kbd> finds it), and check that the code block in the accessibility post is
coloured.

## 8. Commit

```sh
git add -A
git commit -m "feat: polish the blog with anchors, highlighting and a lighter index"
```

That is the end of chapter 05. Next: [Chapter 06 — SEO and extras](06-seo-and-extras.md).
