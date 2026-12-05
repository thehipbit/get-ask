import { test, expect } from './fixtures.js';
import { countRows, query } from './database.js';
import { BASE_URL } from './paths.js';
import { signUp } from './waitlist.js';

/**
 * The waitlist form, from the browser down to the database.
 *
 * The unit tests in chapter 14 call the waitlist module directly. These tests
 * go through the browser, the form action and the real database instead, which
 * is the only way to see the parts that only exist between them: the
 * browser's own validation, the round trip of the form result, and the
 * honeypot.
 */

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
	const posts: string[] = [];

	page.on('request', (request) => {
		if (request.method() === 'POST') posts.push(request.url());
	});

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

	// The request never left the browser, which is the whole difference
	// between this test and the one below it.
	expect(posts).toEqual([]);

	expect(await countRows('waitlist_signups')).toBe(0);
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

	expect(await countRows('waitlist_signups')).toBe(0);
});

test('the honeypot swallows the signup', async ({ page }) => {
	await page.goto('/up-to-date');

	await page.getByLabel('Email address').fill('bot@example.com');
	await page.getByRole('checkbox').check();

	/*
	 * The hidden field, filled the way a bot fills it in. It is found by its
	 * label like everything else — the label is in the markup as the backstop
	 * described in `WaitlistForm.svelte` — and the value is set directly,
	 * because Playwright will not type into a field nobody can see.
	 */
	await page
		.getByLabel('Leave this field blank')
		.evaluate((field) => ((field as HTMLInputElement).value = 'i am a bot'));

	await page.getByRole('button', { name: 'Join the waitlist' }).click();

	/*
	 * The bot is told that it worked. Telling it that it was caught only
	 * teaches it to try something else next time.
	 */
	await expect(page.getByRole('status')).toContainText('check your email');

	expect(await countRows('waitlist_signups')).toBe(0);
	expect(await countRows('email_outbox')).toBe(0);
});

test('a bot that posts the form directly is swallowed', async ({ request }) => {
	/*
	 * A bot does not drive a browser: it posts the form. The `accept` header
	 * is what a browser sends, and it is what makes the server answer with a
	 * page instead of a JSON document. The `origin` header is what a browser
	 * sends too: without it the server takes the post for a cross-site one
	 * and refuses it, which is the right answer for a request that really
	 * did come from somewhere else.
	 */
	const response = await request.post('/up-to-date', {
		headers: { accept: 'text/html', origin: BASE_URL },
		form: { email: 'bot@example.com', consent: 'yes', botdetect: 'i am a bot' }
	});

	// The bot is told that it worked, and nothing was written.
	expect(response.status()).toBe(200);
	expect(await response.text()).toContain('check your email');

	expect(await countRows('waitlist_signups')).toBe(0);
	expect(await countRows('email_outbox')).toBe(0);
	expect(await countRows('request_log')).toBe(0);
});

test('the server refuses a signup without the agreement', async ({ request }) => {
	/*
	 * The agreement box is `required`, so the browser will not let the form
	 * be sent without it — which means this path is only reachable by a
	 * client that skips the browser's checks. A bot is such a client.
	 */
	const response = await request.post('/up-to-date', {
		headers: { accept: 'text/html', origin: BASE_URL },
		form: { email: 'reader@example.com' }
	});

	expect(response.status()).toBe(400);
	expect(await response.text()).toContain('Please agree to the terms');

	expect(await countRows('waitlist_signups')).toBe(0);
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

	expect(await countRows('waitlist_signups')).toBe(5);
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
