import { getPosts } from '#lib/content/posts.js';

// The posts never change between requests, so the whole blog is rendered to
// static HTML at build time.
export const prerender = true;

/**
 * The post list, loaded on the server.
 *
 * This is a `+page.server.ts`, not a `+page.ts`, and that is the whole point:
 * a server load never reaches the browser, so the browser never downloads the
 * compiled Markdown of every post just to show a list of titles.
 *
 * The post page is different — it needs the compiled Markdown itself, so it
 * keeps a universal `+page.ts`.
 */
export function load() {
	return { posts: getPosts() };
}
