import { z } from 'zod';

/**
 * The frontmatter every blog post must have.
 *
 * Zod checks it while the site is being built. A post with a missing title, a
 * date written as "last tuesday" or a typo in a tag name fails the build with
 * a message that names the file — instead of breaking a page at runtime.
 */
export const postSchema = z.object({
	title: z.string().min(1).max(200).trim(),
	summary: z.string().min(1).max(500).trim(),
	date: z.coerce.date().transform((v) => new Date(v)),
	tags: z.array(z.string()).default([]),
	draft: z.boolean().default(false)
});

/** The frontmatter of a blog post, as zod understands it. */
export type PostFrontmatter = z.infer<typeof postSchema>;

/** A post's frontmatter plus the slug it is published under. */
export type Post = PostFrontmatter & { slug: string };

/**
 * The frontmatter of every post in `src/content/blog`.
 *
 * `import.meta.glob` is a Vite feature: the file names are known at build
 * time, so Vite replaces this call with an import of every matching file. The
 * result is that adding a post is enough — no index to update.
 *
 * `import: 'metadata'` asks for the `metadata` export only. A compiled post
 * module exports two things: the frontmatter, and the component that renders
 * the post. This module is only ever imported by the server, so nothing here
 * needs the component — and asking for the metadata alone keeps the compiled
 * Markdown out of the JavaScript the browser downloads.
 */
const frontmatter = import.meta.glob('/src/content/blog/*.md', {
	eager: true,
	import: 'metadata'
}) as Record<string, unknown>;

function readPost(path: string, metadata: unknown): Post {
	// "/src/content/blog/hello.md" -> "hello"
	const slug = path.split('/').pop()?.replace(/\.md$/, '') ?? '';

	const result = postSchema.safeParse(metadata);

	if (!result.success) {
		throw new Error(`Invalid frontmatter in ${path}:\n${z.prettifyError(result.error)}`);
	}

	return { slug, ...result.data };
}

const allPosts = Object.entries(frontmatter)
	.map(([path, metadata]) => readPost(path, metadata))
	.sort((a, b) => b.date.getTime() - a.date.getTime());

/**
 * Every published post, newest first. Drafts are left out.
 *
 * `allPosts` is already sorted, and `filter` keeps that order, so this list
 * is sorted too — there is no need to sort it again.
 */
const publishedPosts = allPosts.filter((post) => !post.draft);

/** A map of every published post keyed by slug, for O(1) lookup. */
const publishedPostsMap = new Map(publishedPosts.map((post) => [post.slug, post] as const));

/**
 * Every published post, newest first. Drafts are left out.
 *
 * Pass a `limit` to get only the newest few posts — `getPosts(3)` for the
 * three newest. A limit has to be a whole number of posts: `0`, a negative
 * number and a fraction are all mistakes, so the function refuses them
 * instead of quietly returning something else.
 */
export function getPosts(limit?: number): Post[] {
	if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
		throw new RangeError(`The post limit must be a whole number of posts, got ${limit}`);
	}

	return publishedPosts.slice(0, limit ?? publishedPosts.length);
}

/** One published post by slug, or `undefined` if there is no such post. */
export function getPost(slug: string): Post | undefined {
	return publishedPostsMap.get(slug);
}
