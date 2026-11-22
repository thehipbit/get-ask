import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SiteHeader from './SiteHeader.svelte';

test('switches dark mode on and off', async () => {
	const { getByRole } = await render(SiteHeader);

	const toggle = getByRole('button', { name: 'Switch to dark mode' });
	await toggle.click();

	expect(document.documentElement.classList.contains('dark')).toBe(true);

	const light = getByRole('button', { name: 'Switch to light mode' });
	await light.click();

	expect(document.documentElement.classList.contains('dark')).toBe(false);
});
