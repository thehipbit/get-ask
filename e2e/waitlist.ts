import { expect, type Page } from '@playwright/test';
import { outboxFor } from './database.js';
import { linkFrom } from './email.js';

/**
 * The waitlist form, as a visitor fills it in.
 *
 * The locators are in one place, so a change to the copy of the form is a
 * change in one file — and they are written the way a visitor would say it:
 * by the label on the field, by the role and the name on the button.
 */

/** Fill the form in and send it. */
export async function signUp(page: Page, email: string): Promise<void> {
	await page.getByLabel('Email address').fill(email);
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();
}

/**
 * Sign somebody up, and return the confirmation link from the email.
 *
 * The confirmation link exists in exactly one place: the email. The database
 * keeps a hash of the token, not the token — so the link has to be read out
 * of the outbox, the same way a reader reads it out of their inbox.
 */
export async function signUpAndReadTheLink(page: Page, email: string): Promise<string> {
	await page.goto('/up-to-date');

	await signUp(page, email);

	await expect(page.getByRole('status')).toContainText('check your email');

	const mail = await outboxFor(email);

	if (!mail) {
		throw new Error(`No email was written for ${email}.`);
	}

	// The subject line is the first thing a reader sees, so it is checked too.
	expect(mail.subject).toBe('Confirm your ASK waitlist signup');

	return linkFrom(mail.body);
}
