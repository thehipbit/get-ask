import { expect, test } from 'vitest';
import axe from 'axe-core';
import { render } from 'vitest-browser-svelte';
import Page from './+page.svelte';

test('the homepage has no accessibility violations', async () => {
	const { container } = await render(Page);
	const results = await axe.run(container);
	expect(results.violations).toEqual([]);
});
