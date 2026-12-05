# Chapter 10 — Double opt-in

**What you will build:** the confirmation. An email with a link in it, a page that turns that link
into a confirmed signup, and a rule that says an address is not on the list until somebody proves
they own the mailbox.

**Time:** about an hour.

> This chapter assumes chapter 09 is done, including `npm run db:migrate` and `npm run db:seed`.

---

## 1. The brief

Chapter 09 made a form that writes a row. The row says somebody asked to be on the waitlist. It
does not say that the person who asked owns the address they typed.

That gap is the whole point of this chapter.

Somebody else can type your address. A bot can type ten thousand addresses. A company can type a
list of addresses it bought from a stranger. If the address is on the list the moment the form is
posted, all of that ends up in your inbox later.

**Double opt-in** is the fix, and it has two halves:

1. the signup is **pending** — the address is stored, but nothing is sent to it;
2. the site sends one email with a link, and the address becomes **confirmed** only when the
   person presses the button on the page that link opens.

Nobody can be signed up to your list by somebody else, because the confirmation has to come from the
mailbox itself. It is the same reason a password reset asks for a link and not the old password:
the proof comes from the channel the person controls.

The schema from chapter 08 is already ready for this. It has the three columns we need:

| Column             | What it holds                                       |
| ------------------ | --------------------------------------------------- |
| `status`           | `pending` or `confirmed`                            |
| `token_hash`       | the hash of the confirmation token, never the token |
| `token_expires_at` | when the token stops working                        |

and `confirmed_at` for the moment the button was pressed.

Three decisions shape the rest of the chapter.

**The waitlist table keeps a hash, not the token.** The link carries a token; the row carries a
hash of it. A hash cannot be turned back into the token that matches it, so the rows in
`waitlist_signups` cannot be used to confirm anybody's signup. The token itself is written down in
exactly one place: the outbox row that holds the email we send — and that row is what a mail
provider will send.

**The link does not confirm anything by itself.** It opens a page with a button. That is not
fussiness: mail providers and security software open links to check whether they are dangerous, and
a page that confirmed the address on a `GET` would confirm it for them, without the person ever
clicking. A `GET` is what the browser sends when you open a page; a `POST` is what a form sends when
you press a button. Only the `POST` — which only a person pressing a button does — confirms.

**We still have no mail provider**, so "sending an email" means writing the email into a table. That
is not a toy: it is the **outbox** pattern, and it is what chapter 17 uses when a real provider is
wired up.

## 2. The migration

Create `migrations/0003_email_outbox.sql`:

```sql
-- The outbox: every email the site wants to send.
--
-- We do not have a mail provider yet, so the confirmation email is written
-- to this table instead of being sent. That gives us two things:
--
-- 1. the email is on the record, so the tutorial can read the confirmation
--    link out of the database and click it;
-- 2. the sending of the email is a separate step from the writing of it,
--    which is the shape chapter 17 uses when a real provider is wired up.
--
-- A new migration, not an edit to an old one: migrations are a history.
CREATE TABLE email_outbox (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	recipient TEXT NOT NULL,
	subject TEXT NOT NULL,
	body TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
		CHECK (created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at)),
	-- When the email was actually handed over to the mail provider. NULL
	-- means it is still waiting to be sent.
	sent_at TEXT
		CHECK (sent_at IS strftime('%Y-%m-%dT%H:%M:%fZ', sent_at))
);

CREATE INDEX email_outbox_recipient_idx ON email_outbox (recipient, created_at DESC);
```

Two notes on the table:

- `sent_at` is `NULL` until a provider has the email. Right now nothing sets it, and that is
  correct: the email has not been sent, only written.
- the index is on `(recipient, created_at DESC)` because the question we ask most often is "what
  did we send to this address, newest first" — which is exactly what you ask when somebody says
  they never got the confirmation.

Apply it:

```sh
npm run db:migrate
```

```text
Migrations to be applied:
┌───────────────────────┐
│ name                  │
├───────────────────────┤
│ 0003_email_outbox.sql │
└───────────────────────┘
? About to apply 1 migration(s)
Your database may not be available to serve requests during the migration, continue?
🤖 Using fallback value in non-interactive context: yes
🌀 Executing on local database get-ask (00000000-0000-0000-0000-000000000000) from .wrangler/state/v3/d1:
🌀 To execute on your remote database, add a --remote flag to your wrangler command.
🚣 3 commands executed successfully.
┌───────────────────────┬────────┐
│ name                  │ status │
├───────────────────────┼────────┤
│ 0003_email_outbox.sql │ ✅     │
└───────────────────────┴────────┘
```

## 3. Tokens

Create `src/lib/server/tokens.ts`:

```ts
/**
 * Confirmation tokens.
 *
 * A token is the secret half of a confirmation link: the part that proves
 * "this person asked to be on the list and this is their address".
 *
 * Two rules, and the second one matters most:
 *
 * 1. A token has to be unguessable. It is 32 random bytes — 2^256
 *    possibilities, more than the number of atoms in a galaxy, and far more
 *    than anybody could try — and it comes from the crypto module, not from
 *    `Math.random()`.
 * 2. A token is not stored in the waitlist table. That table keeps a *hash*
 *    of the token, so somebody who reads it cannot confirm anybody else's
 *    signup. The token itself only exists in the email we send — and in the
 *    outbox row that email sits in until a provider has sent it.
 *
 * The hash is SHA-256, without a salt, and that is on purpose here. A salt
 * protects a secret that people choose: two people with the same password
 * must not get the same hash, and a table of precomputed hashes must not
 * apply. A token is random, so two tokens never collide and there is nothing
 * to brute-force — a salt would add nothing.
 */

/** How many random bytes a token has. 32 bytes is 256 bits. */
const TOKEN_BYTES = 32;

/**
 * Make a new token.
 *
 * `crypto.getRandomValues()` fills an array with random bytes from the
 * platform's random number generator. It is available in the browser, in
 * Node and in Workers, so the same code works everywhere.
 */
export function createToken(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));

	/*
	 * Base64 turns bytes into text, because random bytes are not printable
	 * characters and most of them are not safe in a URL. The URL-safe variant
	 * uses `-` and `_` instead of `+` and `/`, and no `=` padding, so the
	 * token can go in a query string untouched.
	 */
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');
}

/**
 * The hash of a token — the value that goes in the database.
 *
 * The same token always gives the same hash, so the row can be found with
 * `WHERE token_hash = ?`, and nobody can get the token back out of the hash.
 */
export async function hashToken(token: string): Promise<string> {
	const bytes = new TextEncoder().encode(token);
	const digest = await crypto.subtle.digest('SHA-256', bytes);

	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
```

Three things to notice.

- `crypto.getRandomValues()` is the platform's random number generator. It is available in the
  browser, in Node and in Workers, so the same code works everywhere — and it is not
  `Math.random()`, which is not built for secrets.
- The token is base64-**url**-safe: `-` and `_` instead of `+` and `/`, and no `=` padding. A token
  that needed escaping would be a token somebody got wrong in a URL.
- The hash is the same shape as the IP hash in chapter 09, but it is not the same function: this
  one has no salt. A salt protects a secret that people choose — two people with the same password
  must not get the same hash. A token is random, so two tokens never collide and a salt would add
  nothing.

## 4. Sending email

Create `src/lib/server/mail.ts`:

```ts
/**
 * Sending email.
 *
 * There is no mail provider yet, so "sending" means writing the email into
 * the `email_outbox` table. Chapter 17 replaces the body of `sendMail()` with
 * a call to a real provider and nothing else has to change.
 *
 * The split matters: everything that *decides* to send an email only calls
 * `sendMail()`, so the decision and the delivery can be tested separately.
 */
import { db } from '#lib/server/db.js';

/** An email on its way out. */
export type Mail = {
	/** The address it goes to. */
	to: string;
	/** The subject line. */
	subject: string;
	/** The body, as plain text. */
	body: string;
};

/**
 * Put an email in the outbox.
 *
 * The row is the record of what we said to somebody, and in the tutorial it
 * is also how the confirmation link gets from the code to the reader.
 */
export async function sendMail(mail: Mail): Promise<void> {
	await db()
		.prepare(`INSERT INTO email_outbox (recipient, subject, body) VALUES (?, ?, ?)`)
		.bind(mail.to, mail.subject, mail.body)
		.run();
}
```

That is the whole module. Everything that sends email goes through it, so chapter 17 has exactly
one function to replace.

One thing to be clear about: the outbox row keeps the **whole body**, so it keeps the token in
plain text until a provider has sent the email. That is the one place the token exists outside the
reader's inbox — and it is why the outbox is a table we will clear, not a table we keep forever.

## 5. Issuing the token

The signup in `src/lib/server/waitlist.ts` grows three steps: check whether the address is already
confirmed, issue a token, and write the email.

First the imports and the new constants. At the top of the file:

```ts
import { z } from 'zod';
import { db } from '#lib/server/db.js';
import { sendMail } from '#lib/server/mail.js';
import { createToken, hashToken } from '#lib/server/tokens.js';
```

Next to `WINDOW_MINUTES`:

```ts
/**
 * How long a confirmation link works, in hours.
 *
 * A confirmation link is a one-time key to an account. It travels through
 * inboxes that nobody reads carefully, so it is short-lived: 48 hours is
 * long enough for somebody who signed up to click the link, and short enough
 * that a link found in a compromised mailbox is useless a day later.
 */
const TOKEN_TTL_HOURS = 48;
```

Then the types. The signup now answers with a status, and it needs to know where the site is running:

```ts
/** The ways a signup can fail. */
export type SignUpFailure = 'invalid' | 'no_consent' | 'rate_limited';

/** What happened to a signup. */
export type SignUpStatus = 'pending' | 'confirmed';

export type SignUpResult =
	{ ok: true; status: SignUpStatus } | { ok: false; reason: SignUpFailure };

/** What a signup needs. */
export type SignUpInput = {
	/** The email address that was typed. */
	email: string;
	/** The IP address the request came from. */
	clientAddress: string;
	/** Whether the person agreed to the terms. */
	consent: boolean;
	/**
	 * The origin the site is running on.
	 *
	 * The confirmation link is built from this, so in development the link
	 * points at `localhost:5173` and in production at the real domain.
	 */
	origin: string;
};
```

The **origin** is the scheme and the host the site answers on — `http://localhost:5173` in
development. It is not the email address and not the client address from chapter 09; it is where
the site itself lives.

And `signUp()` takes the origin:

```ts
export async function signUp({
	email,
	clientAddress,
	consent,
	origin
}: SignUpInput): Promise<SignUpResult> {
```

Now the body. After the rate limit and before the upsert, we ask whether this address is already
confirmed:

<!-- prettier-ignore -->
```ts
	/*
	 * Has this address confirmed before?
	 *
	 * A confirmed address is a different case from a new one: the person has
	 * already proved they own the mailbox, so there is nothing to confirm
	 * again. We record the new agreement and stop there — no second
	 * confirmation email, and the status stays `confirmed`.
	 */
	const existing = await db()
		.prepare(`SELECT id, status FROM waitlist_signups WHERE email = ?`)
		.bind(parsed.data)
		.first<{ id: number; status: SignUpStatus }>();

	if (existing?.status === 'confirmed') {
		await db()
			.prepare(
				`UPDATE waitlist_signups
				 SET ip_hash = ?, consented_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
				 WHERE id = ?`
			)
			.bind(ipHash, existing.id)
			.run();

		await db()
			.prepare(`INSERT INTO audit_log (event, detail) VALUES (?, ?)`)
			.bind('waitlist.signup', parsed.data)
			.run();

		return { ok: true, status: 'confirmed' };
	}
```

Then the token, and the upsert that stores its hash:

<!-- prettier-ignore -->
```ts
	/*
	 * The confirmation token.
	 *
	 * The token goes in the link we send by email; the hash goes in the
	 * waitlist table. The hashes cannot be turned back into tokens, so they
	 * cannot be used to confirm anybody's signup. The token itself is written
	 * down in exactly one place — the outbox row with the email in it — and
	 * that row is what a mail provider will send.
	 */
	const token = createToken();
	const tokenHash = await hashToken(token);

	/*
	 * The upsert.
	 *
	 * `ON CONFLICT(email)` is what makes signing up twice idempotent: instead
	 * of failing on the unique constraint, the existing row is updated. Only
	 * `ip_hash`, `consented_at` and the token are touched — the status and the
	 * original `created_at` stay as they were, so a second signup cannot undo
	 * a confirmation.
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
			`INSERT INTO waitlist_signups (email, ip_hash, consented_at, token_hash, token_expires_at)
			 VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?))
			 ON CONFLICT(email) DO UPDATE SET
				ip_hash = excluded.ip_hash,
				consented_at = excluded.consented_at,
				token_hash = excluded.token_hash,
				token_expires_at = excluded.token_expires_at`
		)
		.bind(parsed.data, ipHash, tokenHash, `+${TOKEN_TTL_HOURS} hours`)
		.run();
```

The expiry is written by the database, with `strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+48 hours')`.
Two reasons: the database clock is the same clock that wrote `created_at`, and the format is the one
the `CHECK` constraint on the column demands.

And finally the email:

```ts
	await db()
		.prepare(`INSERT INTO audit_log (event, detail) VALUES (?, ?)`)
		.bind('waitlist.signup', parsed.data)
		.run();

	/*
	 * The confirmation email.
	 *
	 * Double opt-in means the address is not on the list until the person
	 * proves they own the mailbox. Until then the row says `pending`, and
	 * this email is the only thing that can move it to `confirmed`.
	 *
	 * The link is built from the origin the request came in on, so it points
	 * at the dev server in development and at the real site in production.
	 *
	 * The email says "press the button" and not "open the link", because the
	 * link only opens the page. A page that confirmed on a GET would confirm
	 * for the link scanners in everybody's inbox.
	 */
	const link = new URL('/confirm', origin);
	link.searchParams.set('token', token);

	await sendMail({
		to: parsed.data,
		subject: 'Confirm your ASK waitlist signup',
		body: [
			'Hello,',
			'',
			'You asked to join the ASK waitlist. Confirm your address by opening this link and',
			'pressing the button on the page:',
			'',
			link.toString(),
			'',
			`The button works for ${TOKEN_TTL_HOURS} hours.`,
			'',
			'If you did not ask to join the waitlist, ignore this email. Nothing happens until you',
			'press the button, and your address is never used.',
			'',
			'— ASK'
		].join('\n')
	});

	return { ok: true, status: 'pending' };
}
```

`link.searchParams.set()` does the escaping for you, so the token cannot break out of the query
string.

## 6. Confirming

The other half of the module. Add it to the bottom of `src/lib/server/waitlist.ts`:

```ts
/** The ways a confirmation can fail. */
export type ConfirmFailure = 'missing' | 'invalid' | 'expired';

export type ConfirmResult =
	{ ok: true; alreadyConfirmed: boolean } | { ok: false; reason: ConfirmFailure };

/**
 * Confirm a signup with the token from the email link.
 *
 * The token is looked up by its hash, so the database never sees the token
 * itself. The lookup is the whole security check: no token, no confirmation.
 */
export async function confirmWithToken(token: string): Promise<ConfirmResult> {
	const trimmed = token.trim();

	if (trimmed === '') {
		return { ok: false, reason: 'missing' };
	}

	const tokenHash = await hashToken(trimmed);

	const row = await db()
		.prepare(
			`SELECT id, email, status, token_expires_at FROM waitlist_signups WHERE token_hash = ?`
		)
		.bind(tokenHash)
		.first<{ id: number; email: string; status: SignUpStatus; token_expires_at: string | null }>();

	// No row means the token is not one of ours, or it was replaced by a newer one.
	if (!row) {
		return { ok: false, reason: 'invalid' };
	}

	// Clicking the same link twice is not a failure, it is a repeat.
	if (row.status === 'confirmed') {
		return { ok: true, alreadyConfirmed: true };
	}

	/*
	 * The expiry.
	 *
	 * The timestamps are ISO 8601 strings in UTC with the same shape every
	 * time, so comparing them as text gives the right answer — no date
	 * parsing, and no timezone to get wrong.
	 */
	const now = new Date().toISOString();

	if (!row.token_expires_at || row.token_expires_at <= now) {
		await db()
			.prepare(`INSERT INTO audit_log (event, detail) VALUES (?, ?)`)
			.bind('waitlist.confirm_expired', row.email)
			.run();

		return { ok: false, reason: 'expired' };
	}

	await db()
		.prepare(
			`UPDATE waitlist_signups
			 SET status = 'confirmed',
			 confirmed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
			 token_expires_at = NULL
			 WHERE id = ?`
		)
		.bind(row.id)
		.run();

	await db()
		.prepare(`INSERT INTO audit_log (event, detail) VALUES (?, ?)`)
		.bind('waitlist.confirmed', row.email)
		.run();

	return { ok: true, alreadyConfirmed: false };
}
```

Three failures and two successes:

| Situation                                    | Answer             |
| -------------------------------------------- | ------------------ |
| no token in the link                         | `missing`          |
| a token we do not know                       | `invalid`          |
| a token older than 48 hours                  | `expired`          |
| a token for a row that is already confirmed  | `alreadyConfirmed` |
| a token for a pending row that is still good | `confirmed`        |

The order of the checks matters. The status is read **before** the expiry, so a token for an
address that was confirmed yesterday says "already confirmed" even if the token has expired since.

The token is not deleted when it works — `token_expires_at` is set to `NULL` instead, so the row is
still found and a second press can say "you already confirmed" rather than "this link is broken".
Nobody can use the token twice, because the status is already `confirmed`.

## 7. The form action

The action in `src/routes/up-to-date/+page.server.ts` has to pass the origin in, and it has to
answer differently for a new signup and for an address that is already confirmed.

```ts
export const actions: Actions = {
	default: async ({ request, getClientAddress, url }) => {
```

<!-- prettier-ignore -->
```ts
		// The IP address the request came from. The module hashes it.
		const clientAddress = getClientAddress();

		const result = await signUp({
			email,
			clientAddress,
			consent,
			// The confirmation link points at the origin the request came in on.
			origin: url.origin
		});
```

```ts
		if (result.status === 'confirmed') {
			return { success: true, alreadyConfirmed: true };
		}

		return { success: true };
	}
};
```

`url.origin` is the scheme and the host the request came in on: `http://localhost:5173` in
development, and the real domain in production. The confirmation link is built from it, so the link
in the email always points back at the site that sent it.

## 8. The confirmation page

Create `src/routes/confirm/+page.server.ts`:

```ts
import { fail } from '@sveltejs/kit';
import { confirmWithToken } from '#lib/server/waitlist.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * The confirmation page.
 *
 * The link in the email brings somebody here. The page does not confirm
 * anything on its own: it shows a button, and the button posts the token
 * back to this route.
 *
 * That is deliberate. Mail providers and security software open links to
 * check whether they are dangerous, and a page that confirmed the address on
 * a GET would confirm it for them — without the person ever clicking. Only a
 * POST, which only a person pressing a button does, confirms.
 */
export const load: PageServerLoad = async ({ url }) => {
	// The token travels in the query string, because that is what a link in an
	// email can carry.
	const token = url.searchParams.get('token') ?? '';

	return { token };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const token = String(data.get('token') ?? '');

		const result = await confirmWithToken(token);

		if (!result.ok) {
			if (result.reason === 'missing') {
				return fail(400, { error: 'This link is missing its token.', token });
			}

			if (result.reason === 'expired') {
				return fail(410, {
					error: 'This link has expired. Sign up again and we will send a new one.',
					token
				});
			}

			return fail(404, { error: 'This link is not valid any more.', token });
		}

		return { confirmed: true, alreadyConfirmed: result.alreadyConfirmed };
	}
};
```

The `load` function only reads the token. It does not confirm anything — that happens in the
action, and the action only runs on a `POST`.

The status codes are the honest ones: `404` for a token we do not know, `410` for one that expired
(gone, and it is not coming back), and `400` for a `POST` that arrives without a token. A link
without a token is a `GET`, and that renders the page with "This link is missing its token." and
a `200` — there is nothing to confirm, so there is nothing wrong.

Now the page itself. Create `src/routes/confirm/+page.svelte`:

```svelte
<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<!--
	A confirmation page has nothing to offer a search engine, and the token in
	the address should not be indexed either.
-->
<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<Seo
	title="Confirm your address"
	description="Confirm the email address you used to join the ASK waitlist."
	path="/confirm"
/>

<article class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Confirm your address</h1>

	{#if form?.confirmed}
		<p role="status" class="mt-4 text-lg text-muted-foreground">
			{#if form.alreadyConfirmed}
				That address was already confirmed — nothing else to do. We will email you once when ASK is
				ready to try.
			{:else}
				Your address is confirmed. You are on the ASK waitlist, and we will email you once when ASK
				is ready to try.
			{/if}
		</p>
	{:else if form?.error}
		<p role="alert" class="mt-4 text-lg text-destructive">
			{form.error}
		</p>

		<p class="mt-4 text-muted-foreground">
			<a href={resolve('/up-to-date')} class="text-primary underline">Join the waitlist</a> to get a new
			link.
		</p>
	{:else if data.token === ''}
		<p role="alert" class="mt-4 text-lg text-destructive">
			This link is missing its token. Open the link from the email again.
		</p>
	{:else}
		<p class="mt-4 text-lg text-muted-foreground">
			You asked to join the ASK waitlist with this address. Press the button to confirm it.
		</p>

		<form method="POST" use:enhance class="mt-8">
			<input type="hidden" name="token" value={data.token} />

			<Button type="submit" size="lg">Confirm my address</Button>
		</form>

		<p class="mt-4 text-sm text-muted-foreground">
			If you did not ask to join the waitlist, close this page. Nothing happens until you press the
			button.
		</p>
	{/if}
</article>
```

Three details worth stealing:

- `use:enhance` on the form. Without it, pressing the button reloads the whole page, and a message
  that was already in the page is not announced again. With it, the page updates in place, and the
  message is added to the page after it has loaded — which is what makes `role="status"` read the
  message out.
- `role="status"` on the message that appears after the button, and `role="alert"` on the errors. The
  first is a status: it is read out when it arrives. The second is an error: it is read out at
  once. Chapter 13 goes through the rest of the accessibility work.
- `noindex, nofollow` in the head. A confirmation page is not for search engines, and the token in
  the address should not end up in an index.

The page is not in the sitemap — `src/routes/sitemap.xml/+server.ts` lists the pages one by one, and
`/confirm` is not one of them.

## 9. The words on the pages

Double opt-in changes what the site promises, so the words have to change with it.

In `src/lib/components/WaitlistForm.svelte`, the success message becomes:

<!-- prettier-ignore -->
```svelte
	{#if form?.success}
		<p role="status" class="mt-3 text-sm text-muted-foreground">
			{#if form.alreadyConfirmed}
				You are already on the list, and this address is confirmed. We will email you once when ASK
				is ready to try.
			{:else}
				Almost there — check your email. We sent you a link to confirm your address, and nothing
				happens until you press the button on that page. The button works for 48 hours.
			{/if}
		</p>
	{/if}
```

The `form` prop type grows a field to match:

```ts
		form: {
			success?: boolean;
			alreadyConfirmed?: boolean;
			error?: string;
			email?: string;
			emailError?: string;
			consentError?: string;
		} | null;
```

The consent label has to match as well — the site now sends two emails, so it says so:

<!-- prettier-ignore -->
```svelte
		<label for="waitlist-consent" class="text-sm text-muted-foreground">
			I agree to the
			<a href={resolve('/terms')} class="text-primary underline">Terms</a>
			and the
			<a href={resolve('/privacy')} class="text-primary underline">Privacy Policy</a>, and I would
			like an email from ASK to confirm my address, and one when it is ready to try.
		</label>
```

In `src/routes/privacy/+page.svelte`, the "What we collect" section now says:

<!-- prettier-ignore -->
```svelte
		<p class="mt-4">
			If you join the waitlist, we store the email address you give us, the dates you joined, agreed
			and confirmed, and two hashes: one of the IP address the request came from, used to rate limit
			signups, and one of the confirmation link, so we can check it later. That is all. We do not
			set tracking cookies, and we do not run analytics.
		</p>
```

The list is the whole list. Chapter 09's version — "the email address you give us and the date you
joined. That is all." — was already wrong once the hash of the IP address and the date of the
agreement went in.

The "Why we collect it" section gains a paragraph and loses a promise it cannot keep:

<!-- prettier-ignore -->
```svelte
		<p class="mt-4">
			So we can tell you when ASK is ready. We send one email to confirm the address, one when the
			kit is available, and nothing else. Every email after the confirmation has a link to
			unsubscribe.
		</p>

		<p class="mt-4">
			The confirmation email is the only email we send before you confirm. If you never press the
			button on that page, we keep the address until the waitlist closes or you ask us to delete it,
			and we never use it — we do not send anything else, and we do not pass it on.
		</p>
```

Two changes to the old words: the confirmation email has no unsubscribe link — there is nothing to
unsubscribe from until somebody confirms — and we do not delete unconfirmed addresses by
themselves, so the policy cannot say we keep them "for a short while".

In `src/routes/terms/+page.svelte`, the "Joining the waitlist" section gains a paragraph:

```svelte
		</p>

		<p class="mt-4">
			We email you a link to confirm your address. You are on the list when you press the button on
			the page that link opens — until then we keep the address but do not use it, and we never send
			you anything else.
		</p>
```

and the "Leaving" section stops promising an unsubscribe link in an email that does not have one:

<!-- prettier-ignore -->
```svelte
		<p class="mt-4">
			Every email after you confirm has an unsubscribe link. You can also write to us and ask us to
			remove your address, and we will confirm when it is done.
		</p>
```

## 10. A test for the tokens

The tokens are worth a test, because "unguessable" and "the same token gives the same hash" are
properties you want to keep. Create `src/lib/server/tokens.spec.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createToken, hashToken } from './tokens';

describe('createToken', () => {
	it('makes a different token every time', () => {
		const tokens = new Set(Array.from({ length: 100 }, () => createToken()));

		expect(tokens.size).toBe(100);
	});

	it('only uses characters that are safe in a URL', () => {
		expect(createToken()).toMatch(/^[A-Za-z0-9_-]+$/);
	});

	it('is long enough to be unguessable', () => {
		// 32 random bytes, base64-encoded.
		expect(createToken().length).toBe(43);
	});
});

describe('hashToken', () => {
	it('gives the same hash for the same token', async () => {
		const token = createToken();

		expect(await hashToken(token)).toBe(await hashToken(token));
	});

	it('gives a different hash for a different token', async () => {
		expect(await hashToken(createToken())).not.toBe(await hashToken(createToken()));
	});

	it('does not contain the token', async () => {
		const token = createToken();

		expect(await hashToken(token)).not.toContain(token);
	});
});
```

`vite.config.ts` has two test projects. The **client** one runs the Svelte component tests in a
browser; the **server** one runs the plain `.spec.ts` files in Node. This file belongs to the
server project, so it runs without a browser. `npm test` runs both projects, so the Playwright
browser from chapter 00 still has to be installed:

```sh
npx playwright install chromium
npm test
```

## 11. Try it

Start the dev server if it is not running:

```sh
npm run dev
```

Every command below talks to the same local database as the dev server, so run them from the
project root.

Clear the rate limit, so the attempts in the previous chapters do not count:

```sh
npm run db:query -- "DELETE FROM request_log"
```

Sign up with a fresh address:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/up-to-date \
  -H "Accept: text/html" \
  -d "email=sam@example.com&consent=yes"
```

```text
status=200
```

The row is `pending`, and it has a token hash and an expiry:

```sh
npm run db:query -- "SELECT email, status, token_hash, token_expires_at FROM waitlist_signups WHERE email = 'sam@example.com'"
```

```text
[
  {
    "results": [
      {
        "email": "sam@example.com",
        "status": "pending",
        "token_hash": "30c0790142d62fb6933a9521b5efc40272ee1f8c25880f53a8fb9fef21ab335f",
        "token_expires_at": "2026-11-21T18:27:13.296Z"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

The email is in the outbox. The link is in the body:

```sh
npm run db:query -- "SELECT recipient, body FROM email_outbox"
```

```text
[
  {
    "results": [
      {
        "recipient": "sam@example.com",
        "body": "Hello,\n\nYou asked to join the ASK waitlist. Confirm your address by opening this link and\npressing the button on the page:\n\nhttp://localhost:5173/confirm?token=wFdsRK_NX9JldRWmlQfk75sWEhnKmdrhpM-G-oUWfLU\n\nThe button works for 48 hours.\n\nIf you did not ask to join the waitlist, ignore this email. Nothing happens until you\npress the button, and your address is never used.\n\n— ASK"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

The body is one line with `\n` in it, because that is how SQLite stores it. Copy the token out of
the link — everything between `token=` and the end of the link — and open the page:

```sh
curl -s "http://localhost:5173/confirm?token=wFdsRK_NX9JldRWmlQfk75sWEhnKmdrhpM-G-oUWfLU" | grep -o "Press the button to confirm it."
```

```text
Press the button to confirm it.
```

The page shows a button — and the row is still `pending`, because a `GET` does not confirm:

```sh
npm run db:query -- "SELECT status FROM waitlist_signups WHERE email = 'sam@example.com'"
```

```text
        "status": "pending",
```

Now press the button. From a terminal that is a `POST`:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/confirm \
  -H "Accept: text/html" \
  -d "token=wFdsRK_NX9JldRWmlQfk75sWEhnKmdrhpM-G-oUWfLU"
```

```text
status=200
```

And now the row is confirmed:

```sh
npm run db:query -- "SELECT email, status, confirmed_at, token_expires_at FROM waitlist_signups WHERE email = 'sam@example.com'"
```

```text
[
  {
    "results": [
      {
        "email": "sam@example.com",
        "status": "confirmed",
        "confirmed_at": "2026-11-19T18:27:26.496Z",
        "token_expires_at": null
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

### The edges

**A token we do not know.** Post a made-up token:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/confirm \
  -H "Accept: text/html" \
  -d "token=bogus-token"
```

```text
status=404
```

The page says "This link is not valid any more."

**The same link twice.** Post the good token again:

```sh
curl -s -X POST http://localhost:5173/confirm \
  -H "Accept: text/html" \
  -d "token=wFdsRK_NX9JldRWmlQfk75sWEhnKmdrhpM-G-oUWfLU" | grep -o "already confirmed[^<]*"
```

```text
already confirmed — nothing else to do. We will email you once when ASK is
```

`grep` works one line at a time, so it stops at the end of the line — the rest of the sentence is
on the next one.

**Signing up again with a confirmed address.** No second email is sent, and the status stays
`confirmed`:

```sh
npm run db:query -- "DELETE FROM request_log"
```

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/up-to-date \
  -H "Accept: text/html" \
  -d "email=sam@example.com&consent=yes"
```

```text
status=200
```

```sh
npm run db:query -- "SELECT COUNT(*) AS emails FROM email_outbox"
```

```text
        "emails": 1,
```

One email, not two. And the row is still confirmed:

```sh
npm run db:query -- "SELECT status FROM waitlist_signups WHERE email = 'sam@example.com'"
```

```text
        "status": "confirmed",
```

**An expired token.** The expiry is 48 hours, so waiting for it is not an option. And a confirmed
address never reaches the expiry check — the status is read first — so this needs an address that
is still pending. Sign up with a second one:

```sh
npm run db:query -- "DELETE FROM request_log"
```

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/up-to-date \
  -H "Accept: text/html" \
  -d "email=jo@example.com&consent=yes"
```

```text
status=200
```

Read that token out of the outbox — the newest row is the one for `jo@example.com`:

```sh
npm run db:query -- "SELECT body FROM email_outbox WHERE recipient = 'jo@example.com'"
```

```text
[
  {
    "results": [
      {
        "body": "Hello,\n\nYou asked to join the ASK waitlist. Confirm your address by opening this link and\npressing the button on the page:\n\nhttp://localhost:5173/confirm?token=Kd8pQw3rTn6Zx1LbVc0mYs9AfH2jE7uW5iRvNx4PqTa\n\nThe button works for 48 hours.\n\nIf you did not ask to join the waitlist, ignore this email. Nothing happens until you\npress the button, and your address is never used.\n\n— ASK"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

Move that row's expiry into the past, and post the token:

```sh
npm run db:query -- "UPDATE waitlist_signups SET token_expires_at = '2020-01-01T00:00:00.000Z' WHERE email = 'jo@example.com'"
```

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/confirm \
  -H "Accept: text/html" \
  -d "token=Kd8pQw3rTn6Zx1LbVc0mYs9AfH2jE7uW5iRvNx4PqTa"
```

```text
status=410
```

The page says "This link has expired. Sign up again and we will send a new one."

## 12. Update the status tables

This chapter is done, so the status tables change.

In `README.md`, find this row:

```text
| 10      | Double opt-in                                                     | planned |
```

and replace it with:

```text
| 10      | [Double opt-in](docs/10-double-opt-in.md)                         | done    |
```

In `docs/README.md`, replace:

```text
| 10  | Double opt-in                                                | Confirmation tokens and the `/confirm` route                                       |
```

with:

```text
| 10  | [Double opt-in](10-double-opt-in.md)                     | Confirmation tokens and the `/confirm` route                                       |
```

Then update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 10–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 11–15 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 13. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. With the dev server running, sign up once more with `jo@example.com` — it is the
address §11 left pending — and open the **newest** link for it in the outbox. The index on the
outbox puts the newest email first, so it is the first row of

```sh
npm run db:query -- "SELECT created_at, body FROM email_outbox WHERE recipient = 'jo@example.com'"
```

Signing up again issues a new token, so the older link no longer works. Press the button on the
newest link, and look at the row:

```sh
npm run db:query -- "SELECT email, status, confirmed_at FROM waitlist_signups WHERE email = 'jo@example.com'"
```

```text
[
  {
    "results": [
      {
        "email": "jo@example.com",
        "status": "confirmed",
        "confirmed_at": "2026-11-19T21:14:59.160Z"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

The address is there, with a `confirmed` status and the moment the button was pressed.

## 14. Commit

```sh
git add -A
git commit -m "feat: add double opt-in confirmation"
```

That is the end of chapter 10. Next: chapter 11 — Up to Date page.
