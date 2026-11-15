import { getPosts } from '#lib/content/posts.js';

// The posts never change between requests, so the whole blog is rendered to
// static HTML at build time.
export const prerender = true;

export function load() {
	return { posts: getPosts() };
}
