# Chapter 06 — SEO and extras

**What you will build:** the parts of a site that are not the product, but that make it findable,
followable and complete.

1. **Head tags on every page** — a title, a description, a canonical URL, and the Open Graph tags
   that decide how a link looks when somebody shares it.
2. **A sitemap, a feed and a `robots.txt`** — the three files a crawler and a feed reader look for.
3. **`/about` and `/privacy`** — the two pages a product site is expected to have.
4. **A 404 page** that says something useful instead of a stack trace.

**Time:** about 45 minutes.

> This chapter assumes chapter 05 is done, including its `npm install`.

---

## 1. The brief

So far the site has a title on the blog pages and almost nothing else. Two kinds of visitor get
short-changed:

- **Search engines.** No description, no canonical URL, no list of pages. There is nothing to
  index and nothing to describe.
- **People.** No page that says what the product is, no privacy note, and a bare `404` when a link
  is out of date.

This chapter fixes both. The work splits into four pieces:

| Piece                      | Where it lives                                                         |
| -------------------------- | ---------------------------------------------------------------------- |
| The facts about the site   | `src/lib/config.ts`                                                    |
| The head tags              | `src/lib/components/Seo.svelte`                                        |
| The machine-readable files | `src/routes/sitemap.xml/`, `src/routes/rss.xml/`, `static/robots.txt`  |
| The missing pages          | `src/routes/about/`, `src/routes/privacy/`, `src/routes/+error.svelte` |

## 2. The site facts

Three parts of the site need to know the same three things: the name of the site, what it is about,
and the address it lives at. Write them down once, in `src/lib/config.ts`:

```ts
/**
 * Facts about the site that more than one file needs.
 *
 * The name, the description and the address are used by the head tags, the
 * sitemap and the feed. Keeping them here means the three cannot drift apart.
 *
 * The copy is placeholder. Replace it with the real words when they are
 * written — nothing else has to change.
 */
export const site = {
	/** The short name, used in the wordmark and at the end of a page title. */
	name: 'ASK',

	/** The full name, used as the title of the home page. */
	title: 'ASK — the Accessible Survey Kit',

	/** The one-sentence description, used when a page does not provide its own. */
	description:
		'ASK is a survey kit that is accessible by default. WCAG 2.2 AA, keyboard first, and readable out loud.',

	/**
	 * The address the site lives at.
	 *
	 * Every canonical URL, the sitemap and the feed are built from this, so it
	 * has to be the real address — with the scheme, and without a trailing
	 * slash on a path.
	 */
	url: 'https://get-ask.pages.dev',

	/** The language of the site, in the format Open Graph expects. */
	locale: 'en_GB'
} as const;

/** The same language, in the format a feed expects: `en-gb`. */
export const siteLanguage = site.locale.replace('_', '-').toLowerCase();
```

Two things to notice:

- The copy is **placeholder**. Replace it with the real words when they are written — nothing else
  has to change.
- `url` is the address the site will live at. Every canonical URL, the sitemap and the feed are
  built from it, so it has to be the real address. Right now it is a placeholder for the Cloudflare
  Workers address we deploy to in chapter 17.
- `locale` is the language of the site, in the format Open Graph expects (`en_GB`). The `<html>`
  element in `src/app.html` says `lang="en"`; change it to `lang="en-GB"` if you want the two to
  match.

## 3. Escaping XML

The sitemap and the feed are XML documents. XML has five characters that mean something special,
and one of them — `&` — turns up in ordinary sentences ("Tom & Jerry"). An unescaped `&` makes the
whole document invalid, and feed readers reject invalid feeds.

Create `src/lib/utils/xml.ts`:

```ts
/**
 * Escape the five characters that XML cares about.
 *
 * The sitemap and the feed are XML documents, and XML has no idea what an
 * ampersand is: a title with `&` in it (or a `<` in a code sample) makes the
 * whole document invalid, and every feed reader rejects it.
 *
 * `&` has to be replaced first — otherwise the ampersands we add for the
 * other characters would be escaped a second time.
 */
const entities: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&apos;'
};

export function escapeXml(value: string): string {
	return value.replace(/[&<>"']/g, (character) => entities[character]);
}
```

And a test for it, `src/lib/utils/xml.spec.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { escapeXml } from './xml';

describe('escapeXml', () => {
	it('leaves ordinary text alone', () => {
		expect(escapeXml('Building in the open')).toBe('Building in the open');
	});

	it('escapes the characters XML cares about', () => {
		expect(escapeXml('Tom & Jerry')).toBe('Tom &amp; Jerry');
		expect(escapeXml('<label>')).toBe('&lt;label&gt;');
		expect(escapeXml('say "hello"')).toBe('say &quot;hello&quot;');
	});

	it('escapes the ampersand only once', () => {
		expect(escapeXml('&lt;')).toBe('&amp;lt;');
	});
});
```

Run the tests:

```sh
npm test
```

Three new tests pass, and the ten older ones still do.

## 4. Dates for the feed

A feed needs each post's date in RFC 822 format: `Thu, 15 Jan 2026 00:00:00 GMT`. The English
abbreviations are part of the format itself, so they are written out by hand rather than taken from
the locale — a feed reader in any language expects them.

Add a blank line, and then this to the end of `src/lib/utils/date.ts`:

```ts
/**
 * Write a date the way an RSS feed expects it.
 *
 * RSS uses RFC 822: `Mon, 15 Jan 2026 00:00:00 GMT`. The day and month names
 * are fixed words in that format, so they are written out here rather than
 * taken from the locale — a feed reader in any language expects the English
 * abbreviations.
 *
 * The date is written in UTC. A post's date is midnight UTC (that is what
 * `2026-01-15` means when it is parsed), so UTC is also what a reader sees.
 */
const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toRfc822(date: Date): string {
	const day = days[date.getUTCDay()];
	const month = months[date.getUTCMonth()];
	const year = date.getUTCFullYear();
	const dayOfMonth = String(date.getUTCDate()).padStart(2, '0');
	const hours = String(date.getUTCHours()).padStart(2, '0');
	const minutes = String(date.getUTCMinutes()).padStart(2, '0');
	const seconds = String(date.getUTCSeconds()).padStart(2, '0');

	return `${day}, ${dayOfMonth} ${month} ${year} ${hours}:${minutes}:${seconds} GMT`;
}
```

And extend `src/lib/utils/date.spec.ts`. Replace the two import lines at the top with:

```ts
import { describe, expect, it } from 'vitest';
import { formatDate, toRfc822 } from './date';
```

Then add this test block at the end of the file:

```ts
describe('toRfc822', () => {
	it('writes the date the way a feed expects it', () => {
		expect(toRfc822(new Date('2026-01-15T00:00:00Z'))).toBe('Thu, 15 Jan 2026 00:00:00 GMT');
	});

	it('always writes the date in UTC', () => {
		expect(toRfc822(new Date('2026-06-30T23:30:00Z'))).toBe('Tue, 30 Jun 2026 23:30:00 GMT');
	});
});
```

## 5. The head tags

Create `src/lib/components/Seo.svelte`:

```svelte
<script lang="ts">
	import { site } from '#lib/config.js';

	interface Props {
		/** The title of the page. The site name is added for you. */
		title?: string;
		/** The description of the page. */
		description?: string;
		/** The path of the page, used to build the canonical URL. */
		path?: string;
		/** Open Graph has two kinds of page. Most pages are `website`. */
		type?: 'website' | 'article';
		/**
		 * The canonical URL of the page.
		 *
		 * Leave it out and it is built from `path`. Set it to `false` for a
		 * page that should not claim one — a 404 has no address of its own.
		 */
		canonical?: string | false;
	}

	let {
		title,
		description = site.description,
		path = '/',
		type = 'website',
		canonical
	}: Props = $props();

	const pageTitle = $derived(title ? `${title} — ${site.name}` : site.title);
	const canonicalUrl = $derived(
		canonical === false ? undefined : (canonical ?? new URL(path, site.url).href)
	);
</script>

<!--
	The head tags that every page needs.

	Search engines read the title, the description and the canonical URL. Social
	networks read the Open Graph tags, and show them when somebody shares a
	link.

	There is no image here yet. A social image has to be a real 1200 by 630
	picture, and we add one when there is artwork to put on it.
-->
<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={description} />

	{#if canonicalUrl}
		<link rel="canonical" href={canonicalUrl} />
	{/if}

	<meta property="og:type" content={type} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={description} />
	{#if canonicalUrl}
		<meta property="og:url" content={canonicalUrl} />
	{/if}
	<meta property="og:site_name" content={site.name} />
	<meta property="og:locale" content={site.locale} />

	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={description} />
</svelte:head>
```

Now use it on the pages.

### The home page

In `src/routes/+page.svelte`, replace the `<script>` block with this one. It is the block you
already have, with one import added:

```svelte
<script lang="ts">
	import FeatureCard from '#lib/components/FeatureCard.svelte';
	import Hero from '#lib/components/Hero.svelte';
	import Seo from '#lib/components/Seo.svelte';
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
```

And add the component straight after the `</script>` tag:

```svelte
<!-- The home page uses the defaults: the site title, the site description and `/`. -->
<Seo />
```

The home page gets the defaults, because the defaults _are_ the home page: the site title, the site
description, and `/` as the canonical URL.

### The blog index

In `src/routes/blog/+page.svelte`, replace the `<script>` block with this one:

```svelte
<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '#lib/components/Seo.svelte';
	import { formatDate } from '#lib/utils/date.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const [latest, ...older] = $derived(data.posts);
</script>
```

Then replace this block:

```svelte
<svelte:head>
	<title>Blog — ASK</title>
	<meta name="description" content="Notes on building ASK, the accessible survey kit." />
</svelte:head>
```

with this one:

```svelte
<Seo title="Blog" description="Notes on building ASK, the accessible survey kit." path="/blog" />
```

### A blog post

In `src/routes/blog/[slug]/+page.svelte`, replace the `<script>` block with this one:

```svelte
<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '#lib/components/Seo.svelte';
	import { getPostComponent } from '#lib/content/posts.js';
	import { formatDate } from '#lib/utils/date.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The compiled Markdown is a component, not data, so it cannot travel
	// through `load`. We look it up by slug instead.
	const Post = $derived(getPostComponent(data.post.slug));
</script>
```

Then replace this block:

```svelte
<svelte:head>
	<title>{data.post.title} — ASK</title>
	<meta name="description" content={data.post.summary} />
</svelte:head>
```

with this one:

```svelte
<Seo
	title={data.post.title}
	description={data.post.summary}
	path={`/blog/${data.post.slug}`}
	type="article"
/>
```

A post is an `article`, not a `website`, and its canonical URL includes the slug. The path is
written as a template literal — `` `/blog/${data.post.slug}` `` — because the slug is only known
once the page is rendered.

### The Up to Date page

`src/routes/up-to-date/+page.svelte` is a placeholder today, but it will be a real page in chapter
11, so it gets its head tags now. Replace the whole file with:

```svelte
<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo
	title="Up to Date"
	description="The latest news about ASK, the accessible survey kit."
	path="/up-to-date"
/>

<h1>Up to Date</h1>
<p>The latest announcement and the waitlist form arrive in chapters 08 to 11.</p>
```

### One rule to remember

**Every page renders its own `Seo`.** The component is not in the layout on purpose: Svelte renders
the head tags of the layout _and_ the page, so a layout-level `Seo` would mean two sets of
descriptions and two canonical URLs on every page. Search engines would have to guess which one
you meant.

## 6. The sitemap

The sitemap is the list of every page on the site, in the format search engines read. It changes
only when the code changes, so it is generated at build time.

Create `src/routes/sitemap.xml/+server.ts`:

```ts
import { getPosts } from '#lib/content/posts.js';
import { site } from '#lib/config.js';
import { escapeXml } from '#lib/utils/xml.js';

/**
 * The sitemap: the list of every page on the site.
 *
 * Search engines read it to find out what exists. It is generated at build
 * time, because the list of pages changes only when we change the code.
 */
export const prerender = true;

/** The pages that are not blog posts. */
const pages = [
	{ path: '/', priority: '1.0' },
	{ path: '/blog', priority: '0.8' },
	{ path: '/up-to-date', priority: '0.5' },
	{ path: '/about', priority: '0.3' },
	{ path: '/privacy', priority: '0.3' }
];

export function GET() {
	const urls: string[] = [];

	for (const page of pages) {
		const location = escapeXml(new URL(page.path, site.url).href);

		urls.push(
			[
				'\t<url>',
				`\t\t<loc>${location}</loc>`,
				`\t\t<priority>${page.priority}</priority>`,
				'\t</url>'
			].join('\n')
		);
	}

	for (const post of getPosts()) {
		const location = escapeXml(new URL(`/blog/${post.slug}`, site.url).href);

		urls.push(
			[
				'\t<url>',
				`\t\t<loc>${location}</loc>`,
				`\t\t<lastmod>${post.date.toISOString()}</lastmod>`,
				'\t</url>'
			].join('\n')
		);
	}

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;

	return new Response(body, {
		headers: { 'Content-Type': 'application/xml; charset=utf-8' }
	});
}
```

A route whose folder name ends in `.xml` is served at `/sitemap.xml`. The `GET` function returns a
`Response`, and `export const prerender = true` says that the response is written to a file during
the build rather than produced by the Worker.

Build and look at it:

```sh
npm run build
cat .svelte-kit/output/prerendered/pages/sitemap.xml
```

## 7. The feed

The feed is the same list of posts, in the format a feed reader understands. Create
`src/routes/rss.xml/+server.ts`:

```ts
import { getPosts } from '#lib/content/posts.js';
import { site, siteLanguage } from '#lib/config.js';
import { toRfc822 } from '#lib/utils/date.js';
import { escapeXml } from '#lib/utils/xml.js';

/**
 * The feed: the same posts as the blog, in a format a feed reader understands.
 *
 * RSS is a plain XML document with a fixed shape. We write it by hand rather
 * than pull in a library, because the shape is small and the posts are already
 * in one place.
 */
export const prerender = true;

export function GET() {
	const items = getPosts().map((post) => {
		const link = escapeXml(new URL(`/blog/${post.slug}`, site.url).href);

		return [
			'\t\t<item>',
			`\t\t\t<title>${escapeXml(post.title)}</title>`,
			`\t\t\t<link>${link}</link>`,
			`\t\t\t<guid isPermaLink="true">${link}</guid>`,
			`\t\t\t<pubDate>${toRfc822(post.date)}</pubDate>`,
			`\t\t\t<description>${escapeXml(post.summary)}</description>`,
			'\t\t</item>'
		].join('\n');
	});

	const feedUrl = escapeXml(new URL('/rss.xml', site.url).href);

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
\t<channel>
\t\t<title>${escapeXml(site.title)}</title>
\t\t<link>${escapeXml(site.url)}</link>
\t\t<description>${escapeXml(site.description)}</description>
\t\t<language>${siteLanguage}</language>
\t\t<atom:link href="${feedUrl}" rel="self" type="application/rss+xml" />
${items.join('\n')}
\t</channel>
</rss>
`;

	return new Response(body, {
		headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' }
	});
}
```

Build and check it:

```sh
npm run build
cat .svelte-kit/output/prerendered/pages/rss.xml
```

Three posts, newest first, each with a link, a date and a summary.

## 8. robots.txt

`robots.txt` tells crawlers what they may fetch. The file already exists in `static/` — chapter 00
created it — and now it can point at the sitemap.

Replace `static/robots.txt` with:

```txt
# allow crawling everything by default
User-agent: *
Disallow:

# where the list of pages lives
Sitemap: https://get-ask.pages.dev/sitemap.xml
```

Files in `static/` are copied to the site as they are, so this one is served at `/robots.txt`.

One thing to keep in mind: a file in `static/` is copied verbatim, so it cannot read `site.url`
from `src/lib/config.ts`. The domain is written out by hand here, and it has to be changed by hand
too when the real address lands.

## 9. About and privacy

Two pages that every product site is expected to have. The copy is **placeholder**: it says what
the page will say, and it gets replaced with the real words later.

### The about page

Create `src/routes/about/+page.svelte`:

```svelte
<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo title="About" description="What ASK is, who it is for, and how it is built." path="/about" />

<article class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">About</h1>

	<p class="mt-4 text-lg text-muted-foreground">
		ASK is a survey kit: the pieces you need to ask people questions, and get answers back, without
		building an inaccessible form in the process.
	</p>

	<section aria-labelledby="why-heading" class="mt-10">
		<h2 id="why-heading" class="text-2xl font-semibold tracking-tight">Why it exists</h2>

		<p class="mt-4">
			Most survey tools are built for sighted mouse users, and the accessibility is added later if
			there is time. ASK goes the other way: WCAG 2.2 AA is the starting point, not the finishing
			touch. Every question type is tested with a keyboard and a screen reader before it ships.
		</p>
	</section>

	<section aria-labelledby="how-heading" class="mt-10">
		<h2 id="how-heading" class="text-2xl font-semibold tracking-tight">How it is built</h2>

		<p class="mt-4">
			ASK is a set of web components and a design system. You bring your own questions and your own
			branding; the kit brings the semantics, the keyboard behaviour, the focus management and the
			error messages.
		</p>

		<p class="mt-4">
			The site you are reading is built with the same kit, and it is open source. If you find
			something that is hard to use, that is a bug in the kit, not in you.
		</p>
	</section>

	<section aria-labelledby="contact-heading" class="mt-10">
		<h2 id="contact-heading" class="text-2xl font-semibold tracking-tight">Get in touch</h2>

		<p class="mt-4">
			Placeholder contact details. The real address goes here, along with a link to the source code
			and a way to report a problem.
		</p>
	</section>
</article>
```

And `src/routes/about/+page.ts`:

```ts
// The about page never changes between requests, so it is rendered to plain
// HTML at build time and served as a static file.
export const prerender = true;
```

The `prerender` line is the same `export const prerender = true;` the blog uses. The blog keeps it
in `+page.server.ts`, because the blog index has a server `load`; these two pages have no data to
load, so their `prerender` lives in a `+page.ts`. Either way, the page never changes between
requests, so it is rendered to a plain HTML file at build time.

### The privacy page

Create `src/routes/privacy/+page.svelte`:

```svelte
<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo
	title="Privacy"
	description="What ASK collects, why, and how long it keeps it."
	path="/privacy"
/>

<article class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Privacy</h1>

	<p class="mt-4 text-lg text-muted-foreground">
		Placeholder policy. The words below are an outline, not legal advice, and they get replaced
		before the site goes live.
	</p>

	<section aria-labelledby="collect-heading" class="mt-10">
		<h2 id="collect-heading" class="text-2xl font-semibold tracking-tight">What we collect</h2>

		<p class="mt-4">
			If you join the waitlist, we store the email address you give us and the date you joined. That
			is all. We do not set tracking cookies, and we do not run analytics.
		</p>
	</section>

	<section aria-labelledby="why-heading" class="mt-10">
		<h2 id="why-heading" class="text-2xl font-semibold tracking-tight">Why we collect it</h2>

		<p class="mt-4">
			So we can tell you when ASK is ready. We send one email to confirm the address, one when the
			kit is available, and nothing else. Every email has a link to unsubscribe.
		</p>
	</section>

	<section aria-labelledby="keep-heading" class="mt-10">
		<h2 id="keep-heading" class="text-2xl font-semibold tracking-tight">How long we keep it</h2>

		<p class="mt-4">
			Until you ask us to delete it, or until the waitlist closes and the list is destroyed. Write
			to us and we will remove your address and confirm when it is done.
		</p>
	</section>

	<section aria-labelledby="contact-heading" class="mt-10">
		<h2 id="contact-heading" class="text-2xl font-semibold tracking-tight">Questions</h2>

		<p class="mt-4">Placeholder contact details. The real address goes here.</p>
	</section>
</article>
```

And `src/routes/privacy/+page.ts`:

```ts
// The privacy page never changes between requests, so it is rendered to plain
// HTML at build time and served as a static file.
export const prerender = true;
```

### Links in the footer

People have to be able to find those pages. Replace `src/lib/components/SiteFooter.svelte` with:

```svelte
<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<footer class="border-t border-border bg-surface">
	<div
		class="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
	>
		<div>
			<p>ASK — the Accessible Survey Kit. Under development.</p>
			<p>Placeholder content. The real site arrives in the next chapters.</p>
		</div>

		<nav aria-label="Footer">
			<ul class="flex flex-wrap gap-4">
				<li>
					<a href={resolve('/about')} class="hover:text-foreground hover:underline">About</a>
				</li>
				<li>
					<a href={resolve('/privacy')} class="hover:text-foreground hover:underline">Privacy</a>
				</li>
				<li>
					<a href={resolve('/rss.xml')} class="hover:text-foreground hover:underline">RSS</a>
				</li>
			</ul>
		</nav>
	</div>
</footer>
```

The `resolve()` call is the same one the header uses. SvelteKit knows every route in the
application, so `resolve()` can type-check the link — and the ESLint rule
`svelte/no-navigation-without-resolve` makes sure every internal link goes through it.

## 10. The 404 page

When somebody asks for a page that does not exist, SvelteKit renders `+error.svelte`. So far there
is no such file, which means the default error page is used.

Create `src/routes/+error.svelte`:

```svelte
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';

	const title = $derived(page.status === 404 ? 'Page not found' : 'Something went wrong');
</script>

<!-- A 404 has no address of its own, so it does not claim a canonical URL. -->
<Seo {title} canonical={false} />

<div class="mx-auto max-w-2xl">
	<p class="text-sm font-semibold text-brand-700">{page.status}</p>

	<h1 class="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>

	{#if page.status === 404}
		<p class="mt-4 text-lg text-muted-foreground">
			That page does not exist. It may have moved, or the link that brought you here may be out of
			date.
		</p>

		<p class="mt-6">
			<a href={resolve('/')} class="font-medium text-primary hover:underline">
				← Back to the home page
			</a>
		</p>
	{:else}
		<p class="mt-4 text-lg text-muted-foreground">
			Something went wrong on our side. The error has been logged; please try again.
		</p>

		<p class="mt-6">
			<a href={resolve('/')} class="font-medium text-primary hover:underline">
				← Back to the home page
			</a>
		</p>
	{/if}
</div>
```

Two details worth knowing:

- The error page handles every error, not just 404s. The `page.status` tells you which one it is,
  and the page says something different for each.
- A 404 has no address of its own, so it does not claim a canonical URL. That is what
  `canonical={false}` does: the `Seo` component leaves out both the `<link>` and the `og:url`.

Check it while the dev server is running:

```sh
npm run dev
```

Then open <http://localhost:5173/does-not-exist>. The page says "Page not found", and the browser
says the status is 404.

## 11. Update the status tables

This chapter is done, so the status table in `README.md` changes. Find this row:

```text
| 06      | SEO and extras                                                    | planned |
```

and replace it with:

```text
| 06      | [SEO and extras](docs/06-seo-and-extras.md)                       | done    |
```

No other row moves: this chapter does not add a chapter, it only fills one in.

In `docs/README.md`, the chapter table already lists chapter 06 — it only needs the link. Replace:

```text
| 06  | SEO and extras                                               | Meta tags, sitemap, RSS, legal pages, 404                                          |
```

with:

```text
| 06  | [SEO and extras](06-seo-and-extras.md)                       | Meta tags, sitemap, RSS, legal pages, 404                                          |
```

Then update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 06–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 07–15 are not written yet. Each one will land here as a commit.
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

All four must pass. Then look at the result:

```sh
npm run dev
```

Open <http://localhost:5173/> and check the head tags in the browser's developer tools. Then check
that the machine-readable files are there:

```sh
curl -s http://localhost:5173/sitemap.xml
curl -s http://localhost:5173/rss.xml
curl -s http://localhost:5173/robots.txt
```

## 13. Commit

```sh
git add -A
git commit -m "feat: add head tags, a sitemap, a feed and the missing pages"
```

That is the end of chapter 06. Next: [Chapter 07 — Cloudflare and D1](07-cloudflare-and-d1.md).
