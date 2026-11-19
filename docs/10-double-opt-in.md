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
2. the site sends one email with a link, and the address becomes **confirmed** only when that link
   is opened.

Nobody can be signed up to your list by somebody else, because the confirmation has to come from the
mailbox itself. It is the same reason a password reset asks for a link and not the old password:
the proof comes from the channel the person controls.

The schema from chapter 08 is already ready for this. It has the three columns we need:

| Column             | What it holds                                       |
| ------------------ | --------------------------------------------------- |
| `status`           | `pending` or `confirmed`                            |
| `token_hash`       | the hash of the confirmation token, never the token |
| `token_expires_at` | when the token stops working                        |

and `confirmed_at` for the moment the link was opened.

Two decisions shape the rest of the chapter.

**The token is never stored.** The link carries a token; the database carries a hash of it. If the
database leaks, the hashes do not help anybody confirm a signup, because a hash cannot be turned
back into a token. Chapter 09 already used this trick for IP addresses, with a salt; here there is
no salt, because the token is random and there is nothing to brute-force.

**The link does not confirm anything by itself.** It opens a page with a button. That is not fussiness:
mail providers and security software open links to check whether they are dangerous, and a page
that confirmed on a `GET` would confirm for them, without the person ever clicking. Only a `POST`,
which only a person pressing a button does, confirms.

We still have no mail provider, so "sending an email" means writing the email into a table. That is
not a toy: it is the **outbox** pattern, and it is what chapter 15 uses when a real provider is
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
--    which is the shape chapter 15 uses when a real provider is wired up.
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
 * 1. A token has to be unguessable. It is 32 random bytes, which is more
 *    combinations than there are atoms in the observable universe, and it is
 *    made by the crypto module, not by `Math.random()`.
 * 2. A token is never stored. The database keeps a *hash* of it, so somebody
 *    who reads the database cannot confirm anybody else's signup.
 *
 * The hash is SHA-256, without a salt, and that is on purpose here: a salt
 * protects a password that people choose, where the same hash has to be
 * looked up by value. The token is random, so two tokens never collide, and
 * there is nothing to brute-force.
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
	 * Base64 turns bytes into text, because a URL cannot carry raw bytes.
	 * The URL-safe variant uses `-` and `_` instead of `+` and `/`, and no
	 * `=` padding, so the token can go in a query string untouched.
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
  one has no salt, because a token is random and unique already.

## 4. Sending email

Create `src/lib/server/mail.ts`:

```ts
/**
 * Sending email.
 *
 * There is no mail provider yet, so "sending" means writing the email into
 * the `email_outbox` table. Chapter 15 replaces the body of `sendMail()` with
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

That is the whole module. Everything that sends email goes through it, so chapter 15 has exactly
one function to replace.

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

export type SignUpResult = { ok: true; status: SignUpStatus } | { ok: false; reason: SignUpFailure };

/** What a signup needs. */
export type SignUpInput = {
	/** The email address that was typed. */
	email: string;
	/** The IP address the request came from. */
	clientAddress: string;
	/** Whether the person agreed to the terms. */
	consent: boolean;
	/**
	 * The address the site is running on.
	 *
	 * The confirmation link is built from this, so in development the link
	 * points at `localhost:5173` and in production at the real domain.
	 */
	origin: string;
};
```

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

```ts
	/*
	 * The confirmation token.
	 *
	 * The token goes in the link we send by email; the hash goes in the
	 * database. If the database leaks, the hashes do not help anybody confirm
	 * a signup, because a hash cannot be turned back into the token that
	 * matches it.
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
	 */
	const link = new URL('/confirm', origin);
	link.searchParams.set('token', token);

	await sendMail({
		to: parsed.data,
		subject: 'Confirm your ASK waitlist signup',
		body: [
			'Hello,',
			'',
			'You asked to join the ASK waitlist. Confirm your address by opening this link:',
			'',
			link.toString(),
			'',
			`The link works for ${TOKEN_TTL_HOURS} hours.`,
			'',
			'If you did not ask to join the waitlist, ignore this email. Nothing happens until the',
			'link is opened, and your address is never used.',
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
	| { ok: true; alreadyConfirmed: boolean }
	| { ok: false; reason: ConfirmFailure };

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
		.prepare(`SELECT id, email, status, token_expires_at FROM waitlist_signups WHERE token_hash = ?`)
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

Four cases, four answers:

| Case                                | Answer             |
| ----------------------------------- | ------------------ |
| no token in the link                | `missing`          |
| a token we do not know              | `invalid`          |
| a token older than 48 hours         | `expired`          |
| a token for a row already confirmed | `alreadyConfirmed` |

The token is not deleted when it works — `token_expires_at` is set to `NULL` instead, so the row is
still found and a second click can say "you already confirmed" rather than "this link is broken".
Nobody can use the token twice, because the status is already `confirmed`.

## 7. The form action

The action in `src/routes/up-to-date/+page.server.ts` has to pass the origin in, and it has to
answer differently for a new signup and for an address that is already confirmed.

```ts
export const actions: Actions = {
	default: async ({ request, getClientAddress, url }) => {
```

```ts
		// The IP address the request came from. The module hashes it.
		const clientAddress = getClientAddress();

		const result = await signUp({
			email,
			clientAddress,
			consent,
			// The confirmation link points at the address the request came in on.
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

`url.origin` is the address the request came in on: `http://localhost:5173` in development, and the
real domain in production. The confirmation link is built from it, so the link in the email always
points back at the site that sent it.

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
(gone, and it is not coming back), `400` for a link with no token in it.

Now the page itself. Create `src/routes/confirm/+page.svelte`:

```svelte
<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { resolve } from '$app/paths';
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
			<a href={resolve('/up-to-date')} class="text-primary underline">Join the waitlist</a> to get a
			new link.
		</p>
	{:else if data.token === ''}
		<p role="alert" class="mt-4 text-lg text-destructive">
			This link is missing its token. Open the link from the email again.
		</p>
	{:else}
		<p class="mt-4 text-lg text-muted-foreground">
			You asked to join the ASK waitlist with this address. Press the button to confirm it.
		</p>

		<form method="POST" class="mt-8">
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

Two details worth stealing:

- `role="status"` on the message that appears after the button, and `role="alert"` on the messages
  that are errors. A screen reader reads the first one out when it arrives, and the second one
  immediately. Chapter 12 goes through the rest of the accessibility work.
- `noindex, nofollow` in the head. A confirmation page is not for search engines, and the token in
  the address should not end up in an index.

The page is not in the sitemap — `src/routes/sitemap.xml/+server.ts` lists the pages one by one, and
`/confirm` is not one of them.

## 9. The words on the pages

Double opt-in changes what the site promises, so the words have to change with it.

In `src/lib/components/WaitlistForm.svelte`, the success message becomes:

```svelte
	{#if form?.success}
		<p role="status" class="mt-3 text-sm text-muted-foreground">
			{#if form.alreadyConfirmed}
				You are already on the list, and this address is confirmed. We will email you once when ASK
				is ready to try.
			{:else}
				Almost there — check your email. We sent you a link to confirm your address, and nothing
				happens until you open it. The link works for 48 hours.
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

In `src/routes/privacy/+page.svelte`, the "What we collect" section now says:

```svelte
		<p class="mt-4">
			If you join the waitlist, we store the email address you give us, the date you joined and the
			date you confirmed the address. That is all. We do not set tracking cookies, and we do not run
			analytics.
		</p>
```

and the "Why we collect it" section gains a paragraph:

```svelte
		<p class="mt-4">
			The confirmation email is the only email we send before you confirm. If you do not open the
			link, we keep the address for a short while and never use it — we do not send anything else,
			and we do not pass it on.
		</p>
```

In `src/routes/terms/+page.svelte`, the "Joining the waitlist" section gains a paragraph:

```svelte
		<p class="mt-4">
			We email you a link to confirm your address. You are on the list when you open that link —
			until then we keep the address but never use it, and we never send you anything else.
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

The server test project in `vite.config.ts` picks up any `*.spec.ts` under `src/`, except the ones
that need a browser. Run them:

```sh
npm test
```

## 11. Try it

Start the dev server if it is not running:

```sh
npm run dev
```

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

```
status=200
```

The row is `pending`, and it has a token hash and an expiry:

```sh
npm run db:query -- "SELECT email, status, token_hash, token_expires_at FROM waitlist_signups WHERE email = 'sam@example.com'"
```

```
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

```
[
  {
    "results": [
      {
        "recipient": "sam@example.com",
        "body": "Hello,\n\nYou asked to join the ASK waitlist. Confirm your address by opening this link:\n\nhttp://localhost:5173/confirm?token=wFdsRK_NX9JldRWmlQfk75sWEhnKmdrhpM-G-oUWfLU\n\nThe link works for 48 hours.\n\nIf you did not ask to join the waitlist, ignore this email. Nothing happens until the\nlink is opened, and your address is never used.\n\n— ASK"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

Copy the token out of the link and open the page:

```sh
curl -s "http://localhost:5173/confirm?token=wFdsRK_NX9JldRWmlQfk75sWEhnKmdrhpM-G-oUWfLU" | grep -o "Press the button to confirm it."
```

```
You asked to join the ASK waitlist with this address. Press the button to confirm it.
```

The page shows a button — and the row is still `pending`, because a `GET` does not confirm:

```sh
npm run db:query -- "SELECT status FROM waitlist_signups WHERE email = 'sam@example.com'"
```

```
        "status": "pending",
```

Now press the button. From a terminal that is a `POST`:

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/confirm \
  -H "Accept: text/html" \
  -d "token=wFdsRK_NX9JldRWmlQfk75sWEhnKmdrhpM-G-oUWfLU"
```

```
status=200
```

And now the row is confirmed:

```sh
npm run db:query -- "SELECT email, status, confirmed_at, token_expires_at FROM waitlist_signups WHERE email = 'sam@example.com'"
```

```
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

```
status=404
```

The page says "This link is not valid any more."

**The same link twice.** Post the good token again:

```sh
curl -s -X POST http://localhost:5173/confirm \
  -H "Accept: text/html" \
  -d "token=wFdsRK_NX9JldRWmlQfk75sWEhnKmdrhpM-G-oUWfLU" | grep -o "already confirmed[^<]*"
```

```
already confirmed — nothing else to do. We will email you once when ASK is
```

**Signing up again with a confirmed address.** No second email is sent, and the status stays
`confirmed`:

```sh
npm run db:query -- "DELETE FROM request_log"
npm run db:query -- "SELECT COUNT(*) AS emails FROM email_outbox"
```

```
        "emails": 1,
```

**An expired token.** The expiry is 48 hours, so waiting for it is not an option. Move the expiry
into the past and post the token again:

```sh
npm run db:query -- "UPDATE waitlist_signups SET token_expires_at = '2020-01-01T00:00:00.000Z' WHERE email = 'sam@example.com'"
```

```sh
curl -s -o /dev/null -w "status=%{http_code}\n" \
  -X POST http://localhost:5173/confirm \
  -H "Accept: text/html" \
  -d "token=wFdsRK_NX9JldRWmlQfk75sWEhnKmdrhpM-G-oUWfLU"
```

```
status=410
```

The page says "This link has expired. Sign up again and we will send a new one."

## 12. Update the status tables

This chapter is done, so the status tables change.

In `README.md`, find this row:

```
| 10      | Double opt-in                                                     | planned |
```

and replace it with:

```
| 10      | [Double opt-in](docs/10-double-opt-in.md)                         | done    |
```

In `docs/README.md`, replace:

```
| 10  | Double opt-in                                                | Confirmation tokens and the `/confirm` route                                       |
```

with:

```
| 10  | [Double opt-in](10-double-opt-in.md)                     | Confirmation tokens and the `/confirm` route                                       |
```

Then update the sentence about which chapters exist. In `docs/README.md`, replace:

```
Chapters 10–15 are not written yet. Each one will land here as a commit.
```

with:

```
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

All four must pass. With the dev server running, sign up once more with a fresh address, open the
link from the outbox, press the button, and look at the row:

```sh
npm run db:query -- "SELECT email, status, confirmed_at FROM waitlist_signups WHERE email = 'sam@example.com'"
```

```
[
  {
    "results": [
      {
        "email": "sam@example.com",
        "status": "confirmed",
        "confirmed_at": "2026-11-19T18:27:26.496Z"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

## 14. Commit

```sh
git add -A
git commit -m "feat: add double opt-in confirmation"
```

That is the end of chapter 10. Next: chapter 11 — Up to Date page.
