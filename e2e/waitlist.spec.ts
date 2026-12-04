import type { Page } from '@playwright/test';
import { test, expect } from './fixtures.js';
import { query } from './database.js';

/**
 * The waitlist form, from the browser down to the database.
 *
 * The unit tests in chapter 14 call the waitlist module directly. These tests
 * go through the browser, the form action and the real database instead, which
 * is the only way to see the parts that only exist between them: the
 * browser's own validation, the round trip of the form result, and the
 * honeypot.
 */

/** Fill the form in and send it. */
async function signUp(page: Page, email: string): Promise<void> {
	await page.getByLabel('Email address').fill(email);
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();
}

test('signs somebody up and tells them to check their email', async ({ page }) => {
	await page.goto('/up-to-date');

	await signUp(page, 'reader@example.com');

	/*
	 * The message is a status and not an alert: it is good news, and it does
	 * not interrupt a screen reader that is in the middle of something else.
	 */
	await expect(page.getByRole('status')).toContainText('check your email');

	const signups = await query('SELECT email, status FROM waitlist_signups');

	expect(signups).toEqual([{ email: 'reader@example.com', status: 'pending' }]);
});

test('the browser refuses an address that is not an address', async ({ page }) => {
	await page.goto('/up-to-date');

	await page.getByLabel('Email address').fill('nope');
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();

	/*
	 * The browser checked the field itself and stopped the form there, so
	 * nothing was sent and nothing was written.
	 */
	const isWrong = await page
		.getByLabel('Email address')
		.evaluate((field) => (field as HTMLInputElement).validity.typeMismatch);

	expect(isWrong).toBe(true);

	expect(await query('SELECT count(*) AS n FROM waitlist_signups')).toEqual([{ n: 0 }]);
});

test('the server refuses an address the browser accepted', async ({ page }) => {
	await page.goto('/up-to-date');

	/*
	 * "a@b" is an address as far as the browser is concerned, and it is not
	 * one as far as the server is concerned. The two do not agree on what an
	 * email address is, so both of them have to check.
	 */
	await signUp(page, 'a@b');

	await expect(page.getByRole('alert')).toHaveText('That does not look like an email address.');

	// Chapter 13's promise: the focus lands on the field that was wrong.
	await expect(page.getByLabel('Email address')).toBeFocused();
});

test('the honeypot swallows the signup', async ({ page }) => {
	await page.goto('/up-to-date');

	await page.getByLabel('Email address').fill('bot@example.com');
	await page.getByRole('checkbox').check();

	/*
	 * The hidden field, filled the way a bot fills it in. Playwright will not
	 * type into a field that nobody can see, so the value is set directly.
	 */
	await page
		.locator('input[name="botdetect"]')
		.evaluate((field) => ((field as HTMLInputElement).value = 'i am a bot'));

	await page.getByRole('button', { name: 'Join the waitlist' }).click();

	/*
	 * The bot is told that it worked. Telling it that it was caught only
	 * teaches it to try something else next time.
	 */
	await expect(page.getByRole('status')).toContainText('check your email');

	expect(await query('SELECT count(*) AS n FROM waitlist_signups')).toEqual([{ n: 0 }]);
	expect(await query('SELECT count(*) AS n FROM email_outbox')).toEqual([{ n: 0 }]);
});

test('the rate limit refuses the sixth attempt from the same network', async ({ page }) => {
	await page.goto('/up-to-date');

	/*
	 * Five attempts go through and the sixth is turned away. Every request
	 * in a test run comes from the same address, so this is also the limit a
	 * single visitor would hit.
	 */
	for (let attempt = 1; attempt <= 6; attempt++) {
		await signUp(page, `try${attempt}@example.com`);
	}

	await expect(page.getByRole('alert')).toHaveText(
		'Too many signups from your network. Try again later.'
	);

	expect(await query('SELECT count(*) AS n FROM waitlist_signups')).toEqual([{ n: 5 }]);
});

test.describe('without JavaScript', () => {
	// The form is a form: it posts to the server and comes back as a page.
	// Nothing about it needs JavaScript to work.
	test.use({ javaScriptEnabled: false });

	test('the form still works', async ({ page }) => {
		await page.goto('/up-to-date');

		await signUp(page, 'nojs@example.com');

		await expect(page.getByRole('status')).toContainText('check your email');

		expect(
			await query("SELECT status FROM waitlist_signups WHERE email = 'nojs@example.com'")
		).toEqual([{ status: 'pending' }]);
	});
});
