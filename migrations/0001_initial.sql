-- The waitlist.
--
-- One row per person who signs up. The address is unique, so signing up twice
-- is not two rows: the form updates the row that is already there.
--
-- Every timestamp in this database is an ISO 8601 string in UTC, with
-- milliseconds: 2026-11-18T10:30:58.720Z. SQLite has no date type, so the
-- format is a promise the schema keeps, and the CHECK constraints below are
-- what keep it. See the "Timestamps" section of the chapter.
CREATE TABLE waitlist_signups (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	email TEXT NOT NULL UNIQUE,
	status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed')),
	-- The hash of the confirmation token, never the token itself.
	token_hash TEXT,
	token_expires_at TEXT
		CHECK (token_expires_at IS strftime('%Y-%m-%dT%H:%M:%fZ', token_expires_at)),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
		CHECK (created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at)),
	confirmed_at TEXT
		CHECK (confirmed_at IS strftime('%Y-%m-%dT%H:%M:%fZ', confirmed_at)),
	-- A hash of the address the signup came from, for rate limiting.
	ip_hash TEXT
);

CREATE INDEX waitlist_signups_status_idx ON waitlist_signups (status);
CREATE INDEX waitlist_signups_token_idx ON waitlist_signups (token_hash);

-- The announcements on the "Up to Date" page.
CREATE TABLE announcements (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	slug TEXT NOT NULL UNIQUE,
	title TEXT NOT NULL,
	body TEXT NOT NULL,
	published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
		CHECK (published_at IS strftime('%Y-%m-%dT%H:%M:%fZ', published_at))
);

CREATE INDEX announcements_published_at_idx ON announcements (published_at DESC);

-- One row per form submission, used to rate limit the form.
CREATE TABLE request_log (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
		CHECK (created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at)),
	ip_hash TEXT NOT NULL,
	route TEXT NOT NULL
);

CREATE INDEX request_log_lookup_idx ON request_log (ip_hash, route, created_at);

-- A record of what happened, for support and for the audit trail.
CREATE TABLE audit_log (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
		CHECK (created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at)),
	event TEXT NOT NULL,
	detail TEXT
);
