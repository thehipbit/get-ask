import { error } from '@sveltejs/kit';
import { getPost, getPosts } from '#lib/server/posts.js';

export const prerender = true;

/**
 * The slugs to prerender.
 *
 * The crawler would find these by following the links on the blog index, but
 * listing them here means a broken link fails the build instead of quietly
 * producing a 404.
 */
export function entries() {
	return getPosts().map((post) => ({ slug: post.slug }));
}

/**
 * The post's metadata.
 *
 * The body is not here. The body is a compiled Markdown component, and a
 * component is code rather than data — it cannot travel through `load`, and it
 * cannot be serialised into the page the way the frontmatter can. The page
 * component imports the one post it needs instead; see
 * `#lib/content/post-components.js`.
 */
export function load({ params }) {
	const post = getPost(params.slug);

	if (!post) {
		error(404, 'That post does not exist.');
	}

	return { post };
}
