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
