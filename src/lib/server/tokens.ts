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
