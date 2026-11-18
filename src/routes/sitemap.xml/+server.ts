import { getPosts } from '#lib/content/posts.js';
import { site } from '#lib/config.js';
import { escapeXml } from '#lib/utils/xml.js';

/**
 * The sitemap: the list of every page on the site.
 *
 * Search engines read it to find out what exists. It is generated at build
 * time, because the list of pages changes only when we change the code.
 */
export const prerender = true;

/** The pages that are not blog posts. */
const pages = [
	{ path: '/', priority: '1.0' },
	{ path: '/blog', priority: '0.8' },
	{ path: '/up-to-date', priority: '0.5' },
	{ path: '/about', priority: '0.3' },
	{ path: '/privacy', priority: '0.3' },
	{ path: '/terms', priority: '0.3' }
];

export function GET() {
	const urls: string[] = [];

	for (const page of pages) {
		const location = escapeXml(new URL(page.path, site.url).href);

		urls.push(
			[
				'\t<url>',
				`\t\t<loc>${location}</loc>`,
				`\t\t<priority>${page.priority}</priority>`,
				'\t</url>'
			].join('\n')
		);
	}

	for (const post of getPosts()) {
		const location = escapeXml(new URL(`/blog/${post.slug}`, site.url).href);

		urls.push(
			[
				'\t<url>',
				`\t\t<loc>${location}</loc>`,
				`\t\t<lastmod>${post.date.toISOString()}</lastmod>`,
				'\t</url>'
			].join('\n')
		);
	}

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;

	return new Response(body, {
		headers: { 'Content-Type': 'application/xml; charset=utf-8' }
	});
}
