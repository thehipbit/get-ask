# Chapter 14 — Testing

**What you will build:** the test suites for the parts of the site that are not the marketing copy:
the server modules behind the waitlist, the smaller server modules, and the components that need a
browser.

**Time:** about 45 minutes.

> This chapter assumes chapter 13 is done.

---

## 1. The brief

The site is an accessibility tool, and its own test story is part of that promise. Chapter 13 added
the axe checks that run against the homepage. Those are the automated half of the accessibility
story, and they are only as good as the code they run against.

But an axe check on the homepage is a check that lives in one file. The rest of the site — the waitlist
action, the announcement list, the confirmation flow — has no coverage at all. And the component tests
we do have cover two components and one page.

So the gap is not "tests are missing". The gap is "the interesting logic is untested".

This chapter closes that gap for the server side, and adds the component tests around it: one that
writes the document head, and one that covers the success message the waitlist form shows.

## 2. The seam

The app reaches the database through one module, `src/lib/server/db.ts`:

```ts
import { env } from 'cloudflare:workers';

export function db(): D1Database {
	return env.DB;
}
```

A mock database is needed for testing: the real `env.DB` binding is the Worker's D1 binding, tied to
the live Cloudflare environment, so it can't be swapped out during a test.

The problem is that the database itself is not mockable in place. The `cloudflare:workers` module is
provided by the Cloudflare adapter as a virtual module, and Vitest cannot intercept a virtual
module, so this fails:

```ts
vi.mock('cloudflare:workers', () => ({ env: { DB: fakeDatabase } }));
// Error: Cannot access cloudflare:workers in a prerenderable route
```

The fix is to mock the module we own — the one that _returns the database_:

```ts
// src/lib/server/waitlist.spec.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmWithToken, signUp } from './waitlist.js';
import { resetTestDatabase, testDatabase } from '#lib/testing/d1.js';

vi.mock('#lib/server/db.js', async () => {
	const { testDatabase } = await import('#lib/testing/d1.js');

	return { db: () => testDatabase() };
});

beforeEach(() => resetTestDatabase());
```

Production code does not change. We just need to mock the module that returns the database instead
of trying to mock the virtual module provided by the Cloudflare adapter.

## 3. A fake database

Mocking the seam is only useful if something pretends to be the database. Two choices:

1. Hand-write an in-memory object with the methods the tests need.
2. Back the fake with SQLite, and run the real migrations against it.

The second is the better tutorial choice, because the migrations are the contract. A fake object
written by hand will drift from the schema the moment somebody adds a column; a fake backed by
SQLite does not.

Node 22 ships `node:sqlite`, so the fake can be a real database. The two things to know:

- The migrations are read with `import.meta.glob` and `?raw`, so the test applies exactly the SQL that
  shipped in `migrations/`:

```ts
const migrations = import.meta.glob('/migrations/*.sql', {
	eager: true,
	query: '?raw',
	import: 'default'
}) as Record<string, string>;

for (const path of Object.keys(migrations).sort()) {
	sqlite.exec(migrations[path]);
}
```

- The fake implements the slice of the D1 statement API the app uses. D1 lets you call `run`,
  `first` and `all` on a statement directly, or after `bind`; the fake does the same:

```ts
export type TestStatement = {
	bind: (...args: SQLInputValue[]) => TestStatement;
	run: () => Promise<{ success: true; meta: { changes: number } }>;
	first: <T = Record<string, unknown>>() => Promise<T | null>;
	all: <T = Record<string, unknown>>() => Promise<{ results: T[] }>;
};
```

A note for the reader: `node:sqlite` is marked experimental on Node 22, so the test output carries a
warning. That is a property of the runtime, not of the fake.

## 4. Testing the waitlist

`src/lib/server/waitlist.ts` is the module with the most opinions in it: validation, consent, rate
limiting, idempotency, token hashing, expiry. Each of those is a behaviour worth a test.

```ts
// src/lib/server/waitlist.spec.ts
describe('the waitlist', () => {
	it('refuses an email that is not an email address', ...);
	it('refuses a signup that has no consent', ...);
	it('records a pending signup and the email that goes with it', ...);
	it('does not write anything when the consent is missing', ...);
	it('does not send a second confirmation to an address that confirmed', ...);
	it('refuses a sixth attempt from the same address inside the window', ...);
	it('confirms an address with the token from the email', ...);
	it('refuses to confirm a token that has expired', ...);
});
```

The tests read what the module wrote, the way a reader would: the confirmation token comes out of the
body of the email in the outbox, not out of the code that made it.

```ts
const { results: outbox } = await db
	.prepare('SELECT body FROM email_outbox')
	.bind()
	.all<{ body: string }>();
const token = outbox[0]?.body.match(/token=([A-Za-z0-9_-]+)/)?.[1];
```

The rate limit test is the one that shows why the fake is worth building rather than hand-writing: five
attempts from one address, and the sixth is refused.

## 5. Testing the smaller modules

Two more server modules are small but load-bearing, and both are easy to leave out of a first test pass.

```ts
// src/lib/server/announcements.spec.ts
// src/lib/server/mail.spec.ts
```

The announcements module is a `SELECT … ORDER BY published_at DESC` and a map; the test inserts two
rows and expects the newer one first.

The mail module writes to the outbox; the test reads the row back.

## 6. Testing the components

The component test runner was set up in chapter 00 and exercised in chapter 13; chapter 14 uses it
for a page component that renders into the document head.

```ts
// src/lib/components/Seo.svelte.test.ts
import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Seo from './Seo.svelte';

test('writes the title, description and canonical URL into the head', async () => {
	await render(Seo, { title: 'Why we are building ASK', ... });

	const title = document.querySelector('title');
	expect(title?.textContent).toBe('Why we are building ASK — ASK');
	// …
});
```

The rest of the component suite already exists: the header toggle, the waitlist form's focus moves,
the axe checks. Chapter 13 added the axe checks; this chapter adds the component tests for the head,
and for the success message the waitlist form shows after a good signup.

## 7. Update the status tables

Mark chapter 14 as done.

In `README.md`, in the **Status** table, replace the row for chapter 14:

```text
| 14      | Testing                                                           | planned |
```

with:

```text
| 14      | [Testing](docs/14-testing.md)                                     | done    |
```

And move the rows for the chapters after it down by one, so the unwritten ones read 15, 16 and 17:

```text
| 15      | End-to-end tests                                                  | planned |
| 16      | CI and hooks                                                      | planned |
| 17      | Deploy                                                            | planned |
```

In `docs/README.md`, in the chapter table, replace the row for chapter 14:

```text
| 14  | Testing                                                | Unit, component and end-to-end test suites                                         |
```

with:

```text
| 14  | [Testing](14-testing.md)                              | Unit, component and end-to-end test suites                                         |
```

And update the sentence that says which chapters are not written yet:

```text
Chapters 14–16 are not written yet. Each one will land here as a commit.
```

becomes:

```text
Chapters 15–17 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 8. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass.

`npm test` runs two projects: the unit tests in Node, and the component tests in Chromium through the
browser mode. The axe checks are part of the component project, so they run there too.

Then run the unit tests on their own, the way a CI pipeline would:

```sh
npm run test:unit -- --run
```

## 9. Commit

```sh
git add -A
git commit -m "feat: add the test suites"
```

That is the end of chapter 14. Next: [Chapter 15 — End-to-end tests](15-end-to-end-tests.md).
