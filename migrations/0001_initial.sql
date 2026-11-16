-- The waitlist.
--
-- One row per person who signs up. The address is unique, so signing up twice
-- is not two rows: the form updates the row that is already there.
CREATE TABLE waitlist_signups (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	email TEXT NOT NULL UNIQUE,
	status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed')),
	-- The hash of the confirmation token, never the token itself.
	token_hash TEXT,
	token_expires_at TEXT,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	confirmed_at TEXT,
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
	published_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX announcements_published_at_idx ON announcements (published_at DESC);

-- One row per form submission, used to rate limit the form.
CREATE TABLE request_log (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	ip_hash TEXT NOT NULL,
	route TEXT NOT NULL
);

CREATE INDEX request_log_lookup_idx ON request_log (ip_hash, route, created_at);

-- A record of what happened, for support and for the audit trail.
CREATE TABLE audit_log (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	event TEXT NOT NULL,
	detail TEXT
);
