import { getPosts } from '#lib/content/posts.js';
import { site, siteLanguage } from '#lib/config.js';
import { toRfc822 } from '#lib/utils/date.js';
import { escapeXml } from '#lib/utils/xml.js';

/**
 * The feed: the same posts as the blog, in a format a feed reader understands.
 *
 * RSS is a plain XML document with a fixed shape. We write it by hand rather
 * than pull in a library, because the shape is small and the posts are already
 * in one place.
 */
export const prerender = true;

export function GET() {
	const items = getPosts().map((post) => {
		const link = escapeXml(new URL(`/blog/${post.slug}`, site.url).href);

		return [
			'\t\t<item>',
			`\t\t\t<title>${escapeXml(post.title)}</title>`,
			`\t\t\t<link>${link}</link>`,
			`\t\t\t<guid isPermaLink="true">${link}</guid>`,
			`\t\t\t<pubDate>${toRfc822(post.date)}</pubDate>`,
			`\t\t\t<description>${escapeXml(post.summary)}</description>`,
			'\t\t</item>'
		].join('\n');
	});

	const feedUrl = escapeXml(new URL('/rss.xml', site.url).href);

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
\t<channel>
\t\t<title>${escapeXml(site.title)}</title>
\t\t<link>${escapeXml(site.url)}</link>
\t\t<description>${escapeXml(site.description)}</description>
\t\t<language>${siteLanguage}</language>
\t\t<atom:link href="${feedUrl}" rel="self" type="application/rss+xml" />
${items.join('\n')}
\t</channel>
</rss>
`;

	return new Response(body, {
		headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' }
	});
}
