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

### The paths

The configuration reads a few values out of one small file, so the server and
the tests cannot drift apart. Create `e2e/paths.ts`:

```ts
/**
 * Where the end-to-end suite keeps its state, and which database it talks to.
 *
 * `playwright.config.ts` reads these to build the server command, and
 * `e2e/database.ts` reads them to query the same database. Wrangler only ever
 * receives the values on the command line, so nothing stops the two from
 * sharing one definition — and if they ever drift, the tests read a different
 * database from the one the server writes to, which is a very confusing
 * failure to look at.
 */

/**
 * The port the test server runs on.
 *
 * Not 4173: `npm run preview` uses that one, and a developer who has the
 * preview open should not have their own server taken away by a test run.
 * `E2E_PORT` overrides it for a machine where 4174 is taken.
 */
export const PORT = Number(process.env.E2E_PORT ?? 4174);

/**
 * The address the tests talk to.
 *
 * The server sees every request as coming from this address, and it compares
 * the `origin` header of a form post against it — so a post without the
 * right origin is a cross-site post, and it is refused. The confirmation
 * link in the email is built from the same origin.
 */
export const BASE_URL = `http://localhost:${PORT}`;

/**
 * The local state directory the test server uses.
 *
 * Wrangler keeps the local database under `.wrangler/state`. A second
 * directory gives the tests a database of their own, so a test run never
 * touches the signups in the developer's own database.
 */
export const PERSIST = process.env.E2E_PERSIST ?? '.wrangler/e2e';

/** The database, as it is called in `wrangler.jsonc`. */
export const DATABASE = 'get-ask';
```

### The configuration

Create `playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test';
import { BASE_URL, DATABASE, PERSIST, PORT } from './e2e/paths.js';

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

	/*
	 * `list` for the terminal, and `html` so that `npm run test:e2e:report`
	 * has something to open — a local run used to write no report at all.
	 * `github` adds the annotations to the pull request on CI.
	 */
	reporter: process.env.CI
		? [['github'], ['list'], ['html', { open: 'never' }]]
		: [['list'], ['html', { open: 'never' }]],

	use: {
		baseURL: BASE_URL,
		/*
		 * Record every test, and keep the recording only when the test fails.
		 * `on-first-retry` recorded nothing on a local run, because a local
		 * run has no retries — and a failed local run is exactly when the
		 * recording is worth having.
		 */
		trace: 'retain-on-failure'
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
	 *
	 * The port and the state directory come from `e2e/paths.ts`, the same
	 * place the tests read the database from.
	 */
	webServer: {
		command: [
			'npm run build',
			`npm exec -- wrangler d1 migrations apply ${DATABASE} --local --persist-to ${PERSIST}`,
			`npm exec -- wrangler d1 execute ${DATABASE} --local --persist-to ${PERSIST} --file=scripts/seed.sql`,
			`npm exec -- wrangler dev .svelte-kit/cloudflare/_worker.js --port ${PORT} --persist-to ${PERSIST}`
		].join(' && '),
		url: BASE_URL,
		/*
		 * Show what the four commands print. Playwright ignores a server's
		 * stdout by default, so a build that failed looked like a server that
		 * never came up.
		 */
		stdout: 'pipe',
		/*
		 * The budget covers the build, the migrations, the seed and the
		 * server starting up. A cold machine needs all of it.
		 */
		timeout: 240_000,
		/*
		 * Never reuse a server that happens to be on the port. The suite has
		 * to run against the build it just made and the database it just
		 * migrated; a server somebody left running may be an older build
		 * writing to a different state directory, and the tests would read
		 * one database while the app writes to another. With this off,
		 * Playwright stops at once and says the port is taken, which is a
		 * far better failure than a confusing one an hour later.
		 */
		reuseExistingServer: false
	}
});
```

Six things in there are worth reading twice.

- **`testDir: 'e2e'`** — the tests live in their own folder, outside `src`. Vitest only looks in
  `src`, so the two runners never pick up each other's files.
- **`workers: 1`** — the suite shares one database. Two workers would be two tests writing to the
  same tables at the same time, and the reset in section 4 would pull the table out from under the
  other test.
- **`baseURL`** — `page.goto('/up-to-date')` is short because the host is already known. The same
  host is what the confirmation link in the email will point at, which matters in section 5.
- **`trace: 'retain-on-failure'`** — Playwright records what the browser did, and keeps the
  recording when a test fails. The failure can be watched instead of guessed at. (`on-first-retry`
  would record nothing on a local run, because a local run has no retries.)
- **`reuseExistingServer: false`** — the suite never uses a server that happens to be on the port.
  A server left running by hand may be an older build writing to a different database, and the
  tests would then read one database while the app writes to another. With this off, Playwright
  stops at once and says the port is taken.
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

Both the server and the helper that reads the database have to name the same directory, or the
tests would read a different database from the one the server writes to. That is why the port and
the directory live in `e2e/paths.ts`: the configuration and the helper both read them from there,
and there is nowhere else for them to disagree. Section 4 comes back to this.

The port and the directory can be changed for one run without touching the files:

```sh
E2E_PORT=4175 npm run test:e2e
```

The confirmation link in the email is built from the origin the request came in on, so it follows
the port to wherever it goes.

## 4. The database

The tests need to look at what the app wrote, and they need to start from a clean slate.

Create `e2e/database.ts`:

```ts
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { DATABASE, PERSIST } from './paths.js';

const exec = promisify(execFile);

/**
 * The project root.
 *
 * The tests can be run from anywhere, so the paths to the project are worked
 * out from the file rather than from the working directory.
 */
const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * The Wrangler CLI, as a file.
 *
 * `npm exec -- wrangler` works, but it costs an npm resolution on every call
 * and it cannot be spawned on Windows without a shell — `npm` is `npm.cmd`
 * there. The CLI is a Node script, so it is run with the Node that is
 * already running the tests.
 *
 * It is resolved by path and not with an import, because Wrangler's `exports`
 * map does not expose `./bin/wrangler.js`.
 */
const WRANGLER = path.resolve(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

/** The tables the waitlist writes to. */
export type WaitlistTable = 'waitlist_signups' | 'request_log' | 'email_outbox' | 'audit_log';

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
		process.execPath,
		[
			WRANGLER,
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
 * How many rows a table has.
 *
 * Most of the assertions in the suite are "nothing was written", and this
 * says that in one word instead of a SQL string in every test.
 */
export async function countRows(table: WaitlistTable): Promise<number> {
	const [row] = await query(`SELECT count(*) AS n FROM ${table}`);

	return Number(row?.n ?? 0);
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
 *
 * Nothing is cleared after a test, only before it. A run that failed leaves
 * the rows behind on purpose, so they can be looked at.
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
	 * The CLI has no way of binding a parameter, so the value is escaped
	 * here. It comes from the test and not from a visitor, so it is not a
	 * risk — but a helper that cannot be tricked is a helper that does not
	 * have to be trusted.
	 */
	const safe = recipient.replaceAll("'", "''");

	const rows = await query(
		`SELECT subject, body FROM email_outbox WHERE recipient = '${safe}' ORDER BY id DESC LIMIT 1`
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
		// eslint-disable-next-line no-empty-pattern -- this fixture depends on no other fixture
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
up before every test without the test asking. The empty `{}` in the destructuring pattern says that
the fixture depends on nothing else.

Nothing is cleared _after_ a test, only before it. A run that failed leaves the rows behind on
purpose, so they can be looked at:

```sh
npm exec -- wrangler d1 execute get-ask --local --persist-to .wrangler/e2e --command "SELECT email, status FROM waitlist_signups"
```

One ESLint rule objects to that empty pattern. Rather than turning the rule off for the whole
folder, the one line that needs it says so, and the reason sits next to the code:

```js
// eslint-disable-next-line no-empty-pattern -- this fixture depends on no other fixture
```

`eslint.config.js` needs no change at all.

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
 * The confirmation link, and nothing else that happens to be a URL.
 *
 * The email is going to grow more links — a footer, an unsubscribe address —
 * and a link that matches the first URL in the body would then follow the
 * wrong one. The confirmation link is the one with the token in it.
 */
const CONFIRM_LINK = /https?:\/\/\S*\/confirm\?token=\S+/;

/**
 * The confirmation link, read out of an email.
 *
 * The link is the only thing that can confirm an address, and it exists in
 * exactly one place: the email. The database keeps a hash of the token, not
 * the token, so the link has to come from the email — the same way it reaches
 * a reader.
 */
export function linkFrom(body: string): string {
	const link = body.match(CONFIRM_LINK)?.[0];

	if (!link) {
		throw new Error('The email has no confirmation link in it.');
	}

	return link;
}
```

The link in the email is built from the origin the request came in on, so in the test run it
points at `http://localhost:4174/confirm?token=…` — the same server the test is talking to. That
is why the base URL in the configuration matters: change the port without changing the port in
the email, and the test would walk out of the server and into the void.

## 6. The specs

Two spec files, fourteen tests, and two helpers. The specs import their `test` from
`./fixtures.js`, so both start with an empty database.

### The form, in one place

Both spec files sign somebody up, so the steps live in one file instead of two. Create
`e2e/waitlist.ts`:

```ts
import { expect, type Page } from '@playwright/test';
import { outboxFor } from './database.js';
import { linkFrom } from './email.js';

/**
 * The waitlist form, as a visitor fills it in.
 *
 * The locators are in one place, so a change to the copy of the form is a
 * change in one file — and they are written the way a visitor would say it:
 * by the label on the field, by the role and the name on the button.
 */

/** Fill the form in and send it. */
export async function signUp(page: Page, email: string): Promise<void> {
	await page.getByLabel('Email address').fill(email);
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();
}

/**
 * Sign somebody up, and return the confirmation link from the email.
 *
 * The confirmation link exists in exactly one place: the email. The database
 * keeps a hash of the token, not the token — so the link has to be read out
 * of the outbox, the same way a reader reads it out of their inbox.
 */
export async function signUpAndReadTheLink(page: Page, email: string): Promise<string> {
	await page.goto('/up-to-date');

	await signUp(page, email);

	await expect(page.getByRole('status')).toContainText('check your email');

	const mail = await outboxFor(email);

	if (!mail) {
		throw new Error(`No email was written for ${email}.`);
	}

	// The subject line is the first thing a reader sees, so it is checked too.
	expect(mail.subject).toBe('Confirm your ASK waitlist signup');

	return linkFrom(mail.body);
}
```

### The waitlist

Create `e2e/waitlist.spec.ts`:

```ts
import { test, expect } from './fixtures.js';
import { countRows, query } from './database.js';
import { BASE_URL } from './paths.js';
import { signUp } from './waitlist.js';

/**
 * The waitlist form, from the browser down to the database.
 *
 * The unit tests in chapter 14 call the waitlist module directly. These tests
 * go through the browser, the form action and the real database instead, which
 * is the only way to see the parts that only exist between them: the
 * browser's own validation, the round trip of the form result, and the
 * honeypot.
 */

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
	const posts: string[] = [];

	page.on('request', (request) => {
		if (request.method() === 'POST') posts.push(request.url());
	});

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

	// The request never left the browser, which is the whole difference
	// between this test and the one below it.
	expect(posts).toEqual([]);

	expect(await countRows('waitlist_signups')).toBe(0);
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

	expect(await countRows('waitlist_signups')).toBe(0);
});

test('the honeypot swallows the signup', async ({ page }) => {
	await page.goto('/up-to-date');

	await page.getByLabel('Email address').fill('bot@example.com');
	await page.getByRole('checkbox').check();

	/*
	 * The hidden field, filled the way a bot fills it in. It is found by its
	 * label like everything else — the label is in the markup as the backstop
	 * described in `WaitlistForm.svelte` — and the value is set directly,
	 * because Playwright will not type into a field nobody can see.
	 */
	await page
		.getByLabel('Leave this field blank')
		.evaluate((field) => ((field as HTMLInputElement).value = 'i am a bot'));

	await page.getByRole('button', { name: 'Join the waitlist' }).click();

	/*
	 * The bot is told that it worked. Telling it that it was caught only
	 * teaches it to try something else next time.
	 */
	await expect(page.getByRole('status')).toContainText('check your email');

	expect(await countRows('waitlist_signups')).toBe(0);
	expect(await countRows('email_outbox')).toBe(0);
});

test('a bot that posts the form directly is swallowed', async ({ request }) => {
	/*
	 * A bot does not drive a browser: it posts the form. The `accept` header
	 * is what a browser sends, and it is what makes the server answer with a
	 * page instead of a JSON document. The `origin` header is what a browser
	 * sends too: without it the server takes the post for a cross-site one
	 * and refuses it, which is the right answer for a request that really
	 * did come from somewhere else.
	 */
	const response = await request.post('/up-to-date', {
		headers: { accept: 'text/html', origin: BASE_URL },
		form: { email: 'bot@example.com', consent: 'yes', botdetect: 'i am a bot' }
	});

	// The bot is told that it worked, and nothing was written.
	expect(response.status()).toBe(200);
	expect(await response.text()).toContain('check your email');

	expect(await countRows('waitlist_signups')).toBe(0);
	expect(await countRows('email_outbox')).toBe(0);
	expect(await countRows('request_log')).toBe(0);
});

test('the server refuses a signup without the agreement', async ({ request }) => {
	/*
	 * The agreement box is `required`, so the browser will not let the form
	 * be sent without it — which means this path is only reachable by a
	 * client that skips the browser's checks. A bot is such a client.
	 */
	const response = await request.post('/up-to-date', {
		headers: { accept: 'text/html', origin: BASE_URL },
		form: { email: 'reader@example.com' }
	});

	expect(response.status()).toBe(400);
	expect(await response.text()).toContain('Please agree to the terms');

	expect(await countRows('waitlist_signups')).toBe(0);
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

	expect(await countRows('waitlist_signups')).toBe(5);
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

Four of these tests are worth a word each.

**The two-tier validation.** The email field is `type="email"`, and the browser checks it before
anything is sent. `nope` never leaves the browser: the form is not submitted, and nothing is
written. `a@b` is a different story — the browser accepts it, the server does not, and the
visitor sees the server's answer.

That is the reason the server checks at all. The browser is on the other side of the internet, and
it cannot be trusted. The two tiers do not agree on what an email address is, so both of them
have to check.

The first test proves the difference: it watches the requests the page makes and finds that none
of them was a POST. Without that, an empty table would look the same whether the browser had
refused the address or the server had.

**The consent checkbox.** It is `required`, so the browser blocks that field the same way — which
means the server's "please agree to the terms" message is only reachable by a client that skips
the browser's checks. A bot is such a client, so that is how the test reaches it: Playwright's
`request` fixture posts the form without a browser at all.

Two headers matter for that post. `accept: text/html` is what a browser sends, and it is what makes
the server answer with a page instead of a JSON document. And `origin` is what makes the server
take the post for a same-site one: a form post that arrives from another origin is refused with a
403, and a post with no origin at all is refused too — which is the right answer for a request
that really did come from somewhere else.

Chapter 14's unit test covers the same path from the other side.

**The honeypot.** The form has a field that is hidden with `display: none`, and the action
answers as if it worked when that field is filled in. Playwright will not type into a field that
nobody can see — `fill()` with `force: true` quietly does nothing — so the test sets the value
directly, which is what a bot does. The field is still found by its label, the same way every
other locator in the suite finds things.

**Without JavaScript.** The form is a plain HTML form: it posts to the server and comes back as a
page. `javaScriptEnabled: false` proves that nothing about it needs JavaScript, which is a floor
for a product that sells accessibility.

### The confirmation

Create `e2e/confirmation.spec.ts`:

```ts
import { test, expect } from './fixtures.js';
import { countRows, query } from './database.js';
import { signUp, signUpAndReadTheLink } from './waitlist.js';

/**
 * The double opt-in, from the browser down to the database.
 *
 * The confirmation link is the only thing that can confirm an address, and
 * it exists in exactly one place: the email. So these tests start at the
 * form, read the email out of the outbox, and follow the link from there —
 * the same path a reader takes.
 */

test('the link in the email confirms the address', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	await page.goto(link);

	/*
	 * The page does not confirm anything by itself: it shows a button. A
	 * page that confirmed on a GET would confirm the address for the link
	 * scanners in everybody's inbox — so the row is still `pending` here.
	 */
	expect(await query('SELECT status FROM waitlist_signups')).toEqual([{ status: 'pending' }]);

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

test('a link with no token is refused', async ({ page }) => {
	await page.goto('/confirm');

	await expect(page.getByRole('alert')).toContainText('missing its token');

	// There is no button to press, because there is nothing to confirm.
	await expect(page.getByRole('button', { name: 'Confirm my address' })).toHaveCount(0);
});

test('an expired link is refused', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	/*
	 * The link works for 48 hours. The clock is moved back by writing to the
	 * table, which is what the database is for — and it is the only way to
	 * test this without waiting two days.
	 */
	await query(
		"UPDATE waitlist_signups SET token_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')"
	);

	await page.goto(link);
	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('alert')).toContainText('This link has expired.');

	// An expired link does not confirm anything.
	expect(await query('SELECT status FROM waitlist_signups')).toEqual([{ status: 'pending' }]);

	// The attempt is on the record.
	expect(
		await query("SELECT event FROM audit_log WHERE event = 'waitlist.confirm_expired'")
	).toHaveLength(1);
});

test('signing up again after confirming does not send another email', async ({ page }) => {
	const link = await signUpAndReadTheLink(page, 'reader@example.com');

	await page.goto(link);
	await page.getByRole('button', { name: 'Confirm my address' }).click();

	await expect(page.getByRole('status')).toContainText('Your address is confirmed');

	// The same address, a second time.
	await page.goto('/up-to-date');
	await signUp(page, 'reader@example.com');

	await expect(page.getByRole('status')).toContainText('You are already on the list');

	// The address stays confirmed, and there is nothing left to confirm.
	expect(await query('SELECT status FROM waitlist_signups')).toEqual([{ status: 'confirmed' }]);
	expect(await countRows('email_outbox')).toBe(1);
});
```

The first test is the one the whole chapter is for. It signs somebody up, reads the email out of
the outbox, follows the link in it, presses the button and checks the row in the database. The
email is the only place the link exists, so the test has to go through it — exactly as a reader
does.

It also checks that opening the link confirmed nothing. The page does not confirm anything by
itself: it shows a button, and only a POST confirms. A page that confirmed on a GET would
confirm the address for the link scanners in everybody's inbox, so the row is still `pending`
until the button is pressed.

The second test is the one that is easy to get wrong. Confirming twice is not a failure: the
reader closed the tab before the page loaded, and pressed the button again. The address is
confirmed once, and the second press says so.

The last three tests are the paths nobody walks on purpose. A link with no token, a link whose
48 hours are up — the clock is moved back by writing to the table, which is what the database is
for — and a second signup from an address that has already confirmed. The last one matters
because a confirmed address is a different case: there is nothing left to confirm, so no second
email is sent.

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
- **`test:e2e:report`** opens the HTML report of the last run. The configuration writes one on
  every run, so there is always something to open.
- **`test:e2e:install`** downloads the browser. Run it once per machine.
- **`test:all`** runs everything: the unit tests, the component tests and the end-to-end tests.

Two more files need to know about the new folder.

The tests write their output to disk, so `.gitignore` gets three lines:

```text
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

```text
| 15      | End-to-end tests                                                  | planned |
```

with:

```text
| 15      | [End-to-end tests](docs/15-end-to-end-tests.md)                   | done    |
```

Nothing else moves: chapters 16 and 17 were already numbered 16 and 17, and they stay planned.

The **Scripts** table in the same file gets the two scripts a reader will use:

```text
| `npm run test:e2e`    | Run the end-to-end tests once                                    |
| `npm run test:e2e:ui` | Run the end-to-end tests in the Playwright UI                    |
```

In `docs/README.md`, in the chapter table, replace the row for chapter 15:

```text
| 15  | End-to-end tests                                             | End-to-end test suites with Playwright                                             |
```

with:

```text
| 15  | [End-to-end tests](15-end-to-end-tests.md)                   | End-to-end test suites with Playwright                                             |
```

And chapter 14's row says "Unit, component and end-to-end test suites", but chapter 14 has no
end-to-end tests — this chapter does. Narrow it:

```text
| 14  | [Testing](14-testing.md)                                     | Unit and component test suites                                                     |
```

Then update the sentence that says which chapters are not written yet:

```text
Chapters 15–17 are not written yet. Each one will land here as a commit.
```

becomes:

```text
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

`npm run test:e2e` builds the app, applies the migrations, starts the server and runs the fourteen
tests. The output ends with:

```text
  14 passed
```

The time depends on the machine; the number of tests does not.

Two things to expect the first time you run it:

- **The browser is downloaded.** If `npm run test:e2e` fails with a message about a missing
  browser, run `npm run test:e2e:install` and try again.
- **The build and the server take most of the time.** The tests themselves are quick, but the
  suite waits for the server to answer before it starts, and the build comes first.

If the run fails because the port is taken, something else is already on 4174. The suite never
reuses a server it did not start, so it says so instead of testing the wrong thing — stop the
other server, or run it on another port:

```sh
E2E_PORT=4175 npm run test:e2e
```

Then have a look at the site by hand, with the tests' own server running. The four commands in
`playwright.config.ts` are the ones to run — the build, the migrations, the seed and the server:

```sh
npm run build
npm exec -- wrangler d1 migrations apply get-ask --local --persist-to .wrangler/e2e
npm exec -- wrangler d1 execute get-ask --local --persist-to .wrangler/e2e --file=scripts/seed.sql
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
