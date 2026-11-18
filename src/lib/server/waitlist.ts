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
 * local database and not fine in production — chapter 15 puts a real secret in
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
