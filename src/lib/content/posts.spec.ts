import { describe, expect, it } from 'vitest';
import { getPost, getPosts } from './posts';

describe('blog posts', () => {
	it('publishes the posts newest first', () => {
		const dates = getPosts().map((post) => post.date.getTime());

		expect([...dates].sort((a, b) => b - a)).toEqual(dates);
	});

	it('finds a post by its slug', () => {
		expect(getPost('why-we-are-building-ask')?.title).toBe('Why we are building ASK');
	});

	it('has no post for an unknown slug', () => {
		expect(getPost('no-such-post')).toBeUndefined();
	});

	it('gives every post a date and a summary', () => {
		for (const post of getPosts()) {
			expect(post.date instanceof Date).toBe(true);
			expect(post.summary.length).toBeGreaterThan(0);
		}
	});
});
