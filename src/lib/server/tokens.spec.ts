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
