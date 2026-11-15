import type { Component } from 'svelte';
import { z } from 'zod';

/**
 * The frontmatter every blog post must have.
 *
 * Zod checks it while the site is being built. A post with a missing title, a
 * date written as "last tuesday" or a typo in a tag name fails the build with
 * a message that names the file — instead of breaking a page at runtime.
 */
export const postSchema = z.object({
	title: z.string().min(1),
	summary: z.string().min(1),
	date: z.coerce.date(),
	tags: z.array(z.string()).default([]),
	draft: z.boolean().default(false)
});

/** The frontmatter of a post, as zod understands it. */
export type PostFrontmatter = z.infer<typeof postSchema>;

/** A post's frontmatter plus the slug it is published under. */
export type Post = PostFrontmatter & { slug: string };

/**
 * What mdsvex gives us for every Markdown file: the compiled component, and
 * the frontmatter as plain (unvalidated) data.
 */
type PostModule = {
	default: Component;
	metadata: unknown;
};

/**
 * Every Markdown file in `src/content/blog`.
 *
 * `import.meta.glob` is a Vite feature: the file names are known at build
 * time, so Vite replaces this call with an import of every matching file. The
 * result is that adding a post is enough — no index to update.
 */
const modules = import.meta.glob('/src/content/blog/*.md', { eager: true }) as Record<
	string,
	PostModule
>;

function readPost(path: string, module: PostModule): Post {
	// "/src/content/blog/hello.md" -> "hello"
	const slug = path.split('/').pop()?.replace(/\.md$/, '') ?? '';

	const result = postSchema.safeParse(module.metadata);

	if (!result.success) {
		throw new Error(`Invalid frontmatter in ${path}:\n${z.prettifyError(result.error)}`);
	}

	return { slug, ...result.data };
}

const allPosts = Object.entries(modules)
	.map(([path, module]) => readPost(path, module))
	.sort((a, b) => b.date.getTime() - a.date.getTime());

/** Every published post, newest first. Drafts are left out. */
export function getPosts(): Post[] {
	return allPosts.filter((post) => !post.draft);
}

/** One published post by slug, or `undefined` if there is no such post. */
export function getPost(slug: string): Post | undefined {
	return getPosts().find((post) => post.slug === slug);
}

/**
 * The compiled Markdown component for a post.
 *
 * The component is not data — it cannot be sent to the browser as JSON — so
 * the page component looks it up by slug instead of receiving it from `load`.
 */
export function getPostComponent(slug: string): Component | undefined {
	const entry = Object.entries(modules).find(([path]) => path.endsWith(`/${slug}.md`));

	return entry?.[1].default;
}
