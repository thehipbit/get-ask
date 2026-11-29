import { describe, expect, it } from 'vitest';
import { getPost, getPosts } from './posts';

describe('getPost', () => {
	it('finds a post by its slug', () => {
		expect(getPost('why-we-are-building-ask')?.title).toBe('Why we are building ASK');
	});

	it('has no post for an unknown slug', () => {
		expect(getPost('no-such-post')).toBeUndefined();
	});
});

describe('getPosts', () => {
	it('publishes the posts newest first', () => {
		const dates = getPosts().map((post) => post.date.getTime());

		expect([...dates].sort((a, b) => b - a)).toEqual(dates);
	});

	it('gives every post a date and a summary', () => {
		for (const post of getPosts()) {
			expect(post.date instanceof Date).toBe(true);
			expect(post.summary.length).toBeGreaterThan(0);
		}
	});

	it('limits the list to the newest posts', () => {
		const posts = getPosts(2);

		expect(posts).toHaveLength(2);
		expect(posts).toEqual(getPosts().slice(0, 2));
	});

	it('returns every post when the limit is bigger than the blog', () => {
		expect(getPosts(100)).toEqual(getPosts());
	});

	it('refuses a limit that is not a whole number of posts', () => {
		expect(() => getPosts(0)).toThrow(/whole number of posts/);
		expect(() => getPosts(-1)).toThrow(/whole number of posts/);
		expect(() => getPosts(1.5)).toThrow(/whole number of posts/);
	});
});
