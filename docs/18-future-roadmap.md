# Chapter 18 — Where to go next

**What you get:** a map of the work that is left, in the order it is worth doing — and a short
list of the things that are deliberately not on it.

**Time:** about 20 minutes of reading. Nothing is built in this chapter.

> This chapter assumes chapter 17 is done.

---

## 1. The brief

The guide ends with a site that works. It is built, it is tested, it is deployed, and a visitor can
join the waitlist and confirm their address. Two things follow from that, and they are why this
chapter exists.

**The site is not the product.** ASK is the accessible survey kit; this site announces it and
collects the people who want it. The announcement site has now outgrown the job it was given. Its
own copy promises things it does not do: an email when the kit is ready, an unsubscribe link in
every email after the first, a way to be removed from the list, and legal pages that still say they
are placeholders. Those sentences are on the pages a visitor reads before they hand over an email
address.

**Some of the work only matters at a scale this site has not reached.** Monitoring, caching,
staging environments, rollbacks: all of it is real, and all of it is premature. A list that mixes
"send the early-access email" with "install a distributed tracing stack" is a list nobody finishes.

So this chapter does three things. It turns the promises the site already makes into work items. It
adds the operational work that has to be in place before the next person arrives. And it says out
loud what is not going to be done, because a roadmap that only lists things is a wish list.

The rule for everything below: an item says what it is, why it matters _here_, what it touches, and
how big it is. An item that cannot be written that way is not ready to be on the list.

## 2. What the site does today

The inventory, so the list below has something to sit on.

| Part          | What it is                                             | Where it lives                      | State                       |
| ------------- | ------------------------------------------------------ | ----------------------------------- | --------------------------- |
| Home page     | The pitch, entirely static                             | `src/routes/+page.svelte`           | Done                        |
| Blog          | Three posts, Markdown, rendered at build time          | `src/content/blog/`                 | Done                        |
| Up to Date    | The announcement and the waitlist form                 | `src/routes/up-to-date/`            | Reads D1 on every request   |
| Waitlist      | Signup, rate limit, double opt-in                      | `src/lib/server/waitlist.ts`        | Done                        |
| Email         | One email, written to an outbox and sent by Cloudflare | `src/lib/server/mail.ts`            | One email only              |
| Announcements | Read from D1, published with `npm run db:seed:remote`  | `src/lib/server/announcements.ts`   | No publishing path          |
| Legal pages   | Privacy, terms, about                                  | `src/routes/{privacy,terms,about}/` | Placeholder text            |
| Accessibility | Dark palette, focus management, axe on the home page   | Chapter 13                          | One page checked            |
| Deploy        | Workers, D1, the `send_email` binding, the `IP_SALT`   | Chapter 17                          | Production only, no staging |

Two things in that table are worth reading twice, because most of the list below comes from them.
The email module writes to an outbox and sends one message. The announcements have no way in except
the terminal.

## 3. Keep the promises the site makes

These four items are not new ideas. They are sentences that are already on the site, waiting for the
code to catch up.

### 3.1 The email when the kit is ready

**Where the promise is.** The Up to Date page: "We will email you to confirm your address, and once
more when ASK is ready to try." The terms: "One email to confirm the address, one when the kit is
ready to try, and nothing else." The privacy page says it a third time.

**What it takes.** A way to select the confirmed addresses, and a second email that is not the
confirmation. The selection is the easy half — `waitlist_signups` already has the `status` column
and the check for `confirmed` is already written in `src/lib/server/waitlist.ts`. The sending is the
half with a trap in it: this is a bulk send, and a loop that pushes a few hundred emails inside one
request will hit the request timeout and then find out that nobody received the last of them.
Batch it, or run it from a scheduled Worker in pages of fifty.

**What it touches.** The `waitlist_signups` table, the `email_outbox` table, and a new module next to
`src/lib/server/waitlist.ts` — `src/lib/server/early-access.ts` — that selects the addresses and
writes one outbox row each. Nothing else changes: `sendMail()` already does the right thing with a
row.

**Size:** an afternoon for the sending, a day if it runs on a schedule.

**Done when:** the outbox holds one row per confirmed address and the count matches the confirmed
count in the table.

### 3.2 The unsubscribe link

**Where the promise is.** The terms: "Every email after you confirm has an unsubscribe link." The
privacy page: "Every email after the confirmation has a link to unsubscribe."

**What it takes.** A route, and somewhere to put the token, which is the part that is easy to miss.
`waitlist_signups` has `token_hash` and `token_expires_at`, and that is the confirmation token:
`confirmWithToken()` sets `token_expires_at` to `NULL` when it confirms and leaves the hash of the
spent token in the row. Reusing that column for the unsubscribe link would break confirmation for
anybody who signs up again, so the honest fix is a second pair of columns — or a separate
`unsubscribe_tokens` table — and its own migration. Chapter 08's rule stands: migrations are a
history, so this is a new file in `migrations/`, not an edit to `0001_initial.sql`.

The status needs a third value too. The constraint in `0001_initial.sql` is
`status IN ('pending', 'confirmed')`, so `unsubscribed` means a new migration and a new constraint.

**What it touches.** A new migration, `src/routes/unsubscribe/`, and the email bodies in
`src/lib/server/waitlist.ts` and `src/lib/server/early-access.ts`. The route is the same shape as
the confirmation route in chapter 10: a link carries a token, the route looks it up by hash, and the
row is changed.

**Size:** an afternoon.

**Done when:** an address that unsubscribes receives nothing further, and the confirmation flow still
works for somebody who signs up again afterwards.

### 3.3 The removal-on-request path

**Where the promise is.** The privacy page: "Write to us and we will remove your address and confirm
when it is done." The terms say the same thing in one line.

**What it takes.** Two things that do not exist. There is no contact address — privacy, terms and
about all say "Placeholder contact details. The real address goes here." And there is no code that
deletes a row.

The delete is the interesting part, because an address is in three tables, not one.
`waitlist_signups` holds it. `email_outbox` holds it in the `recipient` column, on every email ever
written. `audit_log` holds it as the `detail` of every `waitlist.signup` and `waitlist.confirmed`
event. Deleting the signup row and calling it done leaves the address sitting in the other two.

So the decision is: delete from all three, or anonymise the outbox and the audit log and delete only
the signup. Both are defensible. Which one you chose has to be written down, because the audit log
is the record you will want when something goes wrong.

**What it touches.** A new route, a migration if the audit log changes shape, and the three legal
pages.

**Size:** a day, most of it in deciding what "removed" means.

**Done when:** a request with a known address leaves nothing behind that identifies the person.

### 3.4 Replace the placeholder legal copy

**Where it is.** `src/routes/privacy/+page.svelte`, `src/routes/terms/+page.svelte` and
`src/routes/about/+page.svelte` each say the words are an outline "and they get replaced before the
site goes live". They have not been replaced.

One of them also promises a feature: the terms say that if the terms change "we ask you to agree
again before we send you anything else". There is no re-consent step, and the schema has nowhere to
record a terms version. Either build it — a `terms_version` column and a step in the form — or change
the sentence. A promise the site cannot keep is worth less than no promise.

**Size:** a morning of writing, and somebody who knows the law if you want one.

## 4. Run the site day to day

The site works. This section is about the day it is a live service and somebody notices something.

### 4.1 Publish an announcement without the terminal

**Today.** An announcement is a row in the `announcements` table, and the only way in is
`npm run db:seed:remote`, which runs `scripts/seed.sql`. That works, but it means an announcement
is a SQL file: the person writing it has to escape the quotes in the body, and the file is named
after the database rather than after the announcement.

**Two ways out.** A script — `scripts/publish-announcement.mjs`, taking a title and a body and
writing the row — needs no authentication and no new route. An `/admin` route needs a password, a
session, a secret and a story about CSRF, which is a lot of surface for one author and one site.
Take the script. The site has one author, and the terminal is not the problem.

**Size:** an hour for the script, a day for the route.

### 4.2 Announcements that can carry a link

`toParagraphs()` in `src/lib/utils/text.ts` splits the body on blank lines and does nothing else.
A URL in an announcement body is plain text, not a link — so an announcement cannot point at the
blog post it is about, or at the release.

Two fixes. The narrow one: recognise bare URLs and make them links, which is a few lines and no new
dependency. The wide one: Markdown in the body, which needs a parser that runs at request time,
because the body lives in the database and not in a folder the build can read.

Take the narrow one, and do not forget the accessibility consequence. The project promised itself
otherwise: the home page says that progress never relies on colour alone, and chapter 13 keeps to
it. A link that is a different colour and nothing else fails that, so the fix has to carry an
underline or a border.

**Size:** an hour.

### 4.3 Read the waitlist as a list

The addresses are rows in a table, and there is no route, no script and no export that turns them
into something you can read, paste or count.

What it wants is an export — one address per line, or a CSV — for the day somebody has to contact
the waitlist by hand, and a count for the site owner. `wrangler d1 execute --remote` prints a table,
which is a way of seeing the list, but not a way of using it.

The count has to name the number it is counting. The honest one is the confirmed addresses; a
`pending` row is somebody who has not pressed the button yet, and a person who has not confirmed
their address should not be in a mail merge.

**Size:** an hour.

### 4.4 Retry the emails that did not send

`src/lib/server/mail.ts` writes the row to `email_outbox` first and hands it to the provider
second. If the provider throws, the row stays with `sent_at` empty and the error is logged — and
nothing ever looks at that row again. A Cloudflare outage during a signup therefore loses that
confirmation email: the person is on the list, and nobody ever told them.

The outbox is already the right shape for a retry. It needs a sweeper: a scheduled Worker that
picks up rows where `sent_at IS NULL` and are older than a few minutes, tries again, and gives up
after a few attempts. Put the sweeper in a cron trigger in `wrangler.jsonc`, not inside
`sendMail()` — `sendMail()` is on the request path, and a request must never wait on a provider
that is already failing.

**Size:** an afternoon, plus the trigger.

### 4.5 Look after the tables

`request_log` gets a row per attempt and nothing ever removes them. `audit_log` gets a row per
event. Both grow for the life of the site.

The rate limit has a shape worth fixing while you are in there. It counts _attempts_, not signups:
somebody who has already confirmed and signs up again is still spending budget, and five people
behind one office router share one budget, because the budget is per hashed IP. That is the right
call against abuse and the wrong call against a shared address. The rate limit needs two limits —
attempts, and confirmed signups — rather than one.

The retention rule has to match what the privacy page says, which is that the address is kept "until
you ask us to delete it". The address, not the hash. A salted hash of an IP address is personal data
in a good number of jurisdictions, and the privacy page currently lists that hash as one of the two
things it keeps — so the rule for `request_log` needs writing down rather than leaving to a default.

**Size:** a day.

### 4.6 A staging environment before the next deploy

Chapter 17 deploys to production. Every commit since, and every commit after this chapter, goes
straight to the live site.

Wrangler environments are named blocks in `wrangler.jsonc`, and the bindings are **not** inherited:
D1, the vars and the secrets all have to be redeclared in full inside `[env.staging]`, or the
binding simply does not exist there. Give staging its own database — `wrangler d1 create
get-ask-staging` — and apply the same three migrations to it.

The trap worth knowing before you find it: preview deployments use the **top-level** bindings, so a
preview URL can read and write production D1 unless the preview is pointed at the staging
environment. `preview_database_id` only affects local `wrangler dev`, and nothing else.

Two things belong in the same session, because they are the same muscle: `wrangler versions upload`
and `wrangler rollback`. A version is an immutable snapshot of code and configuration; a deployment
is what sends traffic to it; a rollback creates a _new_ deployment of the old version at 100%. What
a rollback does not do is undo D1 writes — if a bad deploy wrote bad data, rolling back fixes the
code and not the data, and that needs a migration of its own.

**Size:** an afternoon, and the highest-value afternoon on this list.

## 5. Keep the accessibility claim honest

The site claims WCAG 2.2 AA on the home page and on the about page, and chapter 13 audited it to
that level. Three things would make the claim stronger.

### 5.1 An accessibility statement

There is no page that says what was tested, what was not, and how to report a problem. That document
is called an accessibility statement, and a site making this claim is expected to have one.

It belongs at `/accessibility`, it needs a version and a date, and it should list the manual checks
that were done and the ones that were not. The statement is a claim about _this site_; the product's
own statement is a different document and belongs with the kit.

**Size:** an afternoon, mostly writing.

### 5.2 axe on every route, not just the home page

`src/routes/+page.svelte.test.ts` is the only axe test in the repository. The blog, the post
pages, the Up to Date page, the confirmation page, the legal pages and the error page are checked by
nothing.

The Up to Date page matters most: it is the only page with a form, and a form is where
accessibility failures live. The confirmation page has a button and a status message and a
POST-then-render flow that axe has never seen.

The cheapest way to cover them all is the end-to-end suite from chapter 15: run `axe.run()` against
the page in a Playwright test, one test per route. Two of the routes are already visited by that
suite — `/up-to-date` and `/confirm` — so those two are a copy of a test that exists. The rest are
new visits, and the legal pages and the error page are three lines each.

**Size:** an afternoon, and it belongs in the same pull request as whatever changed the markup.

### 5.3 The manual passes, on a schedule

Chapter 13 was explicit that the automated checks are the floor and not the ceiling, and left the
manual work to a person: keyboard only, a screen reader, 200% zoom, forced colours, reduced motion.
Nothing tracks that, so it does not happen. A check with a name and a date attached to it happens.

**The checklist is the first thing to fix.** Chapter 13 points at a manual checklist in chapter 02,
and chapter 02 has no such checklist. It has the skip link, the focus ring and the link colours, but
not the passes. A checklist nobody wrote down is a checklist nobody does, and the accessibility
statement in 5.1 cannot list what was not tested until somebody writes down what the tests are.

**The confirmation flow is the one to test.** The page announces its result with `role="status"` —
the right role for it — but the element only enters the DOM after the form posts, because it sits
inside an `{#if form?.confirmed}` block. A live region that arrives with its content already in it
is not reliably announced, and the reader who pressed the button is the one who most needs to be
told. The fix is to keep the region in the DOM and put the message inside it.

The focus is not lost. `afterNavigate` in `src/routes/+layout.svelte` moves focus to the `main`
landmark after the post, and the message sits inside that landmark. But "the focus moved" and "the
message was announced" are two different things, and only a screen reader tells you which one
happened.

`prefers-reduced-motion` is not in the project either. The site has no animation, so there is
nothing to honour today — but the rule belongs in the checklist before there is something to honour.

**Size:** a day per pass, twice a year, which is the number that makes it a habit.

## 6. When there is traffic

None of this is needed for the site to work. It is needed for the site to keep working when it
matters.

### 6.1 A domain, and the real `site.url`

`src/lib/config.ts` still says `https://get-ask.example.workers.dev`. Every canonical URL, the
sitemap and the feed are built from that one constant, so it is the first thing to fix and it takes
a minute. Chapter 17's deploy prints the real `workers.dev` address; copy it there.

A domain of your own is the step after that. It costs money — the Workers free plan does not
include it — and it is what makes the `EMAIL_FROM` address in `wrangler.jsonc` a real sender, because
Cloudflare has to be able to send from the domain. Chapter 17 also notes that sending to an
arbitrary recipient needs the Workers Paid plan; a domain does not change that.

**Size:** an hour of configuration, plus the DNS.

### 6.2 Cache headers for the things that do not change

Almost the whole site is prerendered. The home page, the blog and its posts, the legal pages and
the about page all say `export const prerender = true`, and `sitemap.xml` and `rss.xml` are
prerendered too — they are static files that change only when the site is rebuilt, which is why a
new post is not in the sitemap until the next deploy.

Nothing says how long a browser or a CDN should keep any of that. The prerendered pages and the
files under `static/` can carry a cache policy that says so, and they are the bulk of what a
visitor downloads.

Two pages must not be cached. `/up-to-date` reads the announcements and the waitlist on every
request, and it is the page that changes when something happens. `/confirm` carries a token in its
query string, and a cached copy of that page is a page somebody else can be shown.

**Size:** an hour.

### 6.3 Watching it

There is no uptime check on the site, and nothing reads the `audit_log` table that every signup and
every confirmation writes to. `wrangler tail` is the tool, and it is manual.

The minimum once there is traffic: an uptime check on the site and on `/up-to-date` — the second one
matters more, because the home page is static and stays up even when D1 is not — and a habit of
looking at the audit log when a signup goes wrong.

**Size:** an afternoon, once there is traffic.

## 7. The product, which is not in this repository

The about page says: "The site you are reading is built with the same kit, and it is open source."
Neither half is true yet. The site's components are hand-written on top of shadcn-svelte in
`src/lib/components/`, and the kit is not published anywhere. The blog's "building in the open" post
has the same shape: it is a changelog for a repository nobody can see.

So there are two paths, and the choice belongs to the person who owns the kit. Publish the kit and
build the site's own waitlist form with it, which makes the sentence true and gives the kit its
first real consumer. Or change the sentence and keep the kit to itself for now. The first is a
project of its own; the second is an afternoon.

The kit also wants its own documentation — every question type, every state, every error — and that
belongs in the kit's repository, not in this one. This repository is the announcement site and the
tutorial that builds it.

## 8. What is deliberately not on the list

These are the items that sound like good ideas on a generic list and are not good ideas here. Each
one has been considered and rejected, and saying so is the point.

- **More languages.** The site is English, `site.locale` is `en_GB`, and the audience wants early
  access to an English product. A second language is a translation problem, not a feature, and it
  doubles the accessibility work: every language needs its own screen-reader pass, its own contrast
  check and its own fonts.
- **Real-time updates.** The only thing that changes on the site is the announcement, and it is read
  from the database on every request. A WebSocket adds a connection to keep alive for a page a
  reader visits occasionally, and makes the freshness of the announcement depend on a second system
  instead of the database.
- **Personalisation.** There is one kind of visitor: a person who wants early access. There is no
  account, no session and no history to personalise against, and adding them to make the site
  cleverer would add the privacy problems the privacy page promises not to have.
- **Analytics.** The privacy page says "We do not set tracking cookies, and we do not run
  analytics." For a product whose whole argument is that it does not treat people as a data source,
  that sentence is part of the pitch. If measurement ever becomes necessary, it has to be
  consent-based and privacy-preserving, and the waitlist already collects consent — the pattern is
  already there.
- **Points, badges, leaderboards.** The site is an announcement page for a survey tool. There is
  nothing to score.
- **AI in the browser.** Nothing on the site reasons about anything. A survey kit that summarises
  answers with a model would be a different product with a different risk profile, and it is not
  something to bolt onto a marketing site.
- **A public API, an SDK, OpenAPI.** There is no API to document. The waitlist is a form post and
  the announcements are a table. The one thing worth exposing to other programs is the kit, and that
  belongs with the kit.
- **A component gallery.** The design system in `src/routes/layout.css` and `src/lib/components/` is
  small and has no stories to show. The thing that deserves a gallery is the kit — every question
  type, every state, every error — and it is not in this repository.
- **Caching infrastructure, queues, microservices.** A site that writes one row and reads a handful
  of others does not have a scaling problem. The queries in `src/lib/server/waitlist.ts` are indexed
  and they are fast.

## 9. How to order the work

The order is not by size. It is by what goes wrong if the item is missing.

**First: the things about other people.** The legal copy, the removal path, the unsubscribe link, the
contact address. These are promises about somebody else's data and somebody else's inbox, and they
are on the pages a visitor reads before trusting the site with an email address. Nothing else on
this list matters if these are wrong.

**Second: the things about the site surviving its next bad day.** The staging environment, the
outbox retry, the tables that grow. These are the items that turn a bad afternoon into a bad week.

**Third: the things about the claim.** The accessibility statement, axe on every route, the manual
passes. The claim is already being made; these make it true rather than bold.

**Fourth: the things about traffic.** The domain, the cache headers, the monitoring. They are real
and they can wait for the traffic.

If you want a shorter answer than that, here are the sizes:

| You have                        | Do this                                                         |
| ------------------------------- | --------------------------------------------------------------- |
| An hour                         | `site.url`, the contact address on the three legal pages        |
| An afternoon                    | The outbox retry (4.4), axe on every route (5.2)                |
| A day                           | The publish script (4.1), the export (4.3), the statement (5.1) |
| A weekend                       | Staging (4.6), then the early-access email (3.1)                |
| Before you say the site is live | The legal copy (3.4), the removal path (3.3), the domain (6.1)  |

## 10. Update the status tables

Mark chapter 18 as done.

In `README.md`, in the **Status** table, add a row after chapter 17:

```text
| 18      | [Where to go next](docs/18-future-roadmap.md)                   | done  |
```

In `docs/README.md`, add a row after chapter 17:

```text
| 18  | [Where to go next](18-future-roadmap.md)              | The work that is left, and the work that is not                          |
```

And replace the sentence about where the tutorial ends. In `docs/README.md`, replace:

```text
Every chapter is written. The tutorial ends here.
```

with:

```text
Every chapter is written. The tutorial ends here, and chapter 18 is the map of what comes next.
```

Then run Prettier so the table alignment stays consistent:

```sh
npm run format
```

## 11. Checkpoint

There is no code to check, so the checkpoint is the state of the site rather than the state of the
repository. Three queries against the deployed database, and they say everything worth knowing about
the waitlist:

```sh
# Who is on the list, and how many of them have confirmed.
wrangler d1 execute get-ask --remote --command \
  "SELECT status, COUNT(*) AS n FROM waitlist_signups GROUP BY status"

# The emails that were written and never handed over.
wrangler d1 execute get-ask --remote --command \
  "SELECT COUNT(*) AS n FROM email_outbox WHERE sent_at IS NULL"

# The rate limiter's log, which nothing prunes.
wrangler d1 execute get-ask --remote --command \
  "SELECT COUNT(*) AS n FROM request_log"
```

| Query             | What it tells you                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Signups by status | A `pending` row that has been there for days is somebody whose confirmation email never arrived — item 4.4. A `confirmed` row is a real address. |
| Outbox not sent   | Anything above zero is an email the provider refused, and nobody has gone back for it — item 4.4.                                                |
| Request log       | The rate limiter's log, and it only ever grows — item 4.5.                                                                                       |

If you only check one thing, check the first one. It is the only one of the three that is about a
person.

## 12. Commit

This chapter is a document, so the commit is the document:

```sh
git add -A
git commit -m "docs: add the chapter 18 roadmap"
```

That is the end of the guide. The next chapter is the one you write, and section 3 is where to
start: the site already promises an email that nobody sends.
