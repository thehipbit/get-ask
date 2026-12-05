# Chapter 09 — Waitlist form

**What you will build:** the form. A page that takes an email address, asks for the agreement,
checks it, stores it, and answers with something useful — plus a honeypot for bots, a rate limit for
spammers, and an error
message that a screen reader reads out loud.

**Time:** about an hour.

> This chapter assumes chapter 08 is done, including `npm run db:migrate` and `npm run db:seed`.

---

## 1. The brief

Chapter 08 gave us the tables. This chapter fills one of them.

The form goes on the **Up to Date** page, at `/up-to-date`. That is where the home page's "Join the
waitlist" button already points, and chapter 11 fills that page out with the latest announcement and
some blog teasers.

A form is two halves that have to agree with each other:

- **The server side** — a function that runs when the form is submitted. It reads the fields, decides
  what to do, and answers with either "that worked" or "here is what went wrong".
- **The browser side** — the form itself, and the markup that shows the answer.

SvelteKit calls the server half a **form action**. You write it in a `+page.server.ts` file next to
the page, and the page gets the answer as a `form` prop.

Four things stand between the form and the database, and all four matter:

| Protection       | What it stops                                         |
| ---------------- | ----------------------------------------------------- |
| **Validation**   | An email address that is not one, and a very long one |
| **A rate limit** | One client making hundreds of attempts in an hour     |
| **A honeypot**   | A bot filling in every field it finds                 |
| **An agreement** | A signup sent without ticking the box                 |

The rate limit uses the `request_log` table from chapter 08. The honeypot is a field that people
cannot see. The validation is a **zod** schema — zod is already a dependency, chapter 04 used it for
the blog's frontmatter.

Two words do a lot of work in this chapter, and they are not interchangeable: an **email address**
is what the person typed, and a **client address** is the IP address the request came from. The
rate limit counts the second one, not the first.

The **agreement** is the one that is easy to forget and the one that matters most. We are asking
for an email address, so we have to say what we are going to do with it, ask permission, and keep a
record of the answer. That means three things:

1. a document the person can read — the terms;
2. a box on the form that says they agree to it;
3. a record of when they agreed, in the database.

## 2. The terms page

An agreement needs a document behind it. The site has a `/privacy` page from chapter 06, but no
terms, so we write one — the same shape as the privacy page, and the same placeholder warning.

Create `src/routes/terms/+page.svelte`:

```svelte
<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo title="Terms" description="The terms of joining the ASK waitlist." path="/terms" />

<article class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Terms</h1>

	<p class="mt-4 text-lg text-muted-foreground">
		Placeholder terms. The words below are an outline, not legal advice, and they get replaced
		before the site goes live.
	</p>

	<section aria-labelledby="joining-heading" class="mt-10">
		<h2 id="joining-heading" class="text-2xl font-semibold tracking-tight">Joining the waitlist</h2>

		<p class="mt-4">
			Joining the waitlist means giving us an email address and agreeing to these terms. There is no
			account and no password. We keep the address, the date you joined and the date you agreed, and
			we keep them until you ask us to remove them or until the waitlist closes.
		</p>
	</section>

	<section aria-labelledby="email-heading" class="mt-10">
		<h2 id="email-heading" class="text-2xl font-semibold tracking-tight">What we send</h2>

		<p class="mt-4">
			One email to confirm the address, one when the kit is ready to try, and nothing else. We will
			not sell your address, pass it on, or use it for anything that is not about ASK.
		</p>
	</section>

	<section aria-labelledby="leave-heading" class="mt-10">
		<h2 id="leave-heading" class="text-2xl font-semibold tracking-tight">Leaving</h2>

		<p class="mt-4">
			Every email has an unsubscribe link. You can also write to us and ask us to remove your
			address, and we will confirm when it is done.
		</p>
	</section>

	<section aria-labelledby="changes-heading" class="mt-10">
		<h2 id="changes-heading" class="text-2xl font-semibold tracking-tight">
			If these terms change
		</h2>

		<p class="mt-4">
			We update this page, and we ask you to agree again before we send you anything else. We keep
			the date of your most recent agreement, so we know when you last agreed to these terms.
		</p>
	</section>

	<section aria-labelledby="contact-heading" class="mt-10">
		<h2 id="contact-heading" class="text-2xl font-semibold tracking-tight">Questions</h2>

		<p class="mt-4">Placeholder contact details. The real address goes here.</p>
	</section>
</article>
```

And `src/routes/terms/+page.ts`:

```ts
// The terms page never changes between requests, so it is rendered to plain
// HTML at build time and served as a static file.
export const prerender = true;
```

Two more places need to know about the page, so somebody can find it without signing up.

The footer, in `src/lib/components/SiteFooter.svelte`, gets a link. Add this after the Privacy
link:

<!-- prettier-ignore -->
```svelte
				<li>
					<a href={resolve('/terms')} class="hover:text-foreground hover:underline">Terms</a>
				</li>
```

And the sitemap, in `src/routes/sitemap.xml/+server.ts`, gets an entry. The `pages` array becomes:

```ts
const pages = [
	{ path: '/', priority: '1.0' },
	{ path: '/blog', priority: '0.8' },
	{ path: '/up-to-date', priority: '0.5' },
	{ path: '/about', priority: '0.3' },
	{ path: '/privacy', priority: '0.3' },
	{ path: '/terms', priority: '0.3' }
];
```

## 3. A second migration

The agreement has to be recorded, so the table needs a column for it — and a column that does not
exist yet means a **new migration**.

Migrations are never edited. `0001_initial.sql` is the record of what the database looked like when
we created it, and rewriting it would leave every database that has already run it in a state that
nobody can explain. The way to change a table is to add another file.

Create `migrations/0002_consent.sql`:

```sql
-- The agreement.
--
-- The waitlist form asks people to agree to the terms and the privacy policy
-- before they sign up. This column is when they did.
--
-- A new migration, not an edit to 0001_initial.sql: migrations are a history of
-- what the database looked like, and they are never rewritten.
--
-- The CHECK keeps the timestamp in the same format as the ones in 0001.
ALTER TABLE waitlist_signups ADD COLUMN consented_at TEXT
	CHECK (consented_at IS strftime('%Y-%m-%dT%H:%M:%fZ', consented_at));
```

The column is nullable, and that is what makes the migration possible: SQLite cannot add a
`NOT NULL` column to a table that already has rows unless it also gives every one of them a
default. A default here would be a lie — nobody agreed to anything on those rows — so the column
stays nullable and the rows that predate the agreement simply have no date in it.

(Chapter 08's seed data adds no waitlist rows, so in a fresh local database there is nothing in
the table yet. The migration still has to work against a database that does have rows in it.)

The `CHECK` constraint is the same one chapter 08 put on every other timestamp: the agreement is a
timestamp, so it is in the same format as everything else — ISO 8601, UTC, milliseconds. A column
that holds dates in a different format from the rest of the database is a column somebody will
compare against the wrong thing later.

Apply it:

```sh
npm run db:migrate
```

```text
🌀 Executing on local database get-ask (00000000-0000-0000-0000-000000000000) from .wrangler/state/v3/d1:
🚣 2 commands executed successfully.
┌──────────────────┬────────┐
│ name             │ status │
├──────────────────┼────────┤
│ 0002_consent.sql │ ✅     │
└──────────────────┴────────┘
```

Only the new migration is in the list: `0001_initial.sql` was applied in chapter 08, and Wrangler
remembers that. It asks whether it may take the database offline while it migrates, exactly as it
did then, and it prints the same banner lines to ignore.

You can see the new column for yourself:

```sh
npm run db:query -- "SELECT name FROM pragma_table_info('waitlist_signups')"
```

```text
[
  {
    "results": [
      {
        "name": "id"
      },
      {
        "name": "email"
      },
      {
        "name": "status"
      },
      {
        "name": "token_hash"
      },
      {
        "name": "token_expires_at"
      },
      {
        "name": "created_at"
      },
      {
        "name": "confirmed_at"
      },
      {
        "name": "ip_hash"
      },
      {
        "name": "consented_at"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

## 4. The server module

Everything that reads or writes the waitlist goes in one module, `src/lib/server/waitlist.ts`. The
action in the next section then stays about HTTP: read the form, ask this module what happened,
decide what the page says.

Create the file:

```ts
/**
 * The waitlist.
 *
 * Everything that reads or writes `waitlist_signups` lives in this file, so
 * the action in `+page.server.ts` can stay about HTTP: read the form, ask
 * this module what happened, decide what the page says.
 */
import { z } from 'zod';
import { db } from '#lib/server/db.js';

/**
 * An email address, trimmed and lower-cased.
 *
 * The trim and the lower-casing happen before the check, so
 * "  Sam@Example.com " and "sam@example.com" are the same person — and the
 * same row in the table. The 254 is the longest an email address can be.
 */
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

/**
 * The salt for hashing IP addresses.
 *
 * A hash of an IP address is only useful if nobody can turn it back into the
 * address, so the hash is salted. This salt is hard-coded, which is fine for a
 * local database and not fine in production — chapter 17 puts a real secret in
 * the environment. A hard-coded salt is not much of a secret at all: it is in
 * this file, so anyone can take a list of IP addresses and hash them until one
 * matches. That is why production needs a real secret.
 */
const SALT = 'get-ask-local-salt';

/** The page the form is on. The rate limit counts per route. */
const ROUTE = '/up-to-date';

/**
 * How many attempts one client may make inside the window.
 *
 * This counts attempts, not signups: every request that gets past the email
 * and agreement checks is one attempt, whether or not it ends up creating a
 * row. And it is per IP address, so five people behind the same office
 * router share one budget.
 */
const MAX_ATTEMPTS = 5;

/** How long the window is, in minutes. */
const WINDOW_MINUTES = 60;

/** The ways a signup can fail. */
export type SignUpFailure = 'invalid' | 'no_consent' | 'rate_limited';

export type SignUpResult = { ok: true } | { ok: false; reason: SignUpFailure };

/** What a signup needs. */
export type SignUpInput = {
	/** The email address that was typed. */
	email: string;
	/** The IP address the request came from. */
	clientAddress: string;
	/** Whether the person agreed to the terms. */
	consent: boolean;
};

/**
 * Hash an IP address, so we can count requests without storing the address.
 *
 * SHA-256 is a one-way street: you cannot get the address back out of the
 * hash, but the same address always produces the same hash, which is all the
 * rate limit needs.
 */
export async function hashAddress(clientAddress: string): Promise<string> {
	const bytes = new TextEncoder().encode(`${SALT}:${clientAddress}`);
	const digest = await crypto.subtle.digest('SHA-256', bytes);

	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Add somebody to the waitlist.
 *
 * Doing it twice is not an error: the second signup updates the row the first
 * one created. That is what the `UNIQUE` constraint on `email` is for, and it
 * is why the form can say the same thing whether the address is new or not.
 */
export async function signUp({
	email,
	clientAddress,
	consent
}: SignUpInput): Promise<SignUpResult> {
	const parsed = emailSchema.safeParse(email);
	if (!parsed.success) {
		return { ok: false, reason: 'invalid' };
	}

	/*
	 * The agreement.
	 *
	 * The box on the form is checked by the browser too, but the browser is
	 * on the other side of the internet and cannot be trusted. If the agreement
	 * is not there, the signup does not happen — and nothing is written.
	 */
	if (!consent) {
		return { ok: false, reason: 'no_consent' };
	}

	const ipHash = await hashAddress(clientAddress);

	/*
	 * Count the attempt before deciding, so every attempt that gets this far
	 * is on the record — including the ones we turn away.
	 */
	await db()
		.prepare(`INSERT INTO request_log (ip_hash, route) VALUES (?, ?)`)
		.bind(ipHash, ROUTE)
		.run();

	const attempts = await db()
		.prepare(
			`SELECT COUNT(*) AS count
			 FROM request_log
			 WHERE ip_hash = ? AND route = ?
			   AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)`
		)
		.bind(ipHash, ROUTE, `-${WINDOW_MINUTES} minutes`)
		.first<{ count: number }>();

	if (attempts && attempts.count > MAX_ATTEMPTS) {
		return { ok: false, reason: 'rate_limited' };
	}

	/*
	 * The upsert.
	 *
	 * `ON CONFLICT(email)` is what makes signing up twice idempotent: instead
	 * of failing on the unique constraint, the existing row is updated. Only
	 * `ip_hash` and `consented_at` are touched — the status and the original
	 * `created_at` stay as they were, so a second signup cannot undo a
	 * confirmation.
	 *
	 * The date of the agreement comes from the database, not from the code, so
	 * it is the same clock that wrote `created_at`. Signing up again replaces
	 * it: the agreement on file is always the most recent one.
	 *
	 * The format is the one the schema asks for. If it were anything else,
	 * the CHECK constraint on the column would refuse the row.
	 */
	await db()
		.prepare(
			`INSERT INTO waitlist_signups (email, ip_hash, consented_at)
			 VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
			 ON CONFLICT(email) DO UPDATE SET
				ip_hash = excluded.ip_hash,
				consented_at = excluded.consented_at`
		)
		.bind(parsed.data, ipHash)
		.run();

	await db()
		.prepare(`INSERT INTO audit_log (event, detail) VALUES (?, ?)`)
		.bind('waitlist.signup', parsed.data)
		.run();

	return { ok: true };
}
```

Five things in there are worth reading twice.

**The email schema.** `z.string().trim().toLowerCase().max(254).pipe(z.email())` is a pipeline: trim
the spaces, lower-case it, refuse anything longer than 254 characters, then check that it is an
email address. `.pipe()` means "and then". Because the trimming happens _before_ the check, `"
Sam@Example.com "` is accepted and stored as `sam@example.com` — which matters, because the address
is unique and we want one person to be one row. The 254 is the longest an email address can be; a
browser will not let you type more than that anyway, but the server cannot trust the browser.

**The hash.** We never store the client address a request came from. We store
`hashAddress(clientAddress)`, which is SHA-256 of the address with a salt in front of it. The same
client address always gives the same hash, so we can count requests per client address; but the
hash cannot be turned back into the address. That is what the `ip_hash` column in chapter 08 was
for. Note the salt is hard-coded here, which is fine for a local database and not fine in
production — the salt is in this file, so anyone can hash a list of IP addresses until one matches.

**The agreement.** The browser checks the box too — that is what `required` on a checkbox does — but
the browser is on the other side of the internet and cannot be trusted. If the agreement is not in
the request, the signup does not happen and nothing is written. This is the same rule as the email
address, and for the same reason: the server is the only place where a rule can be enforced.

Be clear-eyed about what this does and does not buy you. The server is checking that a `consent`
field arrived with the value `yes`. Any client can send that field — a script can send it as
easily as a browser can. What the check buys is that a person using the form has to tick the box,
and that a form post which forgot the box is refused. It is not proof that a human read the terms
and agreed to them. That proof is the confirmation email that chapter 10 adds, and it is why that
chapter exists.

**The rate limit.** The query counts the rows in `request_log` for this client address, on this
route, inside the last hour. The index from chapter 08 — `(ip_hash, route, created_at)` — is exactly
the order of those three things, so the database can answer the question without reading the whole
table. The attempt is written to the log _before_ the count is taken, so the attempts the rate
limit turns away are on the record too. The sixth attempt inside an hour is the one that gets
refused.

Two things about that limit are worth being precise about. It counts **attempts**, not signups:
every request that gets past the email and agreement checks is one attempt, whether or not it ends
up creating a row — so signing up twice with the same address uses two of the five. And it counts
**client addresses**, not people: five people behind the same office router share one budget.

The window is `strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-60 minutes')` — the same format the
timestamps are stored in. That matters more than it looks: SQLite compares timestamps as text, so
comparing a stored timestamp against "now" in a different format gives nonsense rather than an
error. Chapter 08 has the whole story.

**The upsert.** `INSERT ... ON CONFLICT(email) DO UPDATE` is an _upsert_: insert, or update the row
that is already there. Without it, signing up twice would fail on the `UNIQUE` constraint, and the
person would see an error for something that is not an error at all.

## 5. The action

The action lives next to the page, in `src/routes/up-to-date/+page.server.ts`. It runs when the
form is posted, and it decides whether the signup happens.

```ts
import { fail } from '@sveltejs/kit';
import { signUp } from '#lib/server/waitlist.js';
import type { Actions } from './$types';

/**
 * The waitlist form.
 *
 * A SvelteKit action is a function that runs on the server when a form posts.
 * The form on this page posts back to this route, and `default` is the action
 * that runs when the form does not name one.
 */
export const actions: Actions = {
	default: async ({ request, getClientAddress }) => {
		const data = await request.formData();

		/*
		 * The honeypot.
		 *
		 * The form has a second field that people cannot see. Bots fill in
		 * every field they find, so a filled-in honeypot means a bot filled
		 * it in. We store nothing and answer as if it worked: telling a bot
		 * it was caught only teaches it to try something else next time.
		 */
		if (String(data.get('botdetect') ?? '') !== '') {
			return { success: true };
		}

		const email = String(data.get('email') ?? '');

		// A checkbox is only posted when it is ticked, so this is the answer.
		const consent = data.get('consent') === 'yes';

		// The IP address the request came from. The module hashes it.
		const clientAddress = getClientAddress();

		const result = await signUp({ email, clientAddress, consent });

		if (!result.ok) {
			if (result.reason === 'invalid') {
				return fail(400, {
					emailError: 'That does not look like an email address.',
					email
				});
			}

			if (result.reason === 'no_consent') {
				return fail(400, {
					consentError: 'Please agree to the terms and the privacy policy.',
					email
				});
			}

			return fail(429, {
				error: 'Too many signups from your network. Try again later.',
				email
			});
		}

		return { success: true };
	}
};
```

How a SvelteKit action works:

- **`export const actions`** is an object of named actions. `default` is the one that runs when the
  form does not say which action it wants — which is our case, because the form has no `action`
  attribute.
- **`request.formData()`** reads the submitted fields. Everything a browser posts arrives as a
  string, so `data.get('email')` is `string | null`. The `?? ''` turns "the field was missing" into
  "an empty string", and `String(...)` makes sure it is a string; the schema rejects it either way.
- **A checkbox is only posted when it is ticked.** An unticked box is not in the form data at all,
  so `data.get('consent')` is `null` and the answer is `false`. That is what makes `required` work
  in the browser: the browser refuses to submit the form until the box is ticked.
- **`getClientAddress()`** is the IP address the request came from. SvelteKit gives it to us; the
  module hashes it before it goes anywhere near the database.
- **`fail(400, {...})`** is how an action says "no". It returns a failure with a status code and
  some data. The page is re-rendered with that data in the `form` prop, and the status code goes
  with the response. `fail(400)` is "that was not a valid submission"; `fail(429)` is "too many".
- **Returning an object** without `fail()` means "that worked", and the page is re-rendered with
  that object in the `form` prop.

Note the two different kinds of failure. `emailError` and `consentError` belong to a field, so the
page can put the message next to the field and point the field's `aria-describedby` at it. `error`
belongs to the form as a whole — "too many signups from your network" is not the email field's
fault — so it is shown on its own.

Note also what the action does _not_ do: it does not decide what the error message says about an
invalid address, and it does not know anything about the rate limit. The module decides _what
happened_; the action decides _what to say_. That split is what makes both halves easy to change
on their own.

## 6. The form

The form is a component, `src/lib/components/WaitlistForm.svelte`, so that chapter 11 can put it on
the Up to Date page it builds out without copying it:

```svelte
<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';

	/**
	 * What the action sent back.
	 *
	 * The page hands its `form` prop straight to this component, so this is
	 * the shape the action returns: a success flag, or an error message and
	 * the address that was typed. The two field errors are separate, so the
	 * message can be attached to the field it is about.
	 */
	let {
		form
	}: {
		form: {
			success?: boolean;
			error?: string;
			email?: string;
			emailError?: string;
			consentError?: string;
		} | null;
	} = $props();
</script>

<form method="POST" class="mt-8 max-w-md">
	<div class="flex flex-col gap-2">
		<label for="waitlist-email" class="text-sm font-medium">Email address</label>

		<input
			id="waitlist-email"
			name="email"
			type="email"
			required
			autocomplete="email"
			placeholder="you@example.com"
			value={form?.email ?? ''}
			aria-invalid={form?.emailError ? 'true' : undefined}
			aria-describedby={form?.emailError ? 'waitlist-email-error' : undefined}
			class="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20"
		/>

		{#if form?.emailError}
			<p id="waitlist-email-error" role="alert" class="text-sm text-destructive">
				{form.emailError}
			</p>
		{/if}
	</div>

	<div class="mt-4 flex items-start gap-3">
		<input
			id="waitlist-consent"
			name="consent"
			type="checkbox"
			value="yes"
			required
			aria-invalid={form?.consentError ? 'true' : undefined}
			aria-describedby={form?.consentError ? 'waitlist-consent-error' : undefined}
			class="mt-1 size-4 shrink-0 accent-primary"
		/>

		<label for="waitlist-consent" class="text-sm text-muted-foreground">
			I agree to the
			<a href={resolve('/terms')} class="text-primary underline">Terms</a>
			and the
			<a href={resolve('/privacy')} class="text-primary underline">Privacy Policy</a>, and I would
			like one email from ASK when it is ready.
		</label>
	</div>

	{#if form?.consentError}
		<p id="waitlist-consent-error" role="alert" class="mt-2 text-sm text-destructive">
			{form.consentError}
		</p>
	{/if}

	<!--
		The honeypot.

		There is a second field in this form that people cannot see. It is
		hidden with `display: none`, which also takes it out of the tab order
		and out of the accessibility tree — so it is invisible to a person and
		to a screen reader, but a bot that fills in every field it finds will
		set it.

		Two more things make sure it stays that way:

		- The field is called `botdetect`, and not something like `company`,
			so that a browser offering to fill the form in for a person does
			not recognise it as a field worth filling in.
		- `aria-hidden` on the wrapper says the same thing to assistive
			technology that `display: none` says to the browser.

		`aria-description` is not one of the hiding mechanisms — nothing can
		announce a field that is not in the accessibility tree. It is a
		backstop for the case where a screen reader or a browser extension
		surfaces the field anyway: if that happens, it says what the field is
		for, so nobody fills it in.
	-->
	<div class="hidden" aria-hidden="true">
		<label for="waitlist-botdetect">Leave this field blank</label>
		<!--
			Svelte's list of ARIA attributes predates ARIA 1.3, so it does not
			know that `aria-description` is allowed on a text field.
		-->
		<!-- svelte-ignore a11y_role_supports_aria_props_implicit -->
		<input
			id="waitlist-botdetect"
			name="botdetect"
			type="text"
			autocomplete="off"
			tabindex="-1"
			aria-description="leave this field blank"
		/>
	</div>

	<div class="mt-4">
		<Button type="submit" size="lg">Join the waitlist</Button>
	</div>

	{#if form?.error}
		<p role="alert" class="mt-3 text-sm text-destructive">
			{form.error}
		</p>
	{/if}

	{#if form?.success}
		<p role="status" class="mt-3 text-sm text-muted-foreground">
			Thanks — you are on the list. We will email you to confirm your address, and once more when
			ASK is ready to try.
		</p>
	{/if}
</form>
```

One more thing before the page: Svelte's types do not know about `aria-description` yet. It is
part of ARIA 1.3, and the list of ARIA attributes in Svelte's types is older than that. Run
`npm run check` and it points straight at the field:

```text

src/lib/components/WaitlistForm.svelte:109:4
Error: Object literal may only specify known properties, and '"aria-description"' does not exist in type 'HTMLProps<"input", HTMLAttributes<any>>'. (ts)
			tabindex="-1"
			aria-description="leave this field blank"
		/>

```

(The path is shown relative to the project here; `svelte-check` prints the absolute one.)

The check ends with `svelte-check found 1 error and 0 warnings in 1 file`. Svelte lets you add
to its own types. Replace `src/app.d.ts` with this:

```ts
// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	/**
	 * `aria-description` is part of ARIA 1.3, and the list of ARIA attributes
	 * in Svelte's types predates it. The attribute is still the right one for
	 * the honeypot field on the waitlist form, so we add it here.
	 */
	namespace svelteHTML {
		// The type parameter is part of Svelte's own interface, so it has to
		// be here even though this addition does not use it.
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		interface HTMLAttributes<T> {
			'aria-description'?: string | undefined | null;
		}
	}
}

export {};
```

The `namespace svelteHTML` block is the addition; the rest of the file was already there.

Points worth noticing:

- **`<form method="POST">` posts to the page it is on**, which is where the action lives. There is
  no `action` attribute and no JavaScript involved: the form works with scripting turned off, and
  the browser shows the answer as an ordinary page load. A later chapter can add the fancy version.
- **The label is a real `<label>` with a `for`**, so clicking it puts the cursor in the field and a
  screen reader announces the field's name.
- **`type="email"` and `required`** make the browser check the address before it sends anything.
  That is a convenience, not a guarantee — the server checks again, because the server cannot trust
  the browser.
- **The agreement box is not ticked to begin with.** A box that is already ticked is not agreement,
  it is a dark pattern. It starts empty and the person has to tick it.
- **The label links to the documents.** `resolve('/terms')` and `resolve('/privacy')` are SvelteKit's
  way of writing a link that keeps working if the site is ever mounted under a sub-path. The links
  are inside the `<label>`, which is allowed: the HTML rules say a label does nothing when the click
  lands on an interactive element inside it, so clicking **Terms** opens the terms and does not
  tick the box.
- **`aria-invalid`** tells assistive technology that the field is in an error state, and
  **`aria-describedby`** points at the message that explains why. Both only appear when there is an
  error, so they do not shout at a form that is fine.
- **`role="alert"`** on the error message makes a screen reader announce it as soon as it appears.
  **`role="status"`** on the success message announces it too, but politely — it does not interrupt.
- **The value is echoed back.** `value={form?.email ?? ''}` puts back what the person typed when the
  server refused it, so they do not have to type it again. On success there is no `email` in the
  answer, so the field comes back empty — and so does the box.
- **The honeypot is hidden two ways, with a third as a backstop.** `display: none` takes it out
  of the page and out of the tab order, and `aria-hidden` says the same to assistive technology
  that is reading the page. The field is called `botdetect` — not `company` — so that a browser
  offering to fill the form in for a person does not recognise it as a field worth filling in.
  `aria-description` is not a hiding mechanism at all: nothing can announce a field that is not in
  the accessibility tree. It covers the case where something surfaces the field anyway, and says
  what the field is for so that nobody fills it in.

## 7. The page

The page itself is small. Replace `src/routes/up-to-date/+page.svelte` with this — it takes the
`form` prop and hands it to the component:

```svelte
<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import WaitlistForm from '#lib/components/WaitlistForm.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<Seo
	title="Up to Date"
	description="The latest news about ASK, the accessible survey kit."
	path="/up-to-date"
/>

<h1>Up to Date</h1>

<p class="mt-4 text-muted-foreground">
	Join the waitlist and we will email you to confirm your address, and once more when ASK is ready
	to try. No newsletters, no drip campaigns, and your address is never sold or shared.
</p>

<WaitlistForm {form} />
```

`PageProps` is a type SvelteKit generates for every route. It says what the page receives: the
params, the data from the load function, and the `form` — which is `null` until an action has run.

### Why this page is not prerendered

Every other page on this site is a static file, built once and served from the edge — with the
exception of the 404 page, which is also server-rendered. This one cannot be static, because it
has a form action — and the build will tell you so if you try. Add this line to
`src/routes/up-to-date/+page.server.ts`:

```ts
export const prerender = true;
```

and run `npm run build`. The build fails (the terminal colours are taken out here):

```text

SvelteKit error: prerender_actions
Cannot prerender pages with actions
https://svelte.dev/e/kit/prerender_actions
500 GET /up-to-date
prerender_http_error
Failed to prerender `/up-to-date`
https://svelte.dev/e/kit/prerender_http_error
To suppress or handle this error, implement `handleHttpError` in https://svelte.dev/docs/kit/@sveltejs-kit-vite#prerender

```

The build ends with:

```text
error during build:
[Error: Prerendering failed]
```

That makes sense: a prerendered page is a file on disk, and there is no server behind it to run
the action. Delete the line again before you go on.

## 8. Cross-site request forgery

There is one attack on this form that has nothing to do with what is in it. A page on another site
can put our form on its own page — invisible, or under a layer of text — and when somebody visits
that page, their browser posts our form to us. The visitor never sees it happen.

That is **cross-site request forgery**, and it is worth understanding before defending against it,
because the defence is not obvious.

One thing to be clear about first: this form has no session. It never asks anybody to log in, and
it never reads a cookie to decide what to do. So a forged request does not borrow any authority
from the visitor — the attacker could send the very same POST from their own server. What the
forged request does is make the **visitor's** browser send a signup the visitor never meant to
send. That puts a row on the waitlist that nobody actually agreed to, and it spends the visitor's
IP address on their share of the rate limit.

### What SvelteKit already does

SvelteKit checks where a form post came from. In a production build, a POST, PUT, PATCH or DELETE
whose body is a form — `application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain` or
SvelteKit's own `application/x-sveltekit-formdata` — or one with no content type at all, whose
`Origin` header is not our own origin, is refused with a 403 before the action runs at all.

That is a good defence, and there is no switch to turn it off: `csrf.checkOrigin` no longer
exists — it was removed in favour of `csrf.trustedOrigins` — so the check runs in every production
build, and the only knob is the list of origins you let through. Two things about it are worth
knowing:

- **It only runs in a production build.** In `npm run dev` — where you are right now — there is no
  check at all. You can read it in the source: `respond.js` in the SvelteKit runtime puts the whole
  check inside `if (!__SVELTEKIT_DEV__)`.
- **It trusts one header, and it fails closed.** `Origin` is set by the browser, and a page cannot
  forge it, which is what makes it useful. A request with no `Origin` header at all is treated as
  one that came from somewhere else and refused — so a proxy that strips the header does not open
  a hole, it breaks the form. The way to genuinely widen the check is `csrf.trustedOrigins`, which
  names the other origins that are allowed through.

### What we decided not to add

The obvious answer to "how do I defend the form myself?" is a token: a hidden field the server
issues and checks, the synchronizer pattern. We considered that, and we decided not to build it
here. SvelteKit's origin check is already in front of the action, and chapter 10 adds a stronger
second line of defence: the confirmation link goes to the address that was signed up, so a forged
request can insert a pending row but can never confirm one — only the person who owns the address
can do that. A token of our own would be a third lock on a door that already has two.

### Verifying the protection

Because the check only runs in a production build, the way to see it is to run the production build
and serve it: `npm run build` and then `npm run preview`. Start the preview server, and post the
form by hand with `curl`:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:4173/up-to-date \
  -H "Accept: text/html" \
  -H "Origin: http://localhost:4173" \
  -d "email=reader@example.com&consent=yes"
```

```text
status=200
```

A request with no `Origin` header at all is treated as one that came from somewhere else, and is
refused:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:4173/up-to-date \
  -H "Accept: text/html" \
  -d "email=reader@example.com&consent=yes"
```

```text
status=403
```

A 200 means the request was accepted, so that address really is on the waitlist now — the request
did everything a request from another site would have done, and the only reason it was allowed is
that it carried our own `Origin`. Delete it again, so the next section starts from a clean table:

```sh
npm run db:query -- "DELETE FROM waitlist_signups WHERE email = 'reader@example.com'"
```

## 9. Try it

Start the dev server:

```sh
npm run dev
```

Open <http://localhost:5173/up-to-date>, type an address, tick the box, and press **Join the
waitlist**. The page answers:

> Thanks — you are on the list. We will email you to confirm your address, and once more when ASK
> is ready to try.

Now look in the database. Chapter 08's `db:query` script is the easiest way:

```sh
npm run db:query -- "SELECT email, status, consented_at FROM waitlist_signups"
```

```text
[
  {
    "results": [
      {
        "email": "sam@example.com",
        "status": "pending",
        "consented_at": "2026-11-18T10:34:38.384Z"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

The address is lower-cased, the status is `pending` (chapter 10 changes that), and `consented_at`
says when the box was ticked — in the format chapter 08 settled on.

### Signing up twice

Submit the same address again, with the box ticked again. The page says the same thing, and there
is still exactly one row: the second signup updated the row the first one created.

### The agreement

The browser will not let you submit the form with the box empty — that is what `required` does. To
see what the _server_ does, post to the form yourself:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/up-to-date \
  -H "Accept: text/html" \
  -d "email=reader@example.com"
```

```text
status=400
```

No new row was added — the count is the one from the signup at the top of this section:

```sh
npm run db:query -- "SELECT COUNT(*) AS count FROM waitlist_signups"
```

```text
[
  {
    "results": [
      {
        "count": 1
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

The same command with `&consent=yes` in the `-d` argument is what a ticked box looks like on the
wire.

### The error message

The browser will not even let you submit an address that is not an address — `type="email"` catches
it first. To see what the _server_ does with a bad address, post it with the box ticked:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/up-to-date \
  -H "Accept: text/html" \
  -d "email=not-an-address&consent=yes"
```

```text
status=400
```

The page shows "That does not look like an email address.", the field is marked as invalid, and what
you typed is still in the field.

### The honeypot

The same trick posts the `botdetect` field with a value. The answer is a success, but
nothing is stored:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/up-to-date \
  -H "Accept: text/html" \
  -d "email=bot@example.com&consent=yes&botdetect=Acme+Ltd"
```

```text
status=200
```

Check that the bot is not on the list — the count has not moved:

```sh
npm run db:query -- "SELECT COUNT(*) AS count FROM waitlist_signups"
```

```text
[
  {
    "results": [
      {
        "count": 1
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

### The rate limit

Six attempts in an hour from the same client address is one too many. The first five go through;
the sixth is refused with a 429 and the message "Too many signups from your network. Try again
later."

Note what the limit is counting: attempts, not signups, and client addresses, not people. Signing
up twice with the same email address is two attempts, and five people behind the same office
router share one budget of five.

To see it, clear the log first — you have made a few attempts by now, and the count starts
from zero:

```sh
npm run db:query -- "DELETE FROM request_log"
```

The log is a record of attempts, not a list of signups, so clearing it is safe: it only resets the
rate limit.

Now submit the form six times in a row. The first five go through; the sixth is refused.

Clear the log once more before you go on, or the signup in the checkpoint below is the seventh
attempt of the hour and is refused with a 429:

```sh
npm run db:query -- "DELETE FROM request_log"
```

## 10. Update the status tables

This chapter is done, so the status table in `README.md` changes. Find this row:

```text
| 09      | Waitlist form                                                     | planned |
```

and replace it with:

```text
| 09      | [Waitlist form](docs/09-waitlist-form.md)                         | done    |
```

In `docs/README.md`, the chapter table already lists chapter 09 — it needs the link, and a description
that mentions the agreement. Replace:

```text
| 09  | Waitlist form                                                | Signup form with validation and rate limiting                                      |
```

with:

```text
| 09  | [Waitlist form](09-waitlist-form.md)                         | Signup form with validation, rate limiting and consent                             |
```

Then update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 09–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 10–15 are not written yet. Each one will land here as a commit.
```

The list of conventions at the bottom of `docs/README.md` gains one line. After
`- Commands are shown in full and are safe to copy.` add:

```text
- **Each chapter's own file is committed with the chapter.** `docs/NN-*.md` is part of the commit the
  chapter asks for at the end.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 11. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. With the dev server from section 9 still running, sign up once more in the
browser and look at that row:

```sh
npm run db:query -- "SELECT email, status, consented_at FROM waitlist_signups WHERE email = 'sam@example.com'"
```

```text
[
  {
    "results": [
      {
        "email": "sam@example.com",
        "status": "pending",
        "consented_at": "2026-11-18T15:41:12.905Z"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

The address you signed up with is there, with a `pending` status and the moment you ticked the
box.

## 12. Commit

```sh
git add -A
git commit -m "feat: add the waitlist form"
```

That is the end of chapter 09. Next: chapter 10 — Double opt-in.
