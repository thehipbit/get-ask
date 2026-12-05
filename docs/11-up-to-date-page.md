# Chapter 11 — Up to Date page

**What you will build:** the page that says what is happening right now. The latest announcement,
read from the database. The waitlist form. And the newest posts from the blog, so the page is a
way into the site instead of a dead end.

**Time:** about an hour.

> This chapter assumes chapter 10 is done.

---

## 1. The brief

Chapter 09 gave this page a form. Chapter 10 gave the form a confirmation. What is left is the page
itself: right now it is a heading, a paragraph and a form — a waitlist page with the name of a
changelog.

The "Up to Date" page has three jobs, in this order:

1. **The latest announcement.** The newest thing that has happened, in full, so somebody who has
   not been here for a month sees what changed without clicking anything.
2. **The waitlist form.** The thing the page is really for.
3. **The blog teasers.** The newest posts, so the page leads somewhere.

Three decisions shape the rest of the chapter.

**The announcements come from the database.** Chapter 08 made the `announcements` table and seeded
the first row, because "the Up to Date page shows announcements, and there are none" is not much of
a page. Publishing an announcement is therefore an insert into that table — not a new file, and not
a rebuild of the site. That is the whole reason the table is in the database and not in a folder of
Markdown.

**The newest announcement is the page.** Not a list of links: the newest one is written out in
full, and the older ones are a short list underneath it. Somebody who comes once a month gets the
month in one screen.

**The page is not prerendered.** The blog is static — it is rendered once, at build time, and served
as HTML files. This page has a form, and a form needs a server; it also reads the database on every
request, so that a new announcement shows up straight away. Chapter 17 puts the whole site on
Cloudflare Workers, where the server is already there.

## 2. The seeded announcement

Chapter 08 seeded one announcement, so the page has something to show. If your database has not
been seeded yet, run `npm run db:seed` first — the page reads the table, and an empty table means
an empty page.

Look at what is in it:

```sh
npm run db:query -- "SELECT slug, title, body, published_at FROM announcements"
```

```text
[
  {
    "results": [
      {
        "slug": "first-announcement",
        "title": "The waitlist is open",
        "body": "Sign up on the front page and we will tell you when ASK is ready to try.",
        "published_at": "2026-11-16T09:00:00.000Z"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

Read the body again: "Sign up on the front page". The form is not on the front page — the front
page has a button that leads here. The words were written in chapter 08, before this page existed,
and now the page exists and the copy is wrong.

So the first thing this chapter does is fix the copy. In `scripts/seed.sql`, replace the
`INSERT OR REPLACE` statement with:

```sql
INSERT OR REPLACE INTO announcements (slug, title, body, published_at)
VALUES (
	'first-announcement',
	'The waitlist is open',
	'Join the waitlist on this page and we will email you once to confirm your address, and once more when ASK is ready to try.',
	'2026-11-16T09:00:00.000Z'
);
```

One line of that statement changed: the body. The words now match what the site does — one email
to confirm the address, one when ASK is ready. The `INSERT OR REPLACE` was already there in
chapter 08, and it is what lets you run the seed again: it updates the row instead of failing on
the unique slug.

Run it:

```sh
npm run db:seed
```

```sh
npm run db:query -- "SELECT body FROM announcements"
```

```text
        "body": "Join the waitlist on this page and we will email you once to confirm your address, and once more when ASK is ready to try."
```

## 3. Reading the announcements

The page needs the announcements, and it needs them newest first. Create
`src/lib/server/announcements.ts`:

```ts
import { db } from '#lib/server/db.js';

/**
 * An announcement on the "Up to Date" page.
 *
 * Announcements live in the database, not in a folder of Markdown files: they
 * are written when something happens, and publishing one should not need a
 * rebuild of the site.
 */
export type Announcement = {
	/** The slug the announcement was published under. */
	slug: string;
	/** The headline. */
	title: string;
	/** The body, as plain text. */
	body: string;
	/** When it was published. */
	publishedAt: Date;
};

/**
 * Every announcement, newest first.
 *
 * The order comes from the database, not from the code: `ORDER BY
 * published_at DESC` matches the index on the column, so the page does not
 * have to sort anything itself.
 */
export async function getAnnouncements(): Promise<Announcement[]> {
	const rows = await db()
		.prepare(
			`SELECT slug, title, body, published_at
			 FROM announcements
			 ORDER BY published_at DESC`
		)
		.all<{ slug: string; title: string; body: string; published_at: string }>();

	return rows.results.map((row) => ({
		slug: row.slug,
		title: row.title,
		body: row.body,
		publishedAt: new Date(row.published_at)
	}));
}
```

Four things worth noticing.

**The module lives in `src/lib/server/`.** SvelteKit refuses to let browser code import anything
from that folder, so the database can never be reached from the client by accident.

**The order is the database's job.** `ORDER BY published_at DESC` is exactly the index chapter 08
created — `announcements_published_at_idx` — so the sort costs nothing and the code does not have
to think about it.

**`published_at` is a string, and it becomes a `Date`.** SQLite has no date type, so the column
holds an ISO 8601 string, and the `CHECK` constraint keeps it in one shape. `new Date(...)` turns it
into a real `Date`, and then the page can use the same `formatDate()` the blog uses.

**The row is mapped into a type of our own.** The database knows about `published_at`; the page
knows about `publishedAt`. The module is the only place that has to know both.

## 4. Plain text into paragraphs

The body of an announcement is plain text, written by a person. A blank line means a new
paragraph. That is all the formatting it gets.

Create `src/lib/utils/text.ts`:

```ts
/**
 * Split a block of plain text into paragraphs.
 *
 * Blank lines separate paragraphs; a single line break is just a line break
 * inside a paragraph. The announcement bodies come out of the database as
 * plain text, so this is the only formatting they get.
 */
export function toParagraphs(text: string): string[] {
	return text
		.split(/\n\s*\n/)
		.map((paragraph) => paragraph.trim())
		.filter((paragraph) => paragraph !== '');
}
```

And a test for it, in `src/lib/utils/text.spec.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { toParagraphs } from './text';

describe('toParagraphs', () => {
	it('keeps a single paragraph as one paragraph', () => {
		expect(toParagraphs('One sentence.')).toEqual(['One sentence.']);
	});

	it('splits on blank lines', () => {
		expect(toParagraphs('First.\n\nSecond.')).toEqual(['First.', 'Second.']);
	});

	it('keeps a single line break inside a paragraph', () => {
		expect(toParagraphs('First line\nsecond line')).toEqual(['First line\nsecond line']);
	});

	it('drops empty paragraphs', () => {
		expect(toParagraphs('First.\n\n\n\nSecond.')).toEqual(['First.', 'Second.']);
	});

	it('returns nothing for empty text', () => {
		expect(toParagraphs('')).toEqual([]);
	});
});
```

## 5. The page's data

The page needs two lists: the announcements, and the newest posts.

In `src/routes/up-to-date/+page.server.ts`, replace the import block at the top of the file with:

```ts
import { fail } from '@sveltejs/kit';
import { getPosts } from '#lib/content/posts.js';
import { getAnnouncements } from '#lib/server/announcements.js';
import { signUp } from '#lib/server/waitlist.js';
import type { Actions, PageServerLoad } from './$types';
```

`fail`, `signUp` and `Actions` were already there from chapters 09 and 10; `PageServerLoad` is new,
because this file now has a `load` as well as an action.

Then add the load function, above the doc comment that introduces the `actions` object — the
comment whose second line is `* The waitlist form.`:

```ts
/**
 * The page's data.
 *
 * The announcements come from the database and the blog teasers come from
 * the content layer, but both are loaded on the server: the page is a form
 * page, and the server is already there.
 *
 * The announcements are read on every request, so publishing one does not
 * need a rebuild of the site.
 */
export const load: PageServerLoad = async () => {
	return {
		// Newest first. The page shows the first one in full.
		announcements: await getAnnouncements(),
		// Only the newest few posts — the blog has its own page.
		posts: getPosts(3)
	};
};
```

A `+page.server.ts` file can hold both a `load` and an `actions` — they do different jobs. The
`load` runs when somebody asks for the page; the action runs when somebody posts the form.

Two choices in there:

- **`getAnnouncements()`** hands back every announcement, newest first. The page decides what to do
  with them: the first one in full, the rest in a list.
- **`getPosts(3)`** takes only the newest three posts. The blog has its own page; this
  page is not a second blog.

The page is a server page rather than a universal one (`+page.ts`) because it has a server action
anyway, and because it reads the database. A universal `load` runs again in the browser on every
navigation, and there is nothing on this page that needs the browser to do the work.

## 6. The page

Now the page itself. Replace `src/routes/up-to-date/+page.svelte` with:

```svelte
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
```

Eight things worth stealing.

**`latest` and `older` are derived.** The server sends the list; the page decides what to do with
it. `data.announcements[0]` is the newest one, and `data.announcements.slice(1)` is the rest. The
`$derived` means the page does not care where the list came from.

**`{#if latest}` guards the whole announcement section.** A database that has not been seeded has
no announcements, and the page still works: the section is left out instead of showing an empty
card. Chapter 08 said as much — "the Up to Date page shows announcements, and there are none".

**The body is split into paragraphs.** `toParagraphs()` turns the plain text into one `<p>` per
paragraph, so a body written with blank lines between paragraphs is rendered as paragraphs.

**Every section is a `<section>` with a heading that names it.** `aria-labelledby="blog-heading"`
ties the section to its own `h2`, so a screen reader user can jump between the sections of the
page. The heading levels run `h1` → `h2` → `h3` and never skip a level.

**Dates are `<time>` elements.** On a server at UTC−9 or east, the visible text is "16 November
2026"; the `datetime` attribute is `2026-11-16T09:00:00.000Z`, which a machine can read.
`formatDate()` is the same function the blog uses, so every date on the site is written the same
way. One caveat: `formatDate()` has no `timeZone`, so it formats in whatever timezone the runtime
is in — the server renders the page first, and Svelte redraws it in the browser's timezone. A blog
post is dated at midnight UTC, so a reader in New York sees "18 March 2026" for a post whose
`datetime` says the 19th. The announcement is published at 09:00 UTC, so it still reads as the
16th everywhere east of UTC−9.

**The teasers link with `resolve()`.** `resolve('/blog/[slug]', { slug: post.slug })` builds the
address of a post from its slug, so a post that is renamed does not leave a broken link behind.

**The lists keep their semantics.** The base styles from chapter 02 give every list an empty
marker instead of `list-style: none`, so Safari keeps the list in the accessibility tree and
VoiceOver announces how many announcements there are.

**The waitlist form is unchanged.** `<WaitlistForm {form} />` is the same component from chapter
09, and `form` is still what the action returned. Nothing about the confirmation from chapter 10
had to change: the page grew around the form, not the other way round.

The page needs no other changes. The sitemap already lists `/up-to-date` — chapter 06 added it —
and the announcements are not pages of their own, so there is nothing to add there.

## 7. Try it

Start the dev server if it is not running:

```sh
npm run dev
```

Look at the headings on the page:

```sh
curl -s http://localhost:5173/up-to-date | grep -oE "<h[1-3][^>]*>[^<]*</h[1-3]>"
```

```text
<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Up to Date</h1>
<h2 id="announcement-heading" class="text-2xl font-semibold tracking-tight">Latest announcement</h2>
<h3 class="mt-2 text-2xl font-semibold tracking-tight">The waitlist is open</h3>
<h2 id="waitlist-heading" class="text-2xl font-semibold tracking-tight">Join the waitlist</h2>
<h2 id="blog-heading" class="text-2xl font-semibold tracking-tight">From the blog</h2>
```

That is most of the outline of the page: one `h1`, three `h2` sections, and the announcement
under the first of them. No level is skipped. The blog post headings are missing from the output
because the pattern only matches a heading whose text is plain text, and those headings wrap a
link.

The announcement is written out in full, not linked to:

```sh
curl -s http://localhost:5173/up-to-date | grep -o "Join the waitlist on this page[^<]*" | head -1
```

```text
Join the waitlist on this page and we will email you once to confirm your address, and once more when ASK is ready to try.
```

The `head -1` is there because the page carries the announcement twice: once as HTML, and once in
the data SvelteKit sends to the browser to hydrate the page.

> The second copy is not a second rendering of the page, and it is not different for different
> visitors. The announcement is one row in the `announcements` table, and everybody gets that same
> row. What SvelteKit sends alongside the HTML is the return value of the `load` function — the
> `announcements` array and the blog teasers — so the browser can make the page interactive
> without asking the server for the data a second time. The `Join the waitlist` heading appears
> only once, because it is written into the component by hand rather than read out of the
> database.

### Publish an announcement

This is the point of putting the announcements in the database. Publish one by inserting a row:

```sh
npm run db:query -- "INSERT INTO announcements (slug, title, body, published_at) VALUES ('early-access', 'Early access opens in January', 'The first ASK surveys go out in January. Everybody on the waitlist gets an email the day it opens.', '2026-11-20T09:00:00.000Z')"
```

Reload the page — no rebuild, no restart:

```sh
curl -s http://localhost:5173/up-to-date | grep -oE "<h[1-3][^>]*>[^<]*</h[1-3]>"
```

```text
<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Up to Date</h1>
<h2 id="announcement-heading" class="text-2xl font-semibold tracking-tight">Latest announcement</h2>
<h3 class="mt-2 text-2xl font-semibold tracking-tight">Early access opens in January</h3>
<h3 class="mt-10 text-xl font-semibold tracking-tight">Earlier announcements</h3>
<h2 id="waitlist-heading" class="text-2xl font-semibold tracking-tight">Join the waitlist</h2>
<h2 id="blog-heading" class="text-2xl font-semibold tracking-tight">From the blog</h2>
```

The new announcement is at the top, because it is the newest one by `published_at`, and the seeded
announcement has dropped into the list of earlier ones.

Remove it again, so the page is back to what the seed says:

```sh
npm run db:query -- "DELETE FROM announcements WHERE slug = 'early-access'"
```

### The form still works

Clear the rate limiter first. The log holds attempts, not signups — every time somebody posts the
form with a valid address and the box ticked, a row goes in, whether or not it turns into a
signup — and the limit is five attempts an hour from one client address (the IP the request came
from). Chapter 09 and chapter 10 both left attempts in the log, so clearing it keeps the count
honest for the signup below:

```sh
npm run db:query -- "DELETE FROM request_log"
```

Then sign up:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/up-to-date \
  -H "Accept: text/html" \
  -d "email=up-to-date@example.com&consent=yes"
```

```text
status=200
```

```sh
npm run db:query -- "SELECT email, status FROM waitlist_signups WHERE email = 'up-to-date@example.com'"
```

```text
[
  {
    "results": [
      {
        "email": "up-to-date@example.com",
        "status": "pending"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

`pending`, not `confirmed` — the double opt-in from chapter 10 is still in force.

## 8. Update the status tables

This chapter is done, so the status tables change.

In `README.md`, find this row:

```text
| 11      | Up to Date page                                                   | planned |
```

and replace it with:

```text
| 11      | [Up to Date page](docs/11-up-to-date-page.md)                     | done    |
```

In `docs/README.md`, replace:

```text
| 11  | Up to Date page                                              | Latest announcement, waitlist form, blog teasers                                   |
```

with:

```text
| 11  | [Up to Date page](11-up-to-date-page.md)                     | Latest announcement, waitlist form, blog teasers                                   |
```

Then update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 11–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 12–15 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

The rows above are already padded correctly, so this will leave them alone — it is there for the
rest of the file.

## 9. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. `npm test` reports 6 test files and 26 tests.

Then, with the dev server running, open <http://localhost:5173/up-to-date> and read it top to
bottom. The announcement is the seeded one, the waitlist form is under it, and the blog teasers
are at the bottom. Sign up with a fresh address and check that the row is `pending`:

```sh
npm run db:query -- "SELECT email, status FROM waitlist_signups WHERE email = 'up-to-date@example.com'"
```

```text
        "email": "up-to-date@example.com",
        "status": "pending"
```

## 10. Commit

```sh
git add -A
git commit -m "feat: build the up to date page"
```

That is the end of chapter 11. Next: chapter 13 — Accessibility.
