-- The agreement.
--
-- The waitlist form asks people to agree to the terms and the privacy policy
-- before they sign up. This column is when they did.
--
-- A new migration, not an edit to 0001_initial.sql: migrations are a history of
-- what the database looked like, and they are never rewritten.
--
-- The CHECK keeps the timestamp in the same format as the ones in 0001.
ALTER TABLE waitlist_signups ADD COLUMN consented_at TEXT
	CHECK (consented_at IS strftime('%Y-%m-%dT%H:%M:%fZ', consented_at));
