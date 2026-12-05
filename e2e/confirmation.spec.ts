import { test, expect } from './fixtures.js';
import { countRows, query } from './database.js';
import { signUp, signUpAndReadTheLink } from './waitlist.js';

/**
 * The double opt-in, from the browser down to the database.
 *
 * The confirmation link is the only thing that can confirm an address, and
 * it exists in exactly one place: the email. So these tests start at the
 * form, read the email out of the outbox, and follow the link from there —
 * the same path a reader takes.
 */

test('the link in the email confirms the address', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	await page.goto(link);

	/*
	 * The page does not confirm anything by itself: it shows a button. A
	 * page that confirmed on a GET would confirm the address for the link
	 * scanners in everybody's inbox — so the row is still `pending` here.
	 */
	expect(await query('SELECT status FROM waitlist_signups')).toEqual([{ status: 'pending' }]);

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

test('a link with no token is refused', async ({ page }) => {
	await page.goto('/confirm');

	await expect(page.getByRole('alert')).toContainText('missing its token');

	// There is no button to press, because there is nothing to confirm.
	await expect(page.getByRole('button', { name: 'Confirm my address' })).toHaveCount(0);
});

test('an expired link is refused', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	/*
	 * The link works for 48 hours. The clock is moved back by writing to the
	 * table, which is what the database is for — and it is the only way to
	 * test this without waiting two days.
	 */
	await query(
		"UPDATE waitlist_signups SET token_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')"
	);

	await page.goto(link);
	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('alert')).toContainText('This link has expired.');

	// An expired link does not confirm anything.
	expect(await query('SELECT status FROM waitlist_signups')).toEqual([{ status: 'pending' }]);

	// The attempt is on the record.
	expect(
		await query("SELECT event FROM audit_log WHERE event = 'waitlist.confirm_expired'")
	).toHaveLength(1);
});

test('signing up again after confirming does not send another email', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	await page.goto(link);
	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('status')).toContainText('Your address is confirmed');

	// The same address, a second time.
	await page.goto('/up-to-date');
	await signUp(page, 'reader@example.com');

	await expect(page.getByRole('status')).toContainText('You are already on the list');

	// The address stays confirmed, and there is nothing left to confirm.
	expect(await query('SELECT status FROM waitlist_signups')).toEqual([{ status: 'confirmed' }]);
	expect(await countRows('email_outbox')).toBe(1);
});
