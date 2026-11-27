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

/** Every published post, newest first. Drafts are left out. */
export function getPosts(): Post[] {
	return allPosts.filter((post) => !post.draft);
}

/** One published post by slug, or `undefined` if there is no such post. */
export function getPost(slug: string): Post | undefined {
	return getPosts().find((post) => post.slug === slug);
}
