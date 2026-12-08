# Get ASK

Product announcement site for **ASK — the Accessible Survey Kit**, currently under development.

The site has three parts:

- a **static homepage** with the marketing pitch,
- a **blog** written in Markdown and rendered at build time,
- an **"Up to Date" page** showing the latest announcement and collecting waitlist signups.

Signups and announcements live in **Cloudflare D1**. The app is built with **SvelteKit** and targets
**Cloudflare Workers**.

> This repository is also a **beginner tutorial**. Every feature in the site is built in a numbered
> chapter under [`docs/`](docs/README.md), one git commit per chapter.

## Status

| Chapter | Topic                                                             | State |
| ------- | ----------------------------------------------------------------- | ----- |
| 00      | [Tooling and project setup](docs/00-tooling-and-project-setup.md) | done  |
| 01      | [Project tour](docs/01-project-tour.md)                           | done  |
| 02      | [Design system](docs/02-design-system.md)                         | done  |
| 03      | [Homepage](docs/03-homepage.md)                                   | done  |
| 04      | [Blog](docs/04-blog.md)                                           | done  |
| 05      | [Blog polish](docs/05-blog-polish.md)                             | done  |
| 06      | [SEO and extras](docs/06-seo-and-extras.md)                       | done  |
| 07      | [Cloudflare and D1](docs/07-cloudflare-and-d1.md)                 | done  |
| 08      | [Database schema](docs/08-database-schema.md)                     | done  |
| 09      | [Waitlist form](docs/09-waitlist-form.md)                         | done  |
| 10      | [Double opt-in](docs/10-double-opt-in.md)                         | done  |
| 11      | [Up to Date page](docs/11-up-to-date-page.md)                     | done  |
| 12      | [Smaller downloads](docs/12-smaller-downloads.md)                 | done  |
| 13      | [Accessibility](docs/13-accessibility.md)                         | done  |
| 14      | [Testing](docs/14-testing.md)                                     | done  |
| 15      | [End-to-end tests](docs/15-end-to-end-tests.md)                   | done  |
| 16      | [CI and hooks](docs/16-ci-and-hooks.md)                           | done  |
| 17      | [Deploy](docs/17-deploy.md)                                       | done  |
| 18      | [Where to go next](docs/18-future-roadmap.md)                     | done  |

## Requirements

- Node.js 22 or newer (see `.nvmrc`)
- npm

## Getting started

```sh
npm install
npm run dev
```

Then open <http://localhost:5173>.

## Scripts

| Script                      | What it does                                                     |
| --------------------------- | ---------------------------------------------------------------- |
| `npm run dev`               | Start the dev server                                             |
| `npm run build`             | Regenerate Cloudflare types and build for production             |
| `npm run preview`           | Run the production build locally through `wrangler`              |
| `npm run check`             | Regenerate Cloudflare types and type-check Svelte and TypeScript |
| `npm run lint`              | Check formatting, lint rules and the Markdown                    |
| `npm run lint:md`           | Check the Markdown on its own with markdownlint                  |
| `npm run format`            | Format the codebase with Prettier                                |
| `npm test`                  | Run the test suites once                                         |
| `npm run test:e2e`          | Run the end-to-end tests once                                    |
| `npm run test:e2e:ui`       | Run the end-to-end tests in the Playwright UI                    |
| `npm run deploy`            | Build the site and ship it to Cloudflare Workers                 |
| `npm run db:migrate:remote` | Apply the migrations to the database in Cloudflare               |
| `npm run gen`               | Regenerate Cloudflare types from `wrangler.jsonc`                |

## Continuous integration

Every push and every pull request runs the same checks a developer runs by hand: type checking,
linting, the unit and component tests, a production build and the end-to-end tests. The
workflow is [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

Before a commit, a [husky](https://typicode.github.io/husky/) hook runs
[lint-staged](https://github.com/lint-staged/lint-staged) over the files you staged, so
formatting and linting are fixed before the commit is made.

## Layout

```text
src/
├─ routes/          file-based routing; +page.svelte = a page, +page.server.ts = server logic
├─ lib/             our code: components, utilities, server modules
└─ app.html         the HTML shell
static/             files served as-is
docs/               the tutorial
.github/workflows/  the CI workflow
.husky/             the git hooks that run before a commit
wrangler.jsonc      Cloudflare Workers configuration
```

`worker-configuration.d.ts` is generated by `npm run gen` and is git-ignored: it changes whenever the
project changes, so every clone regenerates it.

## Accessibility

The product is an accessibility tool, so the site has to practise what it preaches. We target
**WCAG 2.2 AA**, verify it with automated checks (`axe-core`) and document manual checks in
chapter 13.
