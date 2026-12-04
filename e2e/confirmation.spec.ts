import type { Page } from '@playwright/test';
import { test, expect } from './fixtures.js';
import { outboxFor, query } from './database.js';
import { linkFrom } from './email.js';

/**
 * The double opt-in, from the browser down to the database.
 *
 * The confirmation link is the only thing that can confirm an address, and
 * it exists in exactly one place: the email. So these tests start at the
 * form, read the email out of the outbox, and follow the link from there —
 * the same path a reader takes.
 */

/** Sign somebody up, and return the confirmation link from the email. */
async function signUpAndReadTheLink(page: Page, email: string): Promise<string> {
	await page.goto('/up-to-date');

	await page.getByLabel('Email address').fill(email);
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();

	await expect(page.getByRole('status')).toContainText('check your email');

	const mail = await outboxFor(email);

	if (!mail) {
		throw new Error(`No email was written for ${email}.`);
	}

	return linkFrom(mail.body);
}

test('the link in the email confirms the address', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	await page.goto(link);

	/*
	 * The page does not confirm anything by itself: it shows a button. A
	 * page that confirmed on a GET would confirm the address for the link
	 * scanners in everybody's inbox.
	 */
	await expect(page.getByRole('button', { name: 'Confirm my address' })).toBeVisible();

	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('status')).toContainText('Your address is confirmed');

	expect(await query('SELECT status FROM waitlist_signups')).toEqual([{ status: 'confirmed' }]);
});

test('confirming twice is not a failure', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	await page.goto(link);
	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('status')).toContainText('Your address is confirmed');

	// The same link, a second time. Clicking a link twice happens.
	await page.goto(link);
	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('status')).toContainText('already confirmed');
});

test('a token that is not ours is refused', async ({ page }) => {
	await page.goto('/confirm?token=not-a-real-token');

	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('alert')).toContainText('This link is not valid any more.');
});
