import { db } from '#lib/server/db.js';

/**
 * An announcement on the "Up to Date" page.
 *
 * Announcements live in the database, not in a folder of Markdown files: they
 * are written when something happens, and publishing one should not need a
 * rebuild of the site.
 */
export type Announcement = {
	/** The slug the announcement was published under. */
	slug: string;
	/** The headline. */
	title: string;
	/** The body, as plain text. */
	body: string;
	/** When it was published. */
	publishedAt: Date;
};

/**
 * Every announcement, newest first.
 *
 * The order comes from the database, not from the code: `ORDER BY
 * published_at DESC` matches the index on the column, so the page does not
 * have to sort anything itself.
 */
export async function getAnnouncements(): Promise<Announcement[]> {
	const rows = await db()
		.prepare(
			`SELECT slug, title, body, published_at
			 FROM announcements
			 ORDER BY published_at DESC`
		)
		.all<{ slug: string; title: string; body: string; published_at: string }>();

	return rows.results.map((row) => ({
		slug: row.slug,
		title: row.title,
		body: row.body,
		publishedAt: new Date(row.published_at)
	}));
}
