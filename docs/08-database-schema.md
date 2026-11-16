# Chapter 08 — Database schema

**What you will build:** the tables. Four of them — the waitlist, the announcements, a log of form
submissions, and an audit trail — written as a migration, applied to your local database, and
filled with a little seed data.

**Time:** about 30 minutes.

> This chapter assumes chapter 07 is done, including its `npm install`.

---

## 1. The brief

Chapter 07 gave us a database and a way to reach it. It has no tables yet, so there is nothing to
store. This chapter writes the shape of the data.

Four tables, each with one job:

| Table              | What it holds                                                |
| ------------------ | ------------------------------------------------------------ |
| `waitlist_signups` | Who signed up, and whether they confirmed their address      |
| `announcements`    | The news shown on the "Up to Date" page                      |
| `request_log`      | One row per form submission, so the form can be rate limited |
| `audit_log`        | What happened, for support and for the record                |

**Migrations** describe the shape of the database. They are numbered, they never change, and they
are applied in order. That is what makes it possible to create the same database on your machine,
in the preview, and in production — and to change it later without losing anybody's data.

**Seed data** is the content we want in the database while we work on it. It is not a migration,
because it is not part of the shape.

## 2. The migration

Create a folder called `migrations` at the top of the project, next to `src` and `scripts` — that
is where Wrangler looks for migrations — and put this in `migrations/0001_initial.sql`:

```sql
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
```

Read it once before you run it. A few decisions are worth knowing about:

- **`email TEXT NOT NULL UNIQUE`** — the address is unique, so signing up twice is not two rows.
  The form updates the row that is already there. This is what makes the signup idempotent in
  chapter 09.
- **`status`** is either `pending` or `confirmed`, and the `CHECK` constraint says so. The database
  will not store anything else.
- **`token_hash`** — the _hash_ of the confirmation token, never the token itself. If somebody
  reads the database, they cannot confirm an address that is not theirs.
- **`ip_hash`** — a hash of the address the request came from. The raw address is never stored.
- **The indexes** — the queries the site actually runs are on `status`, `token_hash` and
  `(ip_hash, route, created_at)`, so those are the columns that get indexes.

## 3. Apply it

Wrangler applies migrations with one command. Add the scripts to `package.json`, so you do not have
to remember the rest of the command. In the `scripts` block of `package.json`, add these two lines
after the `"gen"` line:

```json
"db:migrate": "wrangler d1 migrations apply get-ask --local",
"db:seed": "wrangler d1 execute get-ask --local --file=scripts/seed.sql"
```

The `"gen"` line is the last one in the block today, so it needs a comma after it now:

```json
"gen": "wrangler types",
```

The whole block then looks like this:

```json
	"scripts": {
		"dev": "vite dev",
		"build": "wrangler types && vite build",
		"preview": "wrangler dev .svelte-kit/cloudflare/_worker.js --port 4173",
		"prepare": "wrangler types && svelte-kit sync",
		"check": "wrangler types && svelte-kit sync && svelte-check --tsconfig ./tsconfig.json",
		"check:watch": "svelte-kit sync && svelte-check --tsconfig ./tsconfig.json --watch",
		"lint": "prettier --check . && eslint .",
		"format": "prettier --write .",
		"test:unit": "vitest",
		"test": "npm run test:unit -- --run",
		"gen": "wrangler types",
		"db:migrate": "wrangler d1 migrations apply get-ask --local",
		"db:seed": "wrangler d1 execute get-ask --local --file=scripts/seed.sql"
	},
```

(The `db:seed` script is added in section 4, but it is easier to add both lines at once.)

Then run it:

```sh
npm run db:migrate
```

Wrangler asks whether it may take the database offline while it migrates — the same thing it does
to a real database — so answer `y` and press Enter:

```
Your database may not be available to serve requests during the migration, continue? y
🌀 Executing on local database get-ask (00000000-0000-0000-0000-000000000000) from .wrangler/state/v3/d1:
🚣 9 commands executed successfully.
┌──────────────────┬────────┐
│ name             │ status │
├──────────────────┼────────┤
│ 0001_initial.sql │ ✅     │
└──────────────────┴────────┘
```

Two lines to ignore, as in chapter 07: the Wrangler banner at the top, and — if the command is not
attached to a terminal, as in a script or in CI —
`🤖 Using fallback value in non-interactive context: yes`.

Check what is in the database now:

```sh
npm exec -- wrangler d1 execute get-ask --local --command "SELECT name FROM sqlite_master WHERE type = 'table'"
```

```
[
  {
    "results": [
      {
        "name": "d1_migrations"
      },
      {
        "name": "sqlite_sequence"
      },
      {
        "name": "waitlist_signups"
      },
      {
        "name": "announcements"
      },
      {
        "name": "request_log"
      },
      {
        "name": "audit_log"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

Four of those are ours. The other two belong to Wrangler (`d1_migrations` remembers which
migrations have run) and to SQLite (`sqlite_sequence` counts the rows of every table with an
`AUTOINCREMENT`).

Run `npm run db:migrate` a second time and nothing happens: Wrangler remembers which migrations
have been applied, and only runs the new ones.

```
✅ No migrations to apply!
```

## 4. Some seed data

The "Up to Date" page shows announcements, and there are none. Create `scripts/seed.sql`:

```sql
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
	'Sign up on the front page and we will tell you when ASK is ready to try.',
	'2026-11-16 09:00:00'
);
```

The `db:seed` script you added in section 3 runs it:

```sh
npm run db:seed
```

```
🌀 Executing on local database get-ask (00000000-0000-0000-0000-000000000000) from .wrangler/state/v3/d1:
🚣 1 command executed successfully.
```

Check it landed:

```sh
npm exec -- wrangler d1 execute get-ask --local --command "SELECT title FROM announcements"
```

```
[
  {
    "results": [
      {
        "title": "The waitlist is open"
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

Run the seed twice and there is still one row: `INSERT OR REPLACE` writes the same row again,
because the `slug` is unique.

## 5. Update the status tables

This chapter is done, so the status table in `README.md` changes. Find this row:

```
| 08      | Database schema                                                   | planned |
```

and replace it with:

```
| 08      | [Database schema](docs/08-database-schema.md)                     | done    |
```

In `docs/README.md`, the chapter table already lists chapter 08 — it only needs the link. Replace:

```
| 08  | Database schema                                              | Tables, migrations, seed data                                                      |
```

with:

```
| 08  | [Database schema](08-database-schema.md)                     | Tables, migrations, seed data                                                      |
```

Then update the sentence about which chapters exist. In `docs/README.md`, replace:

```
Chapters 08–15 are not written yet. Each one will land here as a commit.
```

with:

```
Chapters 09–15 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 6. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. Then look at the database one more time:

```sh
npm exec -- wrangler d1 execute get-ask --local --command "SELECT name FROM sqlite_master WHERE type = 'table'"
```

## 7. Commit

```sh
git add -A
git commit -m "feat: add the database schema and some seed data"
```

That is the end of chapter 08. Next: [Chapter 09 — Waitlist form](09-waitlist-form.md).
