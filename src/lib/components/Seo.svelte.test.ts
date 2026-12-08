import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Seo from './Seo.svelte';

test('writes the title, description and canonical URL into the head', async () => {
	await render(Seo, {
		title: 'Why we are building ASK',
		description: 'The pitch.',
		path: '/blog/why-we-are-building-ask'
	});

	const title = document.querySelector('title');
	expect(title?.textContent).toBe('Why we are building ASK — ASK');

	const description = document.querySelector('meta[name="description"]');
	expect(description?.getAttribute('content')).toBe('The pitch.');

	const canonical = document.querySelector('link[rel="canonical"]');
	expect(canonical?.getAttribute('href')).toBe(
		'https://get-ask.michael-3b6.workers.dev/blog/why-we-are-building-ask'
	);
});

test('writes the Open Graph tags with the type the page claims', async () => {
	await render(Seo, { title: 'The waitlist is open', type: 'article', path: '/up-to-date' });

	const ogType = document.querySelector('meta[property="og:type"]');
	expect(ogType?.getAttribute('content')).toBe('article');

	const ogTitle = document.querySelector('meta[property="og:title"]');
	expect(ogTitle?.getAttribute('content')).toBe('The waitlist is open — ASK');
});
