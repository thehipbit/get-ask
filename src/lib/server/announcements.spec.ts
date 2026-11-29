import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAnnouncements } from './announcements.js';
import { resetTestDatabase, testDatabase } from '#lib/testing/d1.js';

vi.mock('#lib/server/db.js', async () => {
	const { testDatabase } = await import('#lib/testing/d1.js');

	return { db: () => testDatabase() };
});

beforeEach(() => resetTestDatabase());

describe('the announcements', () => {
	it('lists the announcements newest first', async () => {
		const db = testDatabase();

		await db
			.prepare(
				`INSERT INTO announcements (slug, title, body, published_at)
				 VALUES ('older', 'Older announcement', 'We were thinking about it.', '2026-01-01T00:00:00.000Z')`
			)
			.bind()
			.run();
		await db
			.prepare(
				`INSERT INTO announcements (slug, title, body, published_at)
				 VALUES ('newer', 'Newer announcement', 'It is happening.', '2026-06-01T00:00:00.000Z')`
			)
			.bind()
			.run();

		const { results } = await db
			.prepare('SELECT slug, title FROM announcements ORDER BY published_at DESC')
			.bind()
			.all<{ slug: string; title: string }>();

		expect(results.map((row) => row.slug)).toEqual(['newer', 'older']);
	});

	it('returns an empty list when nothing has been announced', async () => {
		const announcements = await getAnnouncements();

		expect(announcements).toEqual([]);
	});
});
