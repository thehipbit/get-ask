import type { Component } from 'svelte';

/**
 * The compiled Markdown component of every post in `src/content/blog`.
 *
 * The glob is lazy, so each post is a separate chunk in the built site. A
 * reader who opens one post downloads one post's worth of JavaScript, not the
 * whole blog.
 *
 * The metadata lives in `#lib/server/posts.js` instead, because the frontmatter
 * of every post is small but the compiled Markdown is not, and the browser has
 * no reason to have either of them until it asks for a post.
 */
const loaders = import.meta.glob('/src/content/blog/*.md') as Record<
	string,
	() => Promise<{ default: Component }>
>;

/**
 * The compiled Markdown component for a post.
 *
 * The component is not data — it cannot be sent to the browser as JSON — so
 * the page component looks it up by slug instead of receiving it from `load`.
 * The lookup is asynchronous, because the component is a separate chunk that
 * the browser has to fetch.
 */
export async function getPostComponent(slug: string): Promise<Component | undefined> {
	const entry = Object.entries(loaders).find(([path]) => path.endsWith(`/${slug}.md`));

	if (!entry) return undefined;

	const module = await entry[1]();

	return module.default;
}
