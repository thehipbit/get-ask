# Chapter 07 — Cloudflare and D1

**What you will build:** the database. A D1 binding in the Cloudflare configuration, a local copy
of the database on your own machine, and one small module that lets the app talk to it.

**Time:** about 30 minutes.

> This chapter assumes chapter 06 is done, including its `npm install`.

---

## 1. What D1 is

**D1 is SQLite, hosted by Cloudflare.** There is no database server to install and no connection
string to keep safe: Cloudflare runs the database for you, close to the people who use it, and you
talk to it with ordinary SQL.

A **binding** is the name your code uses to reach it. You declare the binding once, in
`wrangler.jsonc`, and from then on `env.DB` is a database — on your machine, in the preview, and in
production. The code does not change when the code moves.

The site needs one database: the waitlist in chapter 09, and the announcements in chapter 11. This
chapter gets it wired up, and nothing more.

## 2. The binding

Add the database to `wrangler.jsonc`:

```jsonc
{
	"$schema": "./node_modules/wrangler/config-schema.json",
	"name": "get-ask",
	"compatibility_date": "2026-11-15",
	"compatibility_flags": ["nodejs_als"],
	"main": ".svelte-kit/cloudflare/_worker.js",
	"assets": {
		"binding": "ASSETS",
		"directory": ".svelte-kit/cloudflare"
	},
	"workers_dev": true,
	"preview_urls": true,
	"d1_databases": [
		{
			"binding": "DB",
			"database_name": "get-ask",
			"database_id": "00000000-0000-0000-0000-000000000000"
		}
	]
}
```

Three things in that block:

- **`binding`** — the name in your code. `env.DB` is this binding.
- **`database_name`** — the name of the database in your Cloudflare account.
- **`database_id`** — the id Cloudflare hands out when the database is created. At this point in
  the tutorial it is a placeholder, because the real database is created in chapter 17. Locally the
  id is not used at all: the local database is a file on your own machine.

## 3. The types

Wrangler can read `wrangler.jsonc` and write the types of everything in it. Run it:

```sh
npm run gen
```

The script runs `wrangler types`, and it rewrites `worker-configuration.d.ts`. Before this chapter
that file described one binding:

```ts
interface __BaseEnv_Env {
	ASSETS: Fetcher;
}
```

and now it describes two:

```ts
interface __BaseEnv_Env {
	DB: D1Database;
	ASSETS: Fetcher;
}
```

That is the whole point: `env.DB` is now typed as a database, so a typo in a query is caught by
`npm run check` instead of at runtime.

Nothing to commit here. `worker-configuration.d.ts` is generated, and chapter 00 put it in
`.gitignore`. It is rebuilt by `npm run build`, `npm run check` and `npm run prepare`.

## 4. The local database

There is no database yet — not in Cloudflare, and not on your machine. Wrangler can make a local one
on the spot:

```sh
npm exec -- wrangler d1 execute get-ask --local --command "SELECT 1 AS one"
```

Two things to notice:

- **`--local`** is what makes it local. Without it, Wrangler would talk to the real database in
  Cloudflare — which needs an account, and is not what you want while writing code.
- The database is a file under `.wrangler/state/v3/d1/`, which chapter 00 already put in
  `.gitignore`. The local database and the one
  `npm exec -- wrangler d1 execute get-ask --local --command "…"` uses are the same file, so you
  can look at the data with a SQL command and see it in the app.

Wrangler prints a banner with its version first, and a few lines about the remote database. Those
change from release to release, so ignore them and look for these lines — the stable part of the
output:

```text
🌀 Executing on local database get-ask (00000000-0000-0000-0000-000000000000) from .wrangler/state/v3/d1:
🚣 1 command executed successfully.
```

And then the answer itself:

```text
[
  {
    "results": [
      {
        "one": 1
      }
    ],
    "success": true,
    "meta": {
      "duration": 0
    }
  }
]
```

One note about the command: `npm exec --` runs the `wrangler` binary from `node_modules`, so you
use the version this project pinned, not whatever is newest. The database name (`get-ask`) is the
first argument, and `--command` says what to run.

## 5. Talking to the database

Now the app side. Create `src/lib/server/db.ts`:

```ts
import { env } from 'cloudflare:workers';

/**
 * The D1 database.
 *
 * `cloudflare:workers` is a module the Cloudflare adapter provides. In
 * development it points at a local copy of the database; in production it
 * points at the real one. The code that uses it is the same either way.
 *
 * This file lives in `src/lib/server/` on purpose. SvelteKit refuses to let
 * code in the browser import anything from that folder, so the database can
 * never be reached from client-side code by accident.
 */
export function db(): D1Database {
	return env.DB;
}
```

`cloudflare:workers` is a module the Cloudflare adapter provides:

- In development, the adapter starts Wrangler's platform proxy, and `env` points at the **local**
  database — the same one from the previous section.
- In production, `env` points at the **real** database.

Either way, the import is the same and the code is the same.

The folder matters too: `src/lib/server/` is server-only. SvelteKit refuses to let code in the
browser import anything from it, so the database cannot be reached from client-side code by
accident. The refusal happens during `npm run build` — `npm run check` will not catch it, because
the check never looks at what ends up in the browser bundle.

## 6. Prove it

A binding that is wired up but never used is a binding you cannot trust. Make a page that uses it.

Create `src/routes/db-check/+page.server.ts`:

```ts
import { db } from '#lib/server/db.js';

export async function load() {
	const row = await db().prepare('SELECT 1 AS one').first<{ one: number }>();

	return { row };
}
```

And `src/routes/db-check/+page.svelte`:

<!-- prettier-ignore -->
```svelte
<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<h1>Database check</h1>
<p>The database answered: {data.row?.one}</p>
```

Start the dev server:

```sh
npm run dev
```

and open <http://localhost:5173/db-check>. The page says:

```text
Database check
The database answered: 1
```

The app asked the database a question and got an answer back.

Two things about this route are worth knowing:

- **It is a server load.** `+page.server.ts` runs on the server only, which is where a database
  belongs. The browser never sees the connection.
- **It is not prerendered.** There is no `export const prerender = true` here, so SvelteKit
  renders the page on demand. That is not an accident: a page that reads the database cannot be
  rendered ahead of time, because the answer is not known until somebody asks. Every route that
  uses the database in chapters 09 and 11 works the same way.

If you add `export const prerender = true` to this route to see what happens, `npm run build`
fails with:

```text
Error: Cannot access cloudflare:workers in a prerenderable route
```

Take the line out again before you go on.

Stop the dev server with <kbd>Ctrl</kbd>+<kbd>C</kbd> before you run the checkpoint.

## 7. Remove the proof

The page exists to prove the wiring, and nothing else. The pages that really use the database
arrive in chapters 09 and 11, so delete it:

```sh
rm -r src/routes/db-check
```

The route was never committed, so it is not in git yet — `rm -r` deletes the files. (If you would
rather use git for this, `git add src/routes/db-check` and then
`git rm -r src/routes/db-check` does the same thing.)

`src/lib/server/db.ts` stays. It is the one place that knows how to reach the database.

## 8. The rules

Four rules, which the next chapters follow without repeating them:

1. **Database code lives in `src/lib/server/`.** Client-side code cannot import it.
2. **A route that reads the database is never prerendered.** No `export const prerender = true`.
3. **The local database is the one in `.wrangler/state/v3/d1/`.** The command
   `npm exec -- wrangler d1 execute get-ask --local --command "…"` and the dev server see the same
   data.
4. **`--local` means local.** Without it, Wrangler talks to Cloudflare, which needs an account and
   a real database id. That is chapter 17.

## 9. Update the status tables

This chapter is done, so the status table in `README.md` changes. Find this row:

```text
| 07      | Cloudflare and D1                                                 | planned |
```

and replace it with:

```text
| 07      | [Cloudflare and D1](docs/07-cloudflare-and-d1.md)                 | done    |
```

In `docs/README.md`, the chapter table already lists chapter 07 — it only needs the link. Replace:

```text
| 07  | Cloudflare and D1                                            | Local D1 development against a real database                                       |
```

with:

```text
| 07  | [Cloudflare and D1](07-cloudflare-and-d1.md)                 | Local D1 development against a real database                                       |
```

Then update the sentence about which chapters exist. In `docs/README.md`, replace:

```text
Chapters 07–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 08–15 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 10. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass. The build runs `wrangler types` first, so it needs the binding to be in
`wrangler.jsonc` — if you see a type error about `env.DB`, run `npm run gen` and try again.

Then check the database one more time:

```sh
npm exec -- wrangler d1 execute get-ask --local --command "SELECT 1 AS one"
```

## 11. Commit

```sh
git add -A
git commit -m "feat: add the D1 binding and talk to the database"
```

That is the end of chapter 07. Next: [Chapter 08 — Database schema](08-database-schema.md).
