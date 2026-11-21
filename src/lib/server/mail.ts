/**
 * Sending email.
 *
 * There is no mail provider yet, so "sending" means writing the email into
 * the `email_outbox` table. Chapter 16 replaces the body of `sendMail()` with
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
