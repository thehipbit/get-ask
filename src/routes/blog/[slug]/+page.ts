import { error } from '@sveltejs/kit';
import { getPost, getPosts } from '#lib/content/posts.js';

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

export function load({ params }) {
	const post = getPost(params.slug);

	if (!post) {
		error(404, 'That post does not exist.');
	}

	return { post };
}
