import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendMail } from './mail.js';
import { resetTestDatabase, testDatabase } from '#lib/testing/d1.js';

vi.mock('#lib/server/db.js', async () => {
	const { testDatabase } = await import('#lib/testing/d1.js');

	return { db: () => testDatabase() };
});

beforeEach(() => resetTestDatabase());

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
});
