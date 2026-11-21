-- The outbox: every email the site wants to send.
--
-- We do not have a mail provider yet, so the confirmation email is written
-- to this table instead of being sent. That gives us two things:
--
-- 1. the email is on the record, so the tutorial can read the confirmation
--    link out of the database and click it;
-- 2. the sending of the email is a separate step from the writing of it,
--    which is the shape chapter 16 uses when a real provider is wired up.
--
-- A new migration, not an edit to an old one: migrations are a history.
CREATE TABLE email_outbox (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	recipient TEXT NOT NULL,
	subject TEXT NOT NULL,
	body TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
		CHECK (created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at)),
	-- When the email was actually handed over to the mail provider. NULL
	-- means it is still waiting to be sent.
	sent_at TEXT
		CHECK (sent_at IS strftime('%Y-%m-%dT%H:%M:%fZ', sent_at))
);

CREATE INDEX email_outbox_recipient_idx ON email_outbox (recipient, created_at DESC);
