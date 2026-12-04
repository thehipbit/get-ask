# Chapter 15 — End-to-end tests

**What you will build:** the two paths where the site talks to the database — the waitlist form
and the double opt-in confirmation — tested from the browser down to the SQL.

**Time:** about 60 minutes.

> This chapter assumes chapter 14 is done.

---

## 1. The brief

Chapter 14 wrote unit tests for the server modules and component tests for the components. Both
kinds of test call the code under test directly: `signUp({ email, consent, clientAddress, origin })`,
`render(WaitlistForm, { form })`.

That leaves a gap. Between "a function was called" and "somebody signed up" there is a lot of
machinery:

- the browser checks the form before it sends anything;
- SvelteKit's action turns a POST into a result the page can show;
- the result travels back to the page, as a full page load or over `fetch`;
- the focus moves to the field that was wrong (chapter 13);
- the real D1 binding writes the row;
- the confirmation email lands in the outbox, and the link in it works.

A unit test can prove every one of those pieces. Only an end-to-end test proves that they fit
together.

So this chapter adds one suite, and it covers the two paths where the app talks to the database:

- the waitlist form on `/up-to-date`;
- the double opt-in confirmation on `/confirm`.

Nothing in this chapter changes the app. The tests are the whole output — which is the point: the
app already works, and now we know that it keeps working.

## 2. Playwright

The test runner is **Playwright**. It drives a real browser, and it can look at what the browser
showed the visitor, click what they clicked and read what came back.

Install it:

```sh
npm install --save-dev @playwright/test
```

Playwright drives a browser it downloads itself, so install the one we use:

```sh
npm run test:e2e:install
```

That is `playwright install chromium`. The browser lands in a cache outside the project, so it is
downloaded once per machine and not once per clone.

### The configuration

Create `playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test';

/**
 * The port the test server runs on.
 *
 * Not 4173: `npm run preview` uses that one, and a developer who has the
 * preview open should not have their own server taken away by a test run.
 */
const PORT = 4174;

/**
 * The local state directory the test server uses.
 *
 * Wrangler keeps the local database under `.wrangler/state`. A second
 * directory gives the tests a database of their own, so a test run never
 * touches the signups in the developer's own database.
 */
const PERSIST = '.wrangler/e2e';

export default defineConfig({
	testDir: 'e2e',

	/*
	 * The suite shares one database, so the tests run one after another.
	 * In parallel, one test could clear the tables while another test is
	 * halfway through a signup.
	 */
	workers: 1,
	fullyParallel: false,

	// A test that only fails on CI is a test that has not been run enough.
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,

	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',

	use: {
		baseURL: `http://localhost:${PORT}`,
		// Keep what a failed test did, so the failure can be watched step by
		// step instead of guessed at from the error message.
		trace: 'on-first-retry'
	},

	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

	/**
	 * The server the tests run against.
	 *
	 * Four commands, in this order:
	 *
	 * 1. build the app, so the tests run the same artifact that goes to
	 *    Cloudflare;
	 * 2. apply the migrations to the test database;
	 * 3. seed it, so the "Up to Date" page has an announcement on it;
	 * 4. serve the build with Wrangler, on its own port and with its own
	 *    state directory.
	 */
	webServer: {
		command: [
			'npm run build',
			`npm exec -- wrangler d1 migrations apply get-ask --local --persist-to ${PERSIST}`,
			`npm exec -- wrangler d1 execute get-ask --local --persist-to ${PERSIST} --file=scripts/seed.sql`,
			`npm exec -- wrangler dev .svelte-kit/cloudflare/_worker.js --port ${PORT} --persist-to ${PERSIST}`
		].join(' && '),
		url: `http://localhost:${PORT}`,
		timeout: 120_000,
		reuseExistingServer: !process.env.CI
	}
});
```

Five things in there are worth reading twice.

- **`testDir: 'e2e'`** — the tests live in their own folder, outside `src`. Vitest only looks in
  `src`, so the two runners never pick up each other's files.
- **`workers: 1`** — the suite shares one database. Two workers would be two tests writing to the
  same tables at the same time, and the reset in section 4 would pull the table out from under the
  other test.
- **`baseURL`** — `page.goto('/up-to-date')` is short because the host is already known. The same
  host is what the confirmation link in the email will point at, which matters in section 5.
- **`trace: 'on-first-retry'`** — Playwright records what the browser did, and keeps the recording
  when a test fails. The failure can be watched instead of guessed at.
- **`webServer`** — the server the tests run against, and the section below.

### The shape of a test

A test is a promise. Playwright gives the test a `page` — a browser tab — and the test drives it:

```ts
import { test, expect } from '@playwright/test';

test('signs somebody up and tells them to check their email', async ({ page }) => {
	await page.goto('/up-to-date');

	await page.getByLabel('Email address').fill('reader@example.com');
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();

	await expect(page.getByRole('status')).toContainText('check your email');
});
```

Two things to notice in the locators.

**They are written the way a visitor would say it.** `getByRole('button', { name: 'Join the
waitlist' })` finds the button by the text on it, and `getByLabel('Email address')` finds the
field by its label. A test written like that survives a redesign, because a redesign changes the
classes but not the words. A test written as `page.click('.btn-primary')` breaks on the first
change to the markup and tells nobody why.

**They use the roles the app already gave things.** `getByRole('status')` is the polite success
message — the one with `role="status"`, which a screen reader announces without interrupting.
`getByRole('alert')` is the assertive one, used for the errors. The tests therefore check the
accessibility of the app as a side effect of checking the behaviour: a message that stops being a
status breaks the test that reads it.

## 3. The server under test

The `webServer` block starts the app before the first test runs, and stops it when the last one
is done. It runs four commands, in this order.

**`npm run build`** — the tests run the production build, not the dev server. Three reasons: the
build is the artifact that goes to Cloudflare, so the tests run the same code that ships; the dev
server compiles pages on the fly, and a page that only works while something is being recompiled is
not a page that works; and a build is a build, so what the tests prove is what chapter 17 deploys.

**The migrations** — the test database starts empty, so the schema has to be applied to it first:

```sh
npm exec -- wrangler d1 migrations apply get-ask --local --persist-to .wrangler/e2e
```

**The seed** — so the "Up to Date" page has an announcement on it:

```sh
npm exec -- wrangler d1 execute get-ask --local --persist-to .wrangler/e2e --file=scripts/seed.sql
```

**The server** — the build, served by Wrangler:

```sh
npm exec -- wrangler dev .svelte-kit/cloudflare/_worker.js --port 4174 --persist-to .wrangler/e2e
```

### The database of its own

`--persist-to .wrangler/e2e` is the interesting flag. Without it, Wrangler keeps the local
database in `.wrangler/state`, and the tests would write into the database the developer is
working in: the signups from the tests would appear on the local site, and the rate limit would
start counting the tests.

With it, the tests get a second directory, and the two never meet. The developer can run the dev
server and the test suite at the same time, on the same machine, without either one touching the
other's data.

Both commands have to name the same directory. That is why `PERSIST` appears twice in the
configuration — once for the server, once for the helper that reads the database. Section 4 comes
back to this.

## 4. The database

The tests need to look at what the app wrote, and they need to start from a clean slate.

Create `e2e/database.ts`:

```ts
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

/**
 * The project root.
 *
 * The tests can be run from anywhere, so the paths to the project are worked
 * out from the file rather than from the working directory.
 */
const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * The state directory the test server uses.
 *
 * The same directory as in `playwright.config.ts`. The two cannot share one
 * constant — one is read by Wrangler and the other by Node — but they have to
 * be the same path, or the tests would read a different database from the one
 * the server writes to.
 */
const PERSIST = '.wrangler/e2e';

/** The database, as it is called in `wrangler.jsonc`. */
const DATABASE = 'get-ask';

/**
 * Run a SQL command against the database the test server uses.
 *
 * This runs the same Wrangler CLI the reader runs by hand, so there is no
 * second way of reaching the database that could drift from the first one.
 * `--json` makes the answer a JSON document instead of a table, which is the
 * one thing this helper needs from it.
 */
export async function query(sql: string): Promise<Record<string, unknown>[]> {
	const { stdout } = await exec(
		'npm',
		[
			'exec',
			'--',
			'wrangler',
			'd1',
			'execute',
			DATABASE,
			'--local',
			'--persist-to',
			PERSIST,
			'--json',
			'--command',
			sql
		],
		{ cwd: ROOT, maxBuffer: 10_000_000 }
	);

	// Wrangler answers with one entry per statement, each with its own rows.
	const answered = JSON.parse(stdout) as { results?: Record<string, unknown>[] }[];

	return answered.flatMap((entry) => entry.results ?? []);
}

/**
 * Clear the tables the waitlist writes to.
 *
 * The tests share one database, so each test starts with an empty one. The
 * announcements are left alone: they are seeded, and no test changes them.
 *
 * `request_log` is the table that matters most. It counts the attempts made
 * from one address, and every request in a test run comes from the same
 * address — so without this, the sixth test of a run would be turned away by
 * the rate limit because of the five before it.
 */
export async function resetWaitlist(): Promise<void> {
	await query(
		'DELETE FROM waitlist_signups; DELETE FROM request_log; DELETE FROM email_outbox; DELETE FROM audit_log;'
	);
}

/**
 * The email that was written for an address.
 *
 * There is no mail provider yet, so the confirmation email is a row in the
 * outbox table. The test reads the row the way a reader reads the email in
 * their inbox.
 */
export async function outboxFor(
	recipient: string
): Promise<{ subject: string; body: string } | null> {
	/*
	 * The address comes from the test, not from a visitor, so it is safe to
	 * put into the SQL. The CLI has no way of binding a parameter, which is
	 * the one thing a real query would want.
	 */
	const rows = await query(
		`SELECT subject, body FROM email_outbox WHERE recipient = '${recipient}' ORDER BY id DESC LIMIT 1`
	);

	const row = rows[0];

	return row ? { subject: String(row.subject), body: String(row.body) } : null;
}
```

The helper runs the same Wrangler CLI the reader runs by hand. That is deliberate: there is no
second way of reaching the database in the tests, so there is no second thing that can drift from
the first.

### Clearing the tables between tests

Create `e2e/fixtures.ts`:

```ts
import { test as base, expect } from '@playwright/test';
import { resetWaitlist } from './database.js';

/**
 * The test object every spec in this folder imports.
 *
 * The only difference from Playwright's own `test` is the fixture that clears
 * the database before each test. It is an automatic fixture, so a test never
 * has to remember to call it — and the tests stay independent of each other,
 * which is what makes them safe to run in any order.
 */
export const test = base.extend<{ emptyDatabase: void }>({
	emptyDatabase: [
		async ({}, use) => {
			await resetWaitlist();
			await use();
		},
		{ auto: true }
	]
});

export { expect };
```

A **fixture** is a piece of setup a test can ask for. This one is **automatic**: Playwright sets it
up before every test without the test asking, and tears it down after. The empty `{}` in the
destructuring pattern says that the fixture depends on nothing else.

One ESLint rule objects to that empty pattern, so `eslint.config.js` gets one more block:

```js
{
	// The end-to-end tests. A Playwright fixture takes the fixtures it
	// depends on as an object destructuring pattern, and `{}` is how it
	// says "none of them" — which is what the fixture that clears the
	// database before each test needs.
	files: ['e2e/**'],
	rules: {
		'no-empty-pattern': 'off'
	}
},
```

### Why the reset matters

`request_log` is the table the rate limit reads. It counts the attempts made from one IP address
in the last hour, and the limit is five.

Every request in a test run comes from the same address — the machine the tests run on. So
without the reset, the sixth test of a run would be turned away by the rate limit because of the
five tests before it. The tests would fail in an order that depends on how many tests ran before
them, which is the worst kind of failure to debug.

The reset clears the table before each test, and the tests are free to ignore the address they
come from.

## 5. The confirmation email

The confirmation link is the only thing that can confirm an address. It exists in exactly one
place: the body of the email.

The database cannot give it back. `waitlist_signups` holds `token_hash`, the hash of the token, so
that somebody who reads the table cannot confirm anybody else's signup. That is the point of the
hash, and it is why the test has to read the email.

There is no mail provider yet, so the email is a row in the outbox table — `outboxFor()` in
`e2e/database.ts` reads it. The link is then taken out of the body, the way a reader takes it out
of their inbox.

Create `e2e/email.ts`:

```ts
/**
 * The confirmation link, read out of an email.
 *
 * The link is the only thing that can confirm an address, and it exists in
 * exactly one place: the email. The database keeps a hash of the token, not
 * the token, so the link has to come from the email — the same way it reaches
 * a reader.
 */
export function linkFrom(body: string): string {
	const link = body.match(/https?:\/\/\S+/)?.[0];

	if (!link) {
		throw new Error('The email has no link in it.');
	}

	return link;
}
```

The link in the email is built from the origin the request came in on, so in the test run it
points at `http://localhost:4174/confirm?token=…` — the same server the test is talking to. That
is why the base URL in the configuration matters: change the port without changing the port in
the email, and the test would walk out of the server and into the void.

## 6. The specs

Two files, nine tests. Both import their `test` from `./fixtures.js`, so both start with an empty
database.

### The waitlist

Create `e2e/waitlist.spec.ts`:

```ts
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures.js';
import { query } from './database.js';

/**
 * The waitlist form, from the browser down to the database.
 *
 * The unit tests in chapter 14 call the waitlist module directly. These tests
 * go through the browser, the form action and the real database instead, which
 * is the only way to see the parts that only exist between them: the
 * browser's own validation, the round trip of the form result, and the
 * honeypot.
 */

/** Fill the form in and send it. */
async function signUp(page: Page, email: string): Promise<void> {
	await page.getByLabel('Email address').fill(email);
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();
}

test('signs somebody up and tells them to check their email', async ({ page }) => {
	await page.goto('/up-to-date');

	await signUp(page, 'reader@example.com');

	/*
	 * The message is a status and not an alert: it is good news, and it does
	 * not interrupt a screen reader that is in the middle of something else.
	 */
	await expect(page.getByRole('status')).toContainText('check your email');

	const signups = await query('SELECT email, status FROM waitlist_signups');

	expect(signups).toEqual([{ email: 'reader@example.com', status: 'pending' }]);
});

test('the browser refuses an address that is not an address', async ({ page }) => {
	await page.goto('/up-to-date');

	await page.getByLabel('Email address').fill('nope');
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();

	/*
	 * The browser checked the field itself and stopped the form there, so
	 * nothing was sent and nothing was written.
	 */
	const isWrong = await page
		.getByLabel('Email address')
		.evaluate((field) => (field as HTMLInputElement).validity.typeMismatch);

	expect(isWrong).toBe(true);

	expect(await query('SELECT count(*) AS n FROM waitlist_signups')).toEqual([{ n: 0 }]);
});

test('the server refuses an address the browser accepted', async ({ page }) => {
	await page.goto('/up-to-date');

	/*
	 * "a@b" is an address as far as the browser is concerned, and it is not
	 * one as far as the server is concerned. The two do not agree on what an
	 * email address is, so both of them have to check.
	 */
	await signUp(page, 'a@b');

	await expect(page.getByRole('alert')).toHaveText('That does not look like an email address.');

	// Chapter 13's promise: the focus lands on the field that was wrong.
	await expect(page.getByLabel('Email address')).toBeFocused();
});

test('the honeypot swallows the signup', async ({ page }) => {
	await page.goto('/up-to-date');

	await page.getByLabel('Email address').fill('bot@example.com');
	await page.getByRole('checkbox').check();

	/*
	 * The hidden field, filled the way a bot fills it in. Playwright will not
	 * type into a field that nobody can see, so the value is set directly.
	 */
	await page
		.locator('input[name="botdetect"]')
		.evaluate((field) => ((field as HTMLInputElement).value = 'i am a bot'));

	await page.getByRole('button', { name: 'Join the waitlist' }).click();

	/*
	 * The bot is told that it worked. Telling it that it was caught only
	 * teaches it to try something else next time.
	 */
	await expect(page.getByRole('status')).toContainText('check your email');

	expect(await query('SELECT count(*) AS n FROM waitlist_signups')).toEqual([{ n: 0 }]);
	expect(await query('SELECT count(*) AS n FROM email_outbox')).toEqual([{ n: 0 }]);
});

test('the rate limit refuses the sixth attempt from the same network', async ({ page }) => {
	await page.goto('/up-to-date');

	/*
	 * Five attempts go through and the sixth is turned away. Every request
	 * in a test run comes from the same address, so this is also the limit a
	 * single visitor would hit.
	 */
	for (let attempt = 1; attempt <= 6; attempt++) {
		await signUp(page, `try${attempt}@example.com`);
	}

	await expect(page.getByRole('alert')).toHaveText(
		'Too many signups from your network. Try again later.'
	);

	expect(await query('SELECT count(*) AS n FROM waitlist_signups')).toEqual([{ n: 5 }]);
});

test.describe('without JavaScript', () => {
	// The form is a form: it posts to the server and comes back as a page.
	// Nothing about it needs JavaScript to work.
	test.use({ javaScriptEnabled: false });

	test('the form still works', async ({ page }) => {
		await page.goto('/up-to-date');

		await signUp(page, 'nojs@example.com');

		await expect(page.getByRole('status')).toContainText('check your email');

		expect(
			await query("SELECT status FROM waitlist_signups WHERE email = 'nojs@example.com'")
		).toEqual([{ status: 'pending' }]);
	});
});
```

Three of these tests are worth a word each.

**The two-tier validation.** The email field is `type="email"`, and the browser checks it before
anything is sent. `nope` never leaves the browser: the form is not submitted, and nothing is
written. `a@b` is a different story — the browser accepts it, the server does not, and the
visitor sees the server's answer.

That is the reason the server checks at all. The browser is on the other side of the internet, and
it cannot be trusted. The two tiers do not agree on what an email address is, so both of them
have to check.

The consent checkbox is `required`, so the browser blocks that field the same way — which means
the server's "please agree to the terms" message is only reachable by a client that skips the
browser's checks. Chapter 14's unit test covers that path.

**The honeypot.** The form has a field that is hidden with `display: none`, and the action
answers as if it worked when that field is filled in. Playwright will not type into a field that
nobody can see — `fill()` with `force: true` quietly does nothing — so the test sets the value
directly, which is what a bot does.

**Without JavaScript.** The form is a plain HTML form: it posts to the server and comes back as a
page. `javaScriptEnabled: false` proves that nothing about it needs JavaScript, which is a floor
for a product that sells accessibility.

### The confirmation

Create `e2e/confirmation.spec.ts`:

```ts
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures.js';
import { outboxFor, query } from './database.js';
import { linkFrom } from './email.js';

/**
 * The double opt-in, from the browser down to the database.
 *
 * The confirmation link is the only thing that can confirm an address, and
 * it exists in exactly one place: the email. So these tests start at the
 * form, read the email out of the outbox, and follow the link from there —
 * the same path a reader takes.
 */

/** Sign somebody up, and return the confirmation link from the email. */
async function signUpAndReadTheLink(page: Page, email: string): Promise<string> {
	await page.goto('/up-to-date');

	await page.getByLabel('Email address').fill(email);
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();

	await expect(page.getByRole('status')).toContainText('check your email');

	const mail = await outboxFor(email);

	if (!mail) {
		throw new Error(`No email was written for ${email}.`);
	}

	return linkFrom(mail.body);
}

test('the link in the email confirms the address', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	await page.goto(link);

	/*
	 * The page does not confirm anything by itself: it shows a button. A
	 * page that confirmed on a GET would confirm the address for the link
	 * scanners in everybody's inbox.
	 */
	await expect(page.getByRole('button', { name: 'Confirm my address' })).toBeVisible();

	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('status')).toContainText('Your address is confirmed');

	expect(await query('SELECT status FROM waitlist_signups')).toEqual([{ status: 'confirmed' }]);
});

test('confirming twice is not a failure', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	await page.goto(link);
	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('status')).toContainText('Your address is confirmed');

	// The same link, a second time. Clicking a link twice happens.
	await page.goto(link);
	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('status')).toContainText('already confirmed');
});

test('a token that is not ours is refused', async ({ page }) => {
	await page.goto('/confirm?token=not-a-real-token');

	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('alert')).toContainText('This link is not valid any more.');
});
```

The first test is the one the whole chapter is for. It signs somebody up, reads the email out of
the outbox, follows the link in it, presses the button and checks the row in the database. The
email is the only place the link exists, so the test has to go through it — exactly as a reader
does.

The second test is the one that is easy to get wrong. Confirming twice is not a failure: the
reader closed the tab before the page loaded, and pressed the button again. The address is
confirmed once, and the second press says so.

## 7. The scripts

Add the scripts to `package.json`:

```json
"test:e2e": "playwright test",
"test:e2e:ui": "playwright test --ui",
"test:e2e:report": "playwright show-report",
"test:e2e:install": "playwright install chromium",
"test:all": "npm test && npm run test:e2e",
```

- **`test:e2e`** runs the suite once, the same way `npm test` runs the unit tests once.
- **`test:e2e:ui`** opens the Playwright UI, which is the best way to watch a test fail: it shows
  the steps, the DOM at each step and the network.
- **`test:e2e:report`** opens the HTML report of the last run.
- **`test:e2e:install`** downloads the browser. Run it once per machine.
- **`test:all`** runs everything: the unit tests, the component tests and the end-to-end tests.

Two more files need to know about the new folder.

The tests write their output to disk, so `.gitignore` gets three lines:

```
# Playwright
/test-results
/playwright-report
/blob-report
```

And `tsconfig.json` gets the tests in its `include`, so `npm run check` type-checks them like the
rest of the code:

```jsonc
"include": [
	"src",
	"e2e",
	"vite.config.ts",
	"playwright.config.ts",
	"prettier.config.js",
	"eslint.config.js"
],
```

## 8. Update the status tables

Mark chapter 15 as done.

In `README.md`, in the **Status** table, replace the row for chapter 15:

```
| 15      | End-to-end tests                                                  | planned |
```

with:

```
| 15      | [End-to-end tests](docs/15-end-to-end-tests.md)                   | done    |
```

Nothing else moves: chapters 16 and 17 were already numbered 16 and 17, and they stay planned.

The **Scripts** table in the same file gets the two scripts a reader will use:

```
| `npm run test:e2e`    | Run the end-to-end tests once                                    |
| `npm run test:e2e:ui` | Run the end-to-end tests in the Playwright UI                    |
```

In `docs/README.md`, in the chapter table, replace the row for chapter 15:

```
| 15  | End-to-end tests                                             | End-to-end test suites with Playwright                                             |
```

with:

```
| 15  | [End-to-end tests](15-end-to-end-tests.md)                   | End-to-end test suites with Playwright                                             |
```

And chapter 14's row says "Unit, component and end-to-end test suites", but chapter 14 has no
end-to-end tests — this chapter does. Narrow it:

```
| 14  | [Testing](14-testing.md)                                     | Unit and component test suites                                                     |
```

Then update the sentence that says which chapters are not written yet:

```
Chapters 15–17 are not written yet. Each one will land here as a commit.
```

becomes:

```
Chapters 16–17 are not written yet. Each one will land here as a commit.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 9. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
npm run test:e2e
```

All five must pass.

`npm run test:e2e` builds the app, applies the migrations, starts the server and runs the nine
tests. The output ends with:

```
  9 passed (21.7s)
```

The time depends on the machine; the number of tests does not.

Two things to expect the first time you run it:

- **The browser is downloaded.** If `npm run test:e2e` fails with a message about a missing
  browser, run `npm run test:e2e:install` and try again.
- **The tests take about twenty seconds.** Most of that is the build and the server, not the
  tests.

Then have a look at the site by hand, with the tests' own server running. Start it with:

```sh
npm run build
npm exec -- wrangler d1 migrations apply get-ask --local --persist-to .wrangler/e2e
npm exec -- wrangler dev .svelte-kit/cloudflare/_worker.js --port 4174 --persist-to .wrangler/e2e
```

and open <http://localhost:4174/up-to-date>. Sign up, and then read the email that was written:

```sh
npm exec -- wrangler d1 execute get-ask --local --persist-to .wrangler/e2e --command "SELECT body FROM email_outbox ORDER BY id DESC LIMIT 1"
```

The link in it is the link the test followed.

## 10. Commit

```sh
git add -A
git commit -m "feat: add the end-to-end tests"
```

That is the end of chapter 15. Next: [Chapter 16 — CI and hooks](16-ci-and-hooks.md).
