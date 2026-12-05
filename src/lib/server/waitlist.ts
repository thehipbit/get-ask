/**
 * The waitlist.
 *
 * Everything that reads or writes `waitlist_signups` lives in this file, so
 * the action in `+page.server.ts` can stay about HTTP: read the form, ask
 * this module what happened, decide what the page says.
 */
import { z } from 'zod';
import { db } from '#lib/server/db.js';
import { workerEnv } from '#lib/server/env.js';
import { sendMail } from '#lib/server/mail.js';
import { createToken, hashToken } from '#lib/server/tokens.js';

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
 * address, so the hash is salted. The salt is a secret: its value lives in
 * Cloudflare, not in this repository, and the deploy refuses to go out
 * without it.
 *
 * A hard-coded salt is not much of a secret at all: it is in this file, so
 * anyone can take a list of IP addresses and hash them until one matches.
 * That is why production needs a real secret.
 */
function salt(): string {
	const value = workerEnv().IP_SALT;

	if (!value) {
		throw new Error(
			'IP_SALT is not set. Put it in .dev.vars for development, or run `wrangler secret put IP_SALT` for the Worker.'
		);
	}

	return value;
}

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

/**
 * How long a confirmation link works, in hours.
 *
 * A confirmation link is a one-time key to an account. It travels through
 * inboxes that nobody reads carefully, so it is short-lived: 48 hours is
 * long enough for somebody who signed up to click the link, and short enough
 * that a link found in a compromised mailbox is useless a day later.
 */
const TOKEN_TTL_HOURS = 48;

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

/**
 * Hash an IP address, so we can count requests without storing the address.
 *
 * SHA-256 is a one-way street: you cannot get the address back out of the
 * hash, but the same address always produces the same hash, which is all the
 * rate limit needs.
 */
export async function hashAddress(clientAddress: string): Promise<string> {
	const bytes = new TextEncoder().encode(`${salt()}:${clientAddress}`);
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
	consent,
	origin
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
