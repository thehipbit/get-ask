import { beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmWithToken, signUp } from './waitlist.js';
import { resetTestDatabase, testDatabase } from '#lib/testing/d1.js';

vi.mock('#lib/server/db.js', async () => {
	const { testDatabase } = await import('#lib/testing/d1.js');

	return { db: () => testDatabase() };
});

/**
 * The environment the waitlist reads.
 *
 * The salt is the only thing it needs. There is no email provider here, so
 * the email stays on the outbox — which is what the outbox is for.
 */
vi.mock('#lib/server/env.js', () => ({
	workerEnv: () => ({ IP_SALT: 'test-salt' })
}));

beforeEach(() => resetTestDatabase());

describe('the waitlist', () => {
	it('refuses an email that is not an email address', async () => {
		const result = await signUp({
			email: 'not-an-email',
			clientAddress: '203.0.113.9',
			consent: true,
			origin: 'http://localhost:5173'
		});

		expect(result).toEqual({ ok: false, reason: 'invalid' });
	});

	it('refuses a signup that has no consent', async () => {
		const result = await signUp({
			email: 'sam@example.com',
			clientAddress: '203.0.113.9',
			consent: false,
			origin: 'http://localhost:5173'
		});

		expect(result).toEqual({ ok: false, reason: 'no_consent' });
	});

	it('records a pending signup and the email that goes with it', async () => {
		const db = testDatabase();

		const result = await signUp({
			email: 'Sam@Example.com ',
			clientAddress: '203.0.113.9',
			consent: true,
			origin: 'http://localhost:5173'
		});

		expect(result).toEqual({ ok: true, status: 'pending' });

		const { results } = await db
			.prepare('SELECT email, status FROM waitlist_signups')
			.bind()
			.all<{ email: string; status: string }>();

		expect(results).toEqual([{ email: 'sam@example.com', status: 'pending' }]);
	});

	it('does not write anything when the consent is missing', async () => {
		const db = testDatabase();

		await signUp({
			email: 'sam@example.com',
			clientAddress: '203.0.113.9',
			consent: false,
			origin: 'http://localhost:5173'
		});

		const { results } = await db
			.prepare('SELECT COUNT(*) AS count FROM waitlist_signups')
			.bind()
			.all<{ count: number }>();

		expect(results[0]?.count).toBe(0);
	});

	it('does not send a second confirmation to an address that confirmed', async () => {
		const db = testDatabase();

		await signUp({
			email: 'sam@example.com',
			clientAddress: '203.0.113.9',
			consent: true,
			origin: 'http://localhost:5173'
		});

		const { results: outbox } = await db
			.prepare('SELECT body FROM email_outbox')
			.bind()
			.all<{ body: string }>();
		const token = outbox[0]?.body.match(/token=([A-Za-z0-9_-]+)/)?.[1];

		expect(token).toBeDefined();
		expect(await confirmWithToken(token ?? '')).toEqual({ ok: true, alreadyConfirmed: false });

		const again = await signUp({
			email: 'sam@example.com',
			clientAddress: '203.0.113.9',
			consent: true,
			origin: 'http://localhost:5173'
		});

		expect(again).toEqual({ ok: true, status: 'confirmed' });

		const { results: outboxAfter } = await db
			.prepare('SELECT body FROM email_outbox')
			.bind()
			.all<{ body: string }>();

		expect(outboxAfter).toHaveLength(1);
	});

	it('refuses a sixth attempt from the same address inside the window', async () => {
		for (let i = 0; i < 5; i++) {
			const result = await signUp({
				email: `user${i}@example.com`,
				clientAddress: '203.0.113.9',
				consent: true,
				origin: 'http://localhost:5173'
			});

			expect(result).toEqual({ ok: true, status: 'pending' });
		}

		const result = await signUp({
			email: 'user5@example.com',
			clientAddress: '203.0.113.9',
			consent: true,
			origin: 'http://localhost:5173'
		});

		expect(result).toEqual({ ok: false, reason: 'rate_limited' });
	});

	it('confirms an address with the token from the email', async () => {
		const db = testDatabase();

		await signUp({
			email: 'sam@example.com',
			clientAddress: '203.0.113.9',
			consent: true,
			origin: 'http://localhost:5173'
		});

		const { results: outbox } = await db
			.prepare('SELECT body FROM email_outbox')
			.bind()
			.all<{ body: string }>();
		const token = outbox[0]?.body.match(/token=([A-Za-z0-9_-]+)/)?.[1];

		expect(token).toBeDefined();
		expect(await confirmWithToken(token ?? '')).toEqual({ ok: true, alreadyConfirmed: false });
		expect(await confirmWithToken(token ?? '')).toEqual({ ok: true, alreadyConfirmed: true });
		expect(await confirmWithToken('not-a-real-token')).toEqual({ ok: false, reason: 'invalid' });
		expect(await confirmWithToken('')).toEqual({ ok: false, reason: 'missing' });
	});

	it('refuses to confirm a token that has expired', async () => {
		const db = testDatabase();

		await signUp({
			email: 'sam@example.com',
			clientAddress: '203.0.113.9',
			consent: true,
			origin: 'http://localhost:5173'
		});

		const { results: outbox } = await db
			.prepare('SELECT body FROM email_outbox')
			.bind()
			.all<{ body: string }>();
		const token = outbox[0]?.body.match(/token=([A-Za-z0-9_-]+)/)?.[1];

		await db
			.prepare('UPDATE waitlist_signups SET token_expires_at = ? WHERE email = ?')
			.bind('2020-01-01T00:00:00.000Z', 'sam@example.com')
			.run();

		expect(await confirmWithToken(token ?? '')).toEqual({ ok: false, reason: 'expired' });
	});
});
