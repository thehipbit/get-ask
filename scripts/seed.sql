-- Seed data for the local database.
--
-- This file is not a migration: migrations describe the shape of the database,
-- and this describes the data we want in it while we are working on it.
--
-- Run it with:
--
--   npm run db:seed

-- The first announcement, so the "Up to Date" page has something to show.
INSERT OR REPLACE INTO announcements (slug, title, body, published_at)
VALUES (
	'first-announcement',
	'The waitlist is open',
	'Join the waitlist on this page and we will email you once to confirm your address, and once more when ASK is ready to try.',
	'2026-11-16T09:00:00.000Z'
);
