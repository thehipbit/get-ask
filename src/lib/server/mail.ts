/**
 * Sending email.
 *
 * Two steps, and the order is the point: the email is written to the
 * `email_outbox` table first, and handed to the mail provider second.
 *
 * The row is the record of what we said to somebody. It is written whether or
 * not the provider is there, so a provider that is down costs us an email and
 * not a signup — and the email that was not sent is still on the outbox, with
 * no `sent_at` on it, ready to be sent again.
 *
 * The split matters: everything that *decides* to send an email only calls
 * `sendMail()`, so the decision and the delivery can be tested separately.
 */
import { db } from '#lib/server/db.js';
import { workerEnv } from '#lib/server/env.js';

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
 * Put an email in the outbox, and try to send it.
 *
 * The row is written first, so the email is on the record even if everything
 * after this line goes wrong.
 */
export async function sendMail(mail: Mail): Promise<void> {
	const result = await db()
		.prepare(`INSERT INTO email_outbox (recipient, subject, body) VALUES (?, ?, ?)`)
		.bind(mail.to, mail.subject, mail.body)
		.run();

	await deliver(result.meta.last_row_id, mail);
}

/**
 * Hand the email to the mail provider.
 *
 * The provider is a Cloudflare binding, so there is no API key to keep and no
 * HTTP call to make: the Worker asks Cloudflare to send the message.
 *
 * There may be no provider — the binding is optional, and the outbox is what
 * the site needs either way. When there is one, the row is marked as sent.
 */
async function deliver(id: number, mail: Mail): Promise<void> {
	const provider = workerEnv().EMAIL;

	if (!provider) {
		return;
	}

	try {
		await provider.send({
			from: workerEnv().EMAIL_FROM,
			to: mail.to,
			subject: mail.subject,
			text: mail.body
		});

		await db()
			.prepare(
				`UPDATE email_outbox
				 SET sent_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
				 WHERE id = ?`
			)
			.bind(id)
			.run();
	} catch (error) {
		/*
		 * The email is on the outbox and the `sent_at` is empty, so it is
		 * still waiting to be sent. The signup worked, and the log says why
		 * the email did not.
		 */
		console.error('The confirmation email could not be sent.', error);
	}
}
