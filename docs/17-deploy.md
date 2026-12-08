# Chapter 17 — Deploy

**What you will build:** the site, on the internet. A Cloudflare account, a real database, a real
secret, a real confirmation email, and a workflow that ships every change that lands on `main`.

**Time:** about 60 minutes.

> This chapter assumes chapter 16 is done.
>
> It also needs a Cloudflare account. The free plan carries the whole chapter except two things,
> and both are called out where they come up: a domain of your own costs money (section 8), and
> a confirmation email to somebody who has not verified their address with Cloudflare needs the
> Workers Paid plan (section 7).

---

## 1. The brief

Sixteen chapters, one commit each, and every checkpoint ended with the same five commands. None
of them needed an account, a password or a credit card, and that was the point: the whole site
could be built without touching anybody else's infrastructure.

Now the site needs a home, and a home is not one thing. Deploying means four things change at
once:

|              | On your machine           | On Cloudflare                 |
| ------------ | ------------------------- | ----------------------------- |
| The database | a file under `.wrangler/` | a D1 database in your account |
| The salt     | a string in the source    | a secret in Cloudflare        |
| The email    | a row in `email_outbox`   | an email in somebody's inbox  |
| The address  | `localhost:5173`          | `get-ask.<you>.workers.dev`   |

Three chapters have been promising this one, and this chapter pays those debts:

- **Chapter 07** put a placeholder database id in `wrangler.jsonc` and said that the real
  database is created in chapter 17.
- **Chapter 09** said that the hard-coded salt is fine for a local database and not fine in
  production, and that chapter 17 puts a real secret in the environment.
- **Chapter 10** said that "sending an email" means writing to the `email_outbox` table, and that
  chapter 17 replaces the body of `sendMail()` with a call to a real provider.

The order is the order of the debts. The database first, because nothing works without it. Then
the deploy, because a site nobody can see is not a site. Then the secret and the email, because a
site that can be seen but cannot be used is not a site either.

**What you need:** a [Cloudflare account](https://dash.cloudflare.com/sign-up). The free plan
covers the Worker, the D1 database and the `workers.dev` address the deploy prints, and it does
not want a card. It does not cover a domain of your own, and it does not cover sending mail to
the general public — section 7 and section 8 say what those need.

## 2. The account

Wrangler needs to know which Cloudflare account it is talking to. Log in:

```sh
npx wrangler login
```

A browser opens, you log in, and you allow Wrangler to do its work. The token it gets back goes
into Wrangler's own configuration directory — `~/.config/.wrangler/` on a Mac — and not into the
repository and not into the project. The login belongs to you, not to the code.

Check it:

```sh
npx wrangler whoami
```

```text
Getting User settings...
👋 You are logged in with an OAuth Token, associated with the email you@example.com.
🔐 Credentials are stored in: /Users/you/.config/.wrangler/config/default.toml

┌──────────────────┬──────────────────────────────────┐
│ Account Name     │ Your Account                     │
├──────────────────┼──────────────────────────────────┤
│ Account ID       │ 8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d │
└──────────────────┴──────────────────────────────────┘
```

The table gets a new shape every few releases; the account id is the part that matters, and
section 9 needs it.

## 3. The real database

The database in `wrangler.jsonc` has had a placeholder id since chapter 07. This is where it
becomes a real one.

```sh
npx wrangler d1 create get-ask
```

```text
✅ Successfully created DB 'get-ask'
Created your new D1 database.

To access your new D1 Database in your Worker, add the following snippet to your configuration file:

{
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "get-ask",
      "database_id": "0e2f3a4b-5c6d-7e8f-9a0b-1c2d3e4f5a6b"
    }
  ]
}
```

Wrangler offers to write that for you — "Would you like Wrangler to add it on your behalf?" Say
yes, and it asks two more questions:

```text
What binding name would you like to use? › (get_ask)
For local dev, do you want to connect to the remote resource instead of a local resource? › (y/N)
```

**Type `DB` at the first one.** The default comes from the database name, so it is `get_ask` and
not `DB` — and `DB` is the name the code uses and the name already in `wrangler.jsonc`. Wrangler
only patches the binding that is there when the name matches: answer `get_ask` and it appends a
second binding and leaves the placeholder one in place, and the deployed Worker then has a `DB`
binding that points at a database id nobody owns. Answer no to the second question, so
development keeps its local database.

`wrangler.jsonc` now has the real id where the placeholder was:

```jsonc
"d1_databases": [
	{
		"binding": "DB",
		"database_name": "get-ask",
		"database_id": "0e2f3a4b-5c6d-7e8f-9a0b-1c2d3e4f5a6b"
	}
]
```

> The id in this repository belongs to the account that published it. A database id belongs to the
> account that created the database, so yours will be different.

### The scripts

Three commands in this chapter do not exist yet. Add them to `package.json`, next to the scripts
they belong with:

```json
"deploy": "npm run build && wrangler deploy",
"db:migrate:remote": "wrangler d1 migrations apply get-ask --remote",
"db:seed:remote": "wrangler d1 execute get-ask --remote --file=scripts/seed.sql",
```

The two `db:` scripts are `db:migrate` and `db:seed` with `--local` swapped for `--remote`.
`deploy` is the build and then the upload, and section 4 is where it is used.

The database is empty. It needs the schema, and the schema is the three migrations from chapters
08 and 10:

```sh
npm run db:migrate:remote
```

```text
Migrations to be applied:
┌───────────────────────┐
│ name                  │
├───────────────────────┤
│ 0001_initial.sql      │
├───────────────────────┤
│ 0002_consent.sql      │
├───────────────────────┤
│ 0003_email_outbox.sql │
└───────────────────────┘
About to apply 3 migration(s)
Your database may not be available to serve requests during the migration, continue? › (Y/n)
```

Say yes. Wrangler applies them one at a time and prints the table again after each one, with a ✅
on the migration that just went in and a ⏳ on the ones still to come; after the third, every row
has a tick.

One comment in a migration changes as well. `migrations/0003_email_outbox.sql` says that the
shape — the record first, the sending second — is the one chapter 17 uses, and it used to say
chapter 16. It is a comment, so the migration still applies exactly the same SQL.

The database also needs its first announcement, or the "Up to Date" page has no announcement on
it. The seed file from chapter 08 is the content, and the same file works against the remote
database:

```sh
npm run db:seed:remote
```

Prove it, with a query that only the remote database can answer:

```sh
npm exec -- wrangler d1 execute get-ask --remote --command "SELECT slug, title FROM announcements"
```

```text
[
  {
    "results": [
      {
        "slug": "first-announcement",
        "title": "The waitlist is open"
      }
    ],
    "success": true,
    "meta": {
      "duration": 1
    }
  }
]
```

### The local database moved

Here is the first surprise, and it is worth reading twice.

**The local database is named after the database id.** The local database is a file under
`.wrangler/state/v3/d1/`, and the name of the file comes from the `database_id` in the
configuration — hashed, so it is a long string of hex. Change the id and the app is looking at a
different file.

Which means that the moment the real id went into `wrangler.jsonc`, the local database you have
been working against since chapter 08 — the one with the seeded announcement and the rows from
chapter 09 — became a file the app no longer opens. The new file is empty.

Nothing is lost. The old file is still on your disk, under its old name. But the app is not
looking at it, so fill the new one:

```sh
npm run db:migrate
npm run db:seed
```

The site works locally again, and the local database and the remote one are the same shape.

## 4. The first deploy

Everything is ready. Ship it:

```sh
npm run deploy
```

The script is `npm run build && wrangler deploy`: the build first, because the Worker _is_ the
build, and then the upload.

```text
Total Upload: 214.66 KiB / gzip: 62.31 KiB
Uploaded get-ask (1.72 sec)
Deployed get-ask triggers (0.58 sec)
  https://get-ask.michael.workers.dev
Current Version ID: 1f2e3d4c-5b6a-7988-6d5c-4b3a29180f7e
```

That address is the site, on the internet, on Cloudflare's network. Open it. The homepage is
there, the blog is there, the "Up to Date" page has the announcement on it, and the waitlist form
takes a signup and writes it to the remote database.

One thing does not work yet. Fill the form in, and the confirmation email is not sent: it is
written to the `email_outbox` table, where only you can read it. The salt is still the
hard-coded string from chapter 09 as well. Section 6 and section 7 fix both.

## 5. The address

The site is at `https://get-ask.michael.workers.dev`, and the site thinks it lives somewhere
else. Every canonical URL, the sitemap and the feed are built from `site.url`, and it is still the
placeholder.

Open `src/lib/config.ts` and put the address the deploy printed there:

```ts
	/**
	 * The address the site lives at.
	 *
	 * Every canonical URL, the sitemap and the feed are built from this, so it
	 * has to be the real address — with the scheme, and without a trailing
	 * slash on a path.
	 */
	url: 'https://get-ask.michael.workers.dev',
```

One test reads that address, and it still expects the placeholder: `src/lib/components/Seo.svelte.test.ts`
asserts the canonical URL the `Seo` component renders. Update the expected value to your own
address, or `npm test` fails at the checkpoint:

<!-- prettier-ignore -->
```ts
	expect(canonical?.getAttribute('href')).toBe(
		'https://get-ask.michael.workers.dev/blog/why-we-are-building-ask'
	);
```

One line in the config and one in the test, and it is worth a deploy on its own, because the
address is part of the build and not part of the request:

```sh
npm run deploy
```

Now the sitemap at `/sitemap.xml`, the feed at `/rss.xml` and the `<link rel="canonical">` on
every page point at the address people are actually visiting.

## 6. The secret

The salt that hashes the IP addresses is a string in the source. That is not much of a secret: it
is in the repository, so anybody with the repository can take a list of IP addresses and hash them
until one matches.

A **secret** is a value that lives in Cloudflare and not in your repository. The Worker reads it
from the environment, exactly like a binding, and it is not in the code, not in the commit and
not in the log.

### The value

Make one. Any long random string will do:

```sh
openssl rand -hex 32
```

```text
3f2a9c4e7b1d8a6f0e5c2b9d7f4a1c8e3b6d0a5f2c9e7b4d1a8f5c2e9b6d3a0f
```

Copy it somewhere safe. You are about to type it twice, and the second time is into Cloudflare.

### The development copy

The Worker reads the salt from the environment, and in development the environment is a file in
the project. Create `.dev.vars`:

```sh
printf 'IP_SALT=3f2a9c4e7b1d8a6f0e5c2b9d7f4a1c8e3b6d0a5f2c9e7b4d1a8f5c2e9b6d3a0f\n' > .dev.vars
```

`.dev.vars` holds secrets, so it must never be committed. Add it to `.gitignore`, next to the
other environment files:

```gitignore
# Env
.env
.env.*
!.env.example
!.env.test

# The secrets the Worker reads in development. The values live on the
# machine and in Cloudflare, never in the repository.
.dev.vars
.dev.vars.*
```

The value in `.dev.vars` should be the same one you are about to put in Cloudflare. Then the
hashes match in development and in production, and a rate limit means the same thing in both
places.

### The Cloudflare copy

Now the secret itself:

```sh
npx wrangler secret put IP_SALT
```

It asks for the value, it does not echo what you type, and it finishes with:

```text
✨ Success! Uploaded secret IP_SALT
```

The secret is on the Worker now. It is not in the repository, it is not in the build, and it is
not in the log — `npx wrangler secret list` prints the names and never the values.

### Saying that the secret is required

A secret that nobody sets is a bug waiting to happen, and Cloudflare cannot tell that a Worker
_wants_ a secret it does not have. So the configuration says so:

```jsonc
"secrets": {
	"required": ["IP_SALT"]
},
```

That one line does three things:

- **`wrangler types` knows the name.** The secret is in the generated types, so `env.IP_SALT` is
  a string and a typo in the name is a type error.
- **`wrangler deploy` refuses to go out without it.** If the secret is not on the Worker, the
  deploy stops with a clear error instead of shipping a Worker that cannot sign anybody up.
- **`wrangler dev` warns about it.** A missing secret in `.dev.vars` is a warning, not a
  surprise.

### The code

Two things have to change: something has to read the secret, and the code that reads it must be
mockable.

The second one is the lesson from chapter 14. `cloudflare:workers` is a virtual module that the
Cloudflare adapter provides, and Vitest cannot intercept a virtual module — so nothing a test
loads may import it directly. Chapter 07 made a seam for the database. The secret needs the same
shape.

Create `src/lib/server/env.ts`:

```ts
import { env } from 'cloudflare:workers';

/**
 * The environment the Worker runs in.
 *
 * The bindings and the secrets Cloudflare gives the Worker: the email
 * binding, the address the emails come from and the salt.
 *
 * This module is a seam, and it is the second one. Chapter 07 made a seam
 * for the database, because `cloudflare:workers` is a virtual module that the
 * Cloudflare adapter provides and Vitest cannot intercept a virtual module —
 * so nothing a test loads may import it directly. The secret and the email
 * binding need the same treatment and get the same shape: the code asks this
 * module for what it needs, and a test replaces it with a plain object.
 *
 * The database is not here. It has a module of its own, and it is the one
 * place that knows how to reach it.
 */
export function workerEnv(): Env {
	return env;
}
```

And `src/lib/server/waitlist.ts` reads the salt through it. The constant goes:

```ts
/**
 * The salt for hashing IP addresses.
 *
 * A hash of an IP address is only useful if nobody can turn it back into the
 * address, so the hash is salted. The salt is a secret: its value lives in
 * Cloudflare, not in this repository, and the deploy refuses to go out
 * without it.
 *
 * A hard-coded salt is not much of a secret at all: it is in this file, so
 * anyone can take a list of IP addresses and hash them until one matches.
 * That is why production needs a real secret.
 */
function salt(): string {
	const value = workerEnv().IP_SALT;

	if (!value) {
		throw new Error(
			'IP_SALT is not set. Put it in .dev.vars for development, or run `wrangler secret put IP_SALT`.'
		);
	}

	return value;
}
```

and the hash uses it:

```ts
const bytes = new TextEncoder().encode(`${salt()}:${clientAddress}`);
```

The import at the top of the file joins the others:

```ts
import { z } from 'zod';
import { db } from '#lib/server/db.js';
import { workerEnv } from '#lib/server/env.js';
import { sendMail } from '#lib/server/mail.js';
import { createToken, hashToken } from '#lib/server/tokens.js';
```

### The tests

Two test files read the environment now — `src/lib/server/waitlist.spec.ts` and
`src/lib/server/mail.spec.ts` — and both of them need it to be a plain object.
`src/lib/server/waitlist.spec.ts` gets one more mock, next to the one for the database:

```ts
/**
 * The environment the waitlist reads.
 *
 * The salt is the only thing it needs. There is no email provider here, so
 * the email stays on the outbox — which is what the outbox is for.
 */
vi.mock('#lib/server/env.js', () => ({
	workerEnv: () => ({ IP_SALT: 'test-salt' })
}));
```

And the end-to-end suite needs a salt too, because it runs the real Worker through Wrangler. The
suite already keeps its state in `.wrangler/e2e/`, so it can keep its salt in a file of its own.
Create `.env.test`:

```sh
printf '# The salt the end-to-end tests hash the IP addresses with.\n#\n# It is not a secret: the database it protects is a file under `.wrangler/`\n# that the test suite creates and throws away.\nIP_SALT=e2e-salt\n' > .env.test
```

`.env.test` is one of the two environment files `.gitignore` lets through, so it is committed and
the suite on CI has it.

The suite has to be told to use it. In `playwright.config.ts`, the last of the four commands gets
one more flag:

```ts
`npm exec -- wrangler dev .svelte-kit/cloudflare/_worker.js --port ${PORT} --persist-to ${PERSIST} --env-file .env.test`;
```

### Deploy (secret test)

```sh
npm run deploy
```

The salt is a secret now, the same salt is in Cloudflare and in `.dev.vars`, and the deploy would
not have gone out without it.

## 7. The email

The confirmation email is written to the `email_outbox` table and stops there. The table was
always the record; now the email has to leave the building as well.

### The provider

There is no provider yet, and this chapter picks one: **Cloudflare's own email service** — Email
Sending, the service the `send_email` binding belongs to — because it keeps everything in one
account and because the Worker talks to it through a binding rather than over HTTP with an API
key.

The binding goes in `wrangler.jsonc`:

```jsonc
"send_email": [{ "name": "EMAIL" }],
```

There is no API key, no endpoint and no library. The Worker asks Cloudflare to send the message,
and Cloudflare sends it.

### The sending domain

Cloudflare can only send from an address on a domain it can sign for, so the domain has to be
onboarded. It has to be a zone in your account that uses Cloudflare DNS — Email Service does not
work with DNS hosted somewhere else. If you have one, this is the command:

```sh
npx wrangler email sending enable example.com
```

```text
Email Sending enabled for example.com (enabled: true)
```

That one line is all it prints, because there is nothing for you to add: Cloudflare writes the
DNS records itself and locks them, so they cannot be broken by accident. Four of them:

- `MX` records on `cf-bounce.example.com`, so bounces come back to Cloudflare;
- a `TXT` record for SPF on `cf-bounce.example.com`, which says Cloudflare may send for you;
- a `TXT` record for DKIM on `cf-bounce._domainkey.example.com`, which signs the mail;
- a `TXT` record for DMARC on `_dmarc.example.com`, which says what to do when a signature
  fails. Cloudflare adds this one only if the domain has no DMARC record already.

`npx wrangler email sending dns get example.com` prints the records that are there, which is how
you check them rather than how you install them. They are usually visible within five to fifteen
minutes and can take up to a day; until they are, `send()` throws and the email waits on the
outbox.

> Email Sending is in **open beta** — every `wrangler email sending` command says so. The API may
> still change, which is one more reason the outbox is the record and the send is the attempt.
>
> No domain? The site still works. The delivery step fails, the email stays on the outbox, and
> the signup still succeeds — which is the whole point of writing the record first. A domain is
> for a site that sends real mail to real people.

### The address the mail comes from

The from address is a variable, not a secret: there is nothing to hide about it, and it changes
when the domain changes. `wrangler.jsonc` gets it:

```jsonc
"vars": {
	"EMAIL_FROM": "waitlist@example.com"
},
```

Put your own address there — one on the domain you just onboarded.

### Who may receive the mail

This is the one place the free plan stops. On Workers Free, `send()` refuses every recipient that
is not a **verified destination address** in your account, and the error code is
`E_RECIPIENT_PLAN_RESTRICTED`. A destination address is an address Cloudflare has sent a
verification email to and you have clicked the link in; add one under **Compute → Email Service →
Email Routing → Destination Addresses**. Sending to a verified address is free on every plan.

So on the free plan, test the form with an address you have verified, and the email arrives.
Sending to whoever typed their address into the form — which is what a real waitlist does — needs
the **Workers Paid plan**, from $5 a month, and that wants a card.

### The code (mail module)

The mail module writes the row and then hands the message over. Replace the body of `sendMail()`
in `src/lib/server/mail.ts`:

```ts
/**
 * Put an email in the outbox, and try to send it.
 *
 * The row is written first, so the email is on the record even if everything
 * after this line goes wrong.
 */
export async function sendMail(mail: Mail): Promise<void> {
	const result = await db()
		.prepare(`INSERT INTO email_outbox (recipient, subject, body) VALUES (?, ?, ?)`)
		.bind(mail.to, mail.subject, mail.body)
		.run();

	await deliver(result.meta.last_row_id, mail);
}
```

`last_row_id` is the id of the row that was just written, and it is how the delivery finds the
row again.

The delivery is the new part:

```ts
/**
 * Hand the email to the mail provider.
 *
 * The provider is a Cloudflare binding, so there is no API key to keep and no
 * HTTP call to make: the Worker asks Cloudflare to send the message.
 *
 * There may be no provider — the binding is optional, and the outbox is what
 * the site needs either way. When there is one, the row is marked as sent.
 */
async function deliver(id: number, mail: Mail): Promise<void> {
	const provider = workerEnv().EMAIL;

	if (!provider) {
		return;
	}

	try {
		await provider.send({
			from: workerEnv().EMAIL_FROM,
			to: mail.to,
			subject: mail.subject,
			text: mail.body
		});

		await db()
			.prepare(
				`UPDATE email_outbox
				 SET sent_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
				 WHERE id = ?`
			)
			.bind(id)
			.run();
	} catch (error) {
		/*
		 * The email is on the outbox and the `sent_at` is empty, so it is
		 * still waiting to be sent. The signup worked, and the log says why
		 * the email did not.
		 */
		console.error('The confirmation email could not be sent.', error);
	}
}
```

Three things in there are worth reading twice.

**The record comes first.** The row is written before the provider is asked. A provider that is
down, a domain that is not onboarded, an address that bounced — none of them cost a signup,
because the signup is already on the record. That is the outbox pattern doing its job, and it is
why chapter 10 wrote the table before it had a provider.

**The failure is caught.** `send()` throws when the provider refuses the message, and a thrown
error in the middle of a form action is a 500 and a lost signup. The catch keeps the signup and
loses the email, which is the right way round: the email can be sent again, because it is still
on the outbox with an empty `sent_at`.

**The provider is optional.** There may be no binding at all — in a test, for instance — and then
the email stays on the outbox. The binding is in `wrangler.jsonc`, so the deployed Worker always
has one.

One more thing about that binding: in `wrangler dev` it is simulated. Wrangler logs the message
and saves it to a file instead of sending it, so nothing leaves your machine while you develop —
and `sent_at` is still set, because the call succeeded.

### The tests (mail module)

`src/lib/server/mail.spec.ts` needs a provider, and it needs to be able to break one:

```ts
/**
 * The fake mail provider.
 *
 * It records what it was asked to send, and it can be told to fail — which is
 * what a provider that is down looks like.
 */
const provider = vi.hoisted(() => ({
	sent: [] as { to: string; subject: string; text?: string }[],
	failing: false
}));

vi.mock('#lib/server/env.js', () => ({
	workerEnv: () => ({
		IP_SALT: 'test-salt',
		EMAIL_FROM: 'waitlist@example.com',
		EMAIL: {
			send: async (message: { to: string; subject: string; text?: string }) => {
				if (provider.failing) {
					throw new Error('The provider is down.');
				}

				provider.sent.push(message);

				return { messageId: 'test-message' };
			}
		}
	})
}));
```

`vi.hoisted` is there because `vi.mock` is hoisted above the imports, and the factory runs before
the module body — a plain `const` would not exist yet.

The `beforeEach` that used to only reset the database resets the fake provider too, so every test
starts with nothing recorded and nothing broken:

```ts
beforeEach(() => {
	resetTestDatabase();
	provider.sent = [];
	provider.failing = false;
});
```

Without those two lines the second test would see the message the first one recorded, and its
`toEqual([...])` would fail on a list of two.

Three tests come with it: the provider is asked to send the email, the row is marked as sent when
it takes it, and the row is _not_ marked when it refuses:

```ts
it('keeps the email on the outbox when the provider is down', async () => {
	provider.failing = true;

	// The failure is logged, and the log is noise in the test output.
	const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

	await sendMail({
		to: 'sam@example.com',
		subject: 'Confirm your ASK waitlist signup',
		body: 'Hello, the link is in here.'
	});

	const db = testDatabase();
	const { results } = await db
		.prepare('SELECT sent_at FROM email_outbox')
		.bind()
		.all<{ sent_at: string | null }>();

	// The email is on the outbox and it is still waiting to be sent.
	expect(results[0].sent_at).toBeNull();

	logged.mockRestore();
});
```

The test database needs to say which row was written, so `src/lib/testing/d1.ts` grows one field —
in the type, and in the `run()` that fills it:

```ts
run: () => Promise<{ success: true; meta: { changes: number; last_row_id: number } }>;
```

The `run()` that fills it grows with it, inside `prepare()`:

<!-- prettier-ignore -->
```ts
			const run = async (): Promise<{
				success: true;
				meta: { changes: number; last_row_id: number };
			}> => {
				const result = statement.run(...bound);
				return {
					success: true,
					meta: {
						changes: Number(result.changes),
						last_row_id: Number(result.lastInsertRowid)
					}
				};
			};
```

`node:sqlite` calls it `lastInsertRowid` and D1 calls it `last_row_id`; this is the one place the
two names meet. Leave it out and `last_row_id` is `undefined`, the `UPDATE` that marks the email
as sent matches no row, and the test that expects a `sent_at` fails.

### Deploy (email test)

```sh
npm run deploy
```

Fill the form in with the address you verified as a destination address — or with any address at
all, if the account is on Workers Paid — and the email arrives. Press the button on the
confirmation page, and the address is confirmed.

## 8. A domain of your own

The `workers.dev` address is fine for a site nobody has heard of. A site with a name needs a
domain, and the domain has to be a zone in the same Cloudflare account. This is the second place
the free plan stops: a domain is not included, Cloudflare sells them like everybody else does, and
buying one wants a card. Nothing else in the chapter needs one.

Add a **custom domain** to `wrangler.jsonc`:

```jsonc
"routes": [
	{
		"pattern": "ask.example.com",
		"custom_domain": true
	}
],
```

A custom domain is not a DNS record you write by hand: Cloudflare creates it, points it at the
Worker and issues the certificate. The deploy does it, and it prints the domain when it is done.

Then put the new address in `src/lib/config.ts` — and in `src/lib/components/Seo.svelte.test.ts`,
the same two lines as section 5 — and deploy once more, because the address is part of the build:

```sh
npm run deploy
```

## 9. The deploy from CI

A deploy you have to remember to do is a deploy that does not happen. Chapter 16 gave the
repository a pipeline; this section gives it a deploy.

### The credentials

The CI machine cannot log in the way you do — there is no browser and no person. It needs an
**API token** instead.

Create one in the dashboard: **My Profile → API Tokens → Create Token**. Cloudflare's own
guidance is to start from the **Edit Cloudflare Workers** template and scope it to the one
account; the permissions this workflow actually uses are:

| Permission                    | Why                                      |
| ----------------------------- | ---------------------------------------- |
| Account → **Workers Scripts** | Edit — to upload the Worker              |
| Account → **D1**              | Edit — to apply the migrations           |
| Zone → **Workers Routes**     | Edit — only if you added a custom domain |

The Worker already exists — section 4 deployed it — so the token only ever edits, and there is no
separate permission for creating one. If a step is refused, the message says the token is not
authorized for it: add the permission that step needs and run it again.

The account id from section 2 is the other half. Both go into the repository as secrets —
**Settings → Secrets and variables → Actions → New repository secret**:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

Neither is in the repository, neither is in the workflow file, and neither is in the log.

### The workflow

Create `.github/workflows/deploy.yml`:

```yaml
# The deploy.
#
# The workflow in `ci.yml` checks the project; this one ships it. It runs
# when a change lands on `main`, and it is the only job that talks to the
# Cloudflare account.
#
# The credentials are two secrets — an API token and the account id — and
# neither of them is in this file or in the repository.

name: Deploy

on:
  push:
    branches: [main]
  # The button in the Actions tab, for a deploy you want to do by hand.
  workflow_dispatch:

# Least privilege: this workflow reads the repository and writes to
# Cloudflare. It never writes to the repository.
permissions:
  contents: read

# One deploy at a time. A new push does not cancel the deploy in progress:
# half a deploy is worse than a late one.
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: false

jobs:
  deploy:
    name: Deploy to Cloudflare Workers
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      # Husky installs git hooks. A CI machine has no use for them, and
      # `npm ci` runs the `prepare` script that does it.
      HUSKY: 0
      # The credentials. Wrangler reads them from the environment, so the
      # token never has to be typed anywhere.
      CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
      CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
    steps:
      - name: Check out the repository
        uses: actions/checkout@v7

      - name: Set up Node
        uses: actions/setup-node@v7
        with:
          # The version the project pins in `.nvmrc`. One source of truth.
          node-version-file: '.nvmrc'
          # The npm cache, keyed on the lockfile.
          cache: 'npm'

      - name: Install the dependencies
        run: npm ci

      # The migrations first: the code that is about to be deployed expects
      # the schema that is about to be there.
      #
      # Wrangler skips the confirmation when it is not talking to a person,
      # so this is the same command a developer runs by hand.
      - name: Apply the database migrations
        run: npm run db:migrate:remote

      # The build and the upload. `npm run deploy` is `npm run build` and
      # `wrangler deploy`, and the build is the piece that needs the
      # Cloudflare types.
      - name: Deploy
        run: npm run deploy
```

**The migrations come first.** The code that is about to be deployed expects the schema that is
about to be there, and the other order is a deploy that fails on every request that touches the
database. Wrangler skips the confirmation when it is not talking to a person, so the command in
the workflow is the same one you run by hand.

**The concurrency is not cancelled.** Chapter 16 cancelled a run that a newer push made
pointless. A deploy is not pointless: it is a deploy that is half done. The second one waits.

### What the deploy does not do

It does not create the database, and it does not set the secret. Both of those are one-off
things that belong to the account, not to the pipeline:

- the database was created in section 3, and the migrations keep its shape up to date;
- the secret was set in section 6, and a deploy never deletes a secret.

## 10. When it goes wrong

A Worker is a black box until it is not. Three commands open it up.

### The logs

```sh
npx wrangler tail
```

```text
Successfully created tail, expires at 12/6/2026, 3:04:11 PM
Connected to get-ask, waiting for logs...
POST https://get-ask.michael.workers.dev/up-to-date - Ok @ 12/6/2026, 3:04:11 PM
  (error) The confirmation email could not be sent. Error: Recipient not allowed by plan
```

The tail streams the logs of the deployed Worker while somebody uses the site. It is the same
`console.log` you already write — `console.error` shows up as `(error)` — and it is the first
place to look when a request behaves differently on Cloudflare than it did on your machine. That
last line is the error from section 7: the recipient is not a verified destination address.

### The versions

Every deploy is a version, and the versions are all still there:

```sh
npx wrangler versions list
```

```text
┌──────────────────────┬────────────┬──────────────────────────────┐
│ Version ID           │ Created    │ Source                      │
├──────────────────────┼────────────┼──────────────────────────────┤
│ 1f2e3d4c-5b6a-7988  │ 1 minute   │ Uploaded from Wrangler 4.16 │
│ 0c9b8a7d-6e5f-4a3b  │ 1 hour     │ Uploaded from Wrangler 4.16 │
└──────────────────────┴────────────┴──────────────────────────────┘
```

### The way back

A deploy that broke something is a deploy you undo:

```sh
npx wrangler rollback
```

```text
Finding latest stable Worker Version to rollback to
Please provide an optional message for this rollback (120 characters max) › (Rollback)
▲ You are about to rollback to Worker Version 0c9b8a7d-6e5f-4a3b.
│ This will immediately replace the current deployment and become the active deployment across all your deployed triggers.
│ However, your local development environment will not be affected by this rollback.
│ Rolling back to a previous deployment will not rollback any of the bound resources (Durable Object, D1, R2, KV, etc).
Are you sure you want to deploy this Worker Version to 100% of traffic? › (Y/n)
Performing rollback...
```

It asks for a message to put on the version, which is what the next `wrangler versions list` shows
as the source of the rollback.

It takes a version id as well, if you know which one you want: `npx wrangler rollback <version-id>`.

One thing a rollback does not do is roll back the database. The migrations that went out with the
broken deploy are still applied, and D1 has time travel for that — but that is a chapter of its
own.

## 11. Update the status tables

Chapter 17 is the last one, so both status tables change shape.

In `README.md`, in the **Status** table, replace the row for chapter 17:

```text
| 17      | Deploy                                                            | planned |
```

with:

```text
| 17      | [Deploy](docs/17-deploy.md)                                       | done    |
```

And the **Scripts** table in the same file gains two rows, next to the other `db:` scripts:

## What's Next?

After successfully completing this guide, you have a high-quality project.
For readers interested in advanced features and technical deep dives, see
[Chapter 18: Beyond the Guide - A Future Roadmap](docs/18-future-roadmap.md).

```markdown
| `npm run deploy` | Build the site and ship it to Cloudflare Workers |
| `npm run db:migrate:remote` | Apply the migrations to the database in Cloudflare |
```

In `docs/README.md`, in the chapter table, replace the row for chapter 17:

```text
| 17  | Deploy                                                    | Ship it to Cloudflare Workers                                                      |
```

with:

```text
| 17  | [Deploy](17-deploy.md)                                   | Ship it to Cloudflare Workers                                                      |
```

And the sentence that says which chapters are not written yet:

```text
Chapter 17 is not written yet. It will land here as a commit.
```

becomes:

```text
Every chapter is written. The tutorial ends here.
```

The **The stack** list in the same file already has a line about Cloudflare Workers. It does not
gain a new one — that line gains the secret:

```markdown
- **Cloudflare Workers** (via `@sveltejs/adapter-cloudflare`) with **D1** for the waitlist
  and a **secret** for the salt
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 12. Checkpoint

```sh
npm run check
npm run lint
npm test
npm run build
npm run test:e2e
```

All five must pass — the same five the workflow runs, in the same order.

Then look at the site. Open the address the deploy printed and walk it:

- the homepage loads;
- the blog lists the posts, and a post opens;
- `/up-to-date` shows the announcement and the form;
- the form takes an address, and the confirmation email arrives — to an address the account has
  verified, unless the account is on Workers Paid.

That last one is the one that matters. It is the first time the site has done the thing it exists
for, on an address that is not yours, with a database that is not a file on your disk.

## 13. Commit

```sh
git add -A
git commit -m "feat: deploy the site to Cloudflare Workers"
```

Then push it and let the workflow do it:

```sh
git push
```

The **Deploy** workflow starts, applies the migrations and uploads the Worker. When it is green,
the site on `workers.dev` is running the commit you just made.

> The first run needs the API token and the account id in the repository secrets. Without them
> the workflow fails at the deploy step with a message about not being authenticated, and
> nothing is uploaded.

That is the end of chapter 17, and the end of the tutorial. Sixteen chapters ago the project was
an empty directory with a `package.json` in it. It is now a site on the internet, with a database,
a secret, an email that arrives and a pipeline that ships it — and every part of it explained
along the way.
