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
- **The timestamps** are text, and the schema says which text. The end of the next section explains
  why, and shows the database refusing a timestamp that is not in our format.

## 3. Apply it

Wrangler applies migrations with one command. Add the scripts to `package.json`, so you do not have
to remember the rest of the command. In the `scripts` block of `package.json`, add these two lines
after the `"gen"` line:

```json
"db:migrate": "wrangler d1 migrations apply get-ask --local",
"db:seed": "wrangler d1 execute get-ask --local --file=scripts/seed.sql",
"db:query": "wrangler d1 execute get-ask --local --command"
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
		"db:seed": "wrangler d1 execute get-ask --local --file=scripts/seed.sql",
		"db:query": "wrangler d1 execute get-ask --local --command"
	},
```

(The `db:seed` script is used in section 4, and `db:query` in sections 3, 4 and 5, but it is easier
to add all three lines at once.)

The `db:query` script ends in `--command` with nothing after it. That is deliberate: whatever you
write after the script name is the SQL. Give it a query and it runs it against the local database:

```sh
npm run db:query -- "SELECT name FROM sqlite_master WHERE type = 'table'"
```

Note the `--` before the query. It tells npm "everything after this belongs to the script, not to
npm", so the quoted SQL reaches Wrangler intact.

Then run it:

```sh
npm run db:migrate
```

Wrangler asks whether it may take the database offline while it migrates — the same thing it does
to a real database — so answer `y` and press Enter:

```text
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
npm run db:query -- "SELECT name FROM sqlite_master WHERE type = 'table'"
```

```text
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

```text
✅ No migrations to apply!
```

### Timestamps

SQLite has no date type. Everything is a string, and the strings you can put in a date column are
whatever the program that wrote them felt like putting there: `2026-11-18 10:30:58`,
`2026-11-18T10:30:58Z`, `2026-11-18T10:30:58.720Z`, `November 18, 2026`. The database cannot tell
them apart, and it will happily compare two of them as text.

So we pick one format and make the schema enforce it. Every timestamp in this database is **ISO 8601
in UTC, with milliseconds**:

```text
2026-11-18T10:30:58.720Z
```

The `Z` says UTC. The milliseconds are what JavaScript's `Date.toISOString()` produces, so the two
halves of this project — the SQL and the TypeScript — write the same string without anybody having
to convert between them.

The enforcement is a `CHECK` constraint on every timestamp column:

```sql
created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
	CHECK (created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at))
```

Read it as: _this column is fine if the database can turn it back into itself._ `strftime` formats
a date-time value, and if the value is not a date-time value it returns `NULL` instead of a string.
The `IS` is doing the work — in SQLite, `=` with a `NULL` on either side gives `NULL`, and a
`CHECK` constraint only fails when the expression is _false_, so `NULL` would let anything through.
`IS` compares `NULL` to `NULL` and says yes.

That means the constraint catches two different things. This one is a perfectly good timestamp in
SQLite's own format — it is simply not _our_ format:

```sh
npm run db:query -- "INSERT INTO request_log (ip_hash, route, created_at) VALUES ('x', '/up-to-date', '2026-11-18 10:00:00')"
```

```text
✘ [ERROR] CHECK constraint failed: created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at): SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_CHECK)
```

And this one is not a date at all — the 45th of January does not exist, and the constraint knows it:

```sh
npm run db:query -- "INSERT INTO request_log (ip_hash, route, created_at) VALUES ('x', '/up-to-date', '2026-13-45T10:00:00.000Z')"
```

```text
✘ [ERROR] CHECK constraint failed: created_at IS strftime('%Y-%m-%dT%H:%M:%fZ', created_at): SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_CHECK)
```

Two things this buys us. First, a reader — a person in the Local Explorer, a support engineer with a
query — can tell what every timestamp means without being told. Second, and more important, it
closes the trap that text comparison sets: **timestamps are compared as text**, so two formats in
one column do not compare correctly. `'2026-11-18T09:00:00.000Z' > '2026-11-18 10:00:00'` is
_true_, even though the first timestamp is an hour earlier — `T` sorts after a space. A token that
expired this morning would still look valid for the rest of the day. Chapter 10 writes an expiry
date, and this is what stops it from writing it in a different format from everything else.

One more thing worth knowing, because the obvious way to write this does not work. A `GLOB` pattern
would read more like a pattern:

```sql
CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9].[0-9][0-9][0-9]Z')
```

but SQLite allows at most **ten** character classes in a `GLOB` pattern. This one has seventeen, and
the database refuses to run it at all:

```text
✘ [ERROR] LIKE or GLOB pattern too complex: SQLITE_ERROR
```

And even if it fitted, it would only check the _shape_ of the value: `2026-13-45T99:99:99.000Z`
matches it perfectly. The `strftime` round trip checks the date as well.

> If you applied this chapter before the format was settled, your local database still has the old
> columns. Delete it and start again — section 5 has the command. Nothing is lost; the database is
> a file that gets rebuilt from the migrations and the seed.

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
	'2026-11-16T09:00:00.000Z'
);
```

The `db:seed` script you added in section 3 runs it:

```sh
npm run db:seed
```

```text
🌀 Executing on local database get-ask (00000000-0000-0000-0000-000000000000) from .wrangler/state/v3/d1:
🚣 1 command executed successfully.
```

Check it landed:

```sh
npm run db:query -- "SELECT title FROM announcements"
```

```text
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

The date in that row is in the format the schema insists on: ISO 8601, UTC, milliseconds. Write it
any other way and the insert is refused.

## 5. Looking at the database

We have four tables and one row of data. Seeing that without writing a query for it every time is
the whole point of a database browser, so this section covers the three ways to look.

### The Local Explorer

Cloudflare ships a browser-based SQL Studio for local development. It is called the **Local
Explorer**, and it is the same experience you get in the Cloudflare dashboard for a deployed D1
database: a table browser, a grid you can edit, and a query editor.

It is served by Wrangler, at a path under the dev server. To open it, build the app and run the
preview server:

```sh
npm run build
npm run preview
```

Then open this in your browser:

```text
http://localhost:4173/cdn-cgi/local/explorer
```

Three things worth knowing before you go looking for it:

- **It is a Wrangler feature, not a SvelteKit one.** The explorer is served by `wrangler dev`, and
  `npm run preview` is what runs that. It is not there under `npm run dev`, which runs Vite's dev
  server instead. If you are following along with `npm run dev` open in another window, that is why
  you cannot find it.
- **It needs a build first.** `npm run preview` runs the built worker from
  `.svelte-kit/cloudflare/_worker.js`, so run `npm run build` before it. The checkpoint at the end of
  this chapter runs the build anyway.
- **It needs Wrangler 4.118.0 or newer.** The version this project uses is newer than that, so
  there is nothing to do — but if you are on an older Wrangler and see a 404, check
  `npx wrangler --version` first.

Now open it. You land on a page with a sidebar listing everything the local server has: **D1
Databases**, **KV Namespaces**, **R2 Buckets**, **Workflows**, and more. Under **D1 Databases**
there is one database, **DB**. Click it, and you get the tables: `announcements`, `audit_log`,
`request_log` and `waitlist_signups`. Click `announcements` and you see the seeded row in a grid,
with the columns as headings and the values underneath.

From there you can do more than look:

- **Add row** and **Delete row** insert and remove rows without writing SQL.
- **Edit Schema** opens the table's structure — every column with its type, whether it is nullable,
  its default, the constraints, and the indexes. There is an **Add Column** button there too.
- **New Query** opens a SQL editor. You type a query, press **Run**, and the result appears below
  as a grid, with the columns as headings. The status bar along the bottom shows how long the query
  took and how many rows it read, which is handy later when you want to know whether an index is
  doing its job. There is an **Export** button next to it, to save the result.

The editor has the usual conveniences — the keywords are coloured as you type, and there is a
**Format** button to tidy the query before you run it.

One warning: this edits the same database the app reads from, and the local database is throwaway
state. So feel free to poke at it.

If you delete a row by accident, `npm run db:seed` puts the data back. If you delete a _table_ —
the explorer has a **Delete Table** button — then `npm run db:migrate` will not bring it back,
because Wrangler still believes that migration has been applied. Delete the local database
instead, and apply the migration again:

```sh
rm -rf .wrangler/state/v3/d1
npm run db:migrate
npm run db:seed
```

That is the reset button for the whole local database. Nothing you do to it is permanent.

### The database file itself

The explorer is a convenience. The real thing underneath is a SQLite file, and you can open it in
any SQLite tool — DB Browser for SQLite, TablePlus, DBeaver, or the `sqlite3` command line
program.

Find it with:

```sh
ls .wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite
```

That prints two files:

```text
.wrangler/state/v3/d1/miniflare-D1DatabaseObject/9ba2b04bf514d9facfd57ed57d849e77241a7adc99d1c1545d06688b43d84248.sqlite
.wrangler/state/v3/d1/miniflare-D1DatabaseObject/metadata.sqlite
```

The long one is your database. The other, `metadata.sqlite`, is bookkeeping for the storage engine
and is not interesting.

The long name in the middle is a hash Wrangler generates from the database's id. It is stable for
this project, but do not write it into a script — look the file up like this every time instead:

```sh
ls .wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite | grep -v metadata
```

Two things to know about it:

- **There is no file until you have migrated.** `npm run db:migrate` creates it. Before that, the
  directory is empty.
- **It is in write-ahead log mode**, which is how SQLite lets a reader and a writer work at the
  same time. If the dev server is running and you open the file in a GUI, open it read-only, or
  you may get a lock error.

This is the path to use when you want to look at the data while `npm run dev` is running, without
stopping to build anything.

### Exporting it

If you want the shape of the database as text — to read it, to paste into a message, or to move it
somewhere else — export it:

```sh
npx wrangler d1 export get-ask --local --output=database.sql
```

That writes a `.sql` file with the schema and the data. The same command without `--local`
exports the real database in Cloudflare, which is how you would get a copy of production to look at
on your own machine.

## 6. Update the status tables

This chapter is done, so the status table in `README.md` changes. Find this row:

```text
| 08      | Database schema                                                   | planned |
```

and replace it with:

```text
| 08      | [Database schema](docs/08-database-schema.md)                     | done    |
```

In `docs/README.md`, the chapter table already lists chapter 08 — it only needs the link. Replace:

```text
| 08  | Database schema                                              | Tables, migrations, seed data                                                      |
```

with:

```text
| 08  | [Database schema](08-database-schema.md)                     | Tables, migrations, seed data                                                      |
```

Then update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 08–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 09–15 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 7. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. Then look at the database one more time:

```sh
npm run db:query -- "SELECT name FROM sqlite_master WHERE type = 'table'"
```

## 8. Commit

```sh
git add -A
git commit -m "feat: add the database schema and some seed data"
```

That is the end of chapter 08. Next: [Chapter 09 — Waitlist form](09-waitlist-form.md).
