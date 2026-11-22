import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import WaitlistForm from './WaitlistForm.svelte';

test('moves focus to the email field when the address is invalid', async () => {
	const { container } = await render(WaitlistForm, {
		form: { emailError: 'That does not look like an email address.' }
	});

	const email = container.querySelector<HTMLInputElement>('#waitlist-email');
	expect(email).not.toBeNull();

	expect(document.activeElement).toBe(email);
});

test('moves focus to the consent checkbox when consent is missing', async () => {
	const { container } = await render(WaitlistForm, {
		form: { consentError: 'Please agree to the terms and the privacy policy.' }
	});

	const consent = container.querySelector<HTMLInputElement>('#waitlist-consent');
	expect(consent).not.toBeNull();

	expect(document.activeElement).toBe(consent);
});
