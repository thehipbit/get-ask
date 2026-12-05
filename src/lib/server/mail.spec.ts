import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendMail } from './mail.js';
import { resetTestDatabase, testDatabase } from '#lib/testing/d1.js';

vi.mock('#lib/server/db.js', async () => {
	const { testDatabase } = await import('#lib/testing/d1.js');

	return { db: () => testDatabase() };
});

/**
 * The fake mail provider.
 *
 * It records what it was asked to send, and it can be told to fail — which is
 * what a provider that is down looks like.
 */
const provider = vi.hoisted(() => ({
	sent: [] as { to: string; subject: string; text?: string }[],
	failing: false
}));

vi.mock('#lib/server/env.js', () => ({
	workerEnv: () => ({
		IP_SALT: 'test-salt',
		EMAIL_FROM: 'waitlist@example.com',
		EMAIL: {
			send: async (message: { to: string; subject: string; text?: string }) => {
				if (provider.failing) {
					throw new Error('The provider is down.');
				}

				provider.sent.push(message);

				return { messageId: 'test-message' };
			}
		}
	})
}));

beforeEach(() => {
	resetTestDatabase();
	provider.sent = [];
	provider.failing = false;
});

describe('the outbox', () => {
	it('writes the email into the outbox', async () => {
		await sendMail({
			to: 'sam@example.com',
			subject: 'Confirm your ASK waitlist signup',
			body: 'Hello, the link is in here.'
		});

		const db = testDatabase();
		const { results } = await db
			.prepare('SELECT recipient, subject FROM email_outbox')
			.bind()
			.all<{ recipient: string; subject: string }>();

		expect(results).toEqual([
			{ recipient: 'sam@example.com', subject: 'Confirm your ASK waitlist signup' }
		]);
	});

	it('hands the email to the provider', async () => {
		await sendMail({
			to: 'sam@example.com',
			subject: 'Confirm your ASK waitlist signup',
			body: 'Hello, the link is in here.'
		});

		expect(provider.sent).toEqual([
			{
				from: 'waitlist@example.com',
				to: 'sam@example.com',
				subject: 'Confirm your ASK waitlist signup',
				text: 'Hello, the link is in here.'
			}
		]);
	});

	it('marks the email as sent when the provider takes it', async () => {
		await sendMail({
			to: 'sam@example.com',
			subject: 'Confirm your ASK waitlist signup',
			body: 'Hello, the link is in here.'
		});

		const db = testDatabase();
		const { results } = await db
			.prepare('SELECT sent_at FROM email_outbox')
			.bind()
			.all<{ sent_at: string | null }>();

		expect(results[0].sent_at).not.toBeNull();
	});

	it('keeps the email on the outbox when the provider is down', async () => {
		provider.failing = true;

		// The failure is logged, and the log is noise in the test output.
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

		await sendMail({
			to: 'sam@example.com',
			subject: 'Confirm your ASK waitlist signup',
			body: 'Hello, the link is in here.'
		});

		const db = testDatabase();
		const { results } = await db
			.prepare('SELECT sent_at FROM email_outbox')
			.bind()
			.all<{ sent_at: string | null }>();

		// The email is on the outbox and it is still waiting to be sent.
		expect(results[0].sent_at).toBeNull();

		logged.mockRestore();
	});
});
