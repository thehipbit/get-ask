# Chapter 00 — Tooling and project setup

**What you will build:** an empty but fully equipped SvelteKit project: type checking, linting,
formatting, unit tests and the Cloudflare Workers toolchain. Nothing user-facing yet — the point of
this chapter is that everything after it is fast.

**Time:** about 15 minutes.

---

## 1. Prerequisites

You need four things on your machine:

| Tool            | Version             | How to check    |
| --------------- | ------------------- | --------------- |
| Node.js         | 22 LTS or newer     | `node -v`       |
| npm             | ships with Node     | `npm -v`        |
| Git             | any recent version  | `git --version` |
| A code editor   | VS Code recommended | —               |
| Internet access | required            | —               |

If you use [nvm](https://github.com/nvm-sh/nvm) or [fnm](https://github.com/Schniz/fnm), run
`nvm use 22` before starting.

> Git has to be installed _and_ this directory has to be a Git repository. `sv` does not create
> one — step 13 does that with `git init`.

## 2. Create the project

We scaffold with [`sv`](https://github.com/sveltejs/cli), the official Svelte CLI. Run this in an
**empty directory named `get-ask`**:

```sh
mkdir get-ask
cd get-ask
npx sv@1.4.0 create . \
  --template minimal \
  --types ts \
  --add prettier eslint 'vitest=usages:unit,component' 'tailwindcss=plugins:none' enhanced-img mdsvex 'sveltekit-adapter=adapter:cloudflare+cfTarget:workers' \
  --install npm
```

> The directory name is not cosmetic. `sv` copies it into `package.json` as `"name"` and into
> `wrangler.jsonc` as `"name"` — the second one is the name of your Worker in Cloudflare. Creating
> the project in a folder called `my-app` gives you a Worker called `my-app`.

### Reading the flags

- `--template minimal` — a bare app with a single page. We will not use the demo template.
- `--types ts` — TypeScript, with strict mode already on.
- `--add prettier eslint` — formatting and linting.
- `--add 'vitest=usages:unit,component'` — Vitest with both unit tests (fast, in Node) and component
  tests (real browser).
- `--add 'tailwindcss=plugins:none'` — Tailwind v4 with no extra plugins. We add what we need later.
- `--add enhanced-img` — image optimisation that works with the Cloudflare adapter.
- `--add mdsvex` — lets us write blog posts in Markdown with Svelte components inside them.
- `--add 'sveltekit-adapter=adapter:cloudflare+cfTarget:workers'` — build output for Cloudflare
  Workers.
- `--install npm` — install dependencies with npm.

> If the directory is not empty, `sv` asks whether to continue. We are creating into a fresh folder
> in this tutorial, so answer `y` if prompted.

## 3. What just happened

`sv` wrote a full project. The important parts:

```text
get-ask/
├─ src/
│  ├─ routes/             ← every URL lives here (file name = URL)
│  │  ├─ +layout.svelte      ← wraps every page
│  │  ├─ +page.svelte        ← the home page ("/")
│  │  └─ layout.css          ← Tailwind entry point
│  ├─ lib/                ← your own code
│  │  ├─ assets/              ← images imported by components
│  │  └─ index.ts             ← the "#lib" entry point
│  ├─ app.d.ts             ← app-wide TypeScript types
│  └─ app.html             ← the HTML shell
├─ static/                ← files served exactly as-is (favicon, robots.txt)
├─ docs/                  ← the tutorial (you are reading it from here; `sv` does not create it)
├─ .vscode/               ← editor recommendations
├─ .gitignore             ← files git must not track
├─ .npmrc                 ← npm settings (engine-strict=true)
├─ .nvmrc                 ← the Node version this project expects
├─ .prettierignore        ← files Prettier must not touch
├─ eslint.config.js       ← lint rules
├─ prettier.config.js     ← formatting rules
├─ tsconfig.json          ← TypeScript settings
├─ vite.config.ts         ← plugins: Tailwind, mdsvex, enhanced images, adapter
├─ wrangler.jsonc         ← Cloudflare config (name, compatibility date, bindings)
├─ package.json           ← scripts and dependencies
└─ README.md              ← the project README (step 8 replaces the scaffold one)
```

> `wrangler.jsonc` has a `compatibility_date` in it. The scaffold writes the day you ran it, so your
> file shows today's date instead of the one in this repository. It is a date, not a setting you
> have to match.

Two ideas worth internalising now:

1. **File-based routing.** `src/routes/blog/+page.svelte` is the `/blog` page.
   `src/routes/blog/[slug]/+page.svelte` is `/blog/anything`. You never write a router by hand.
2. **Server and client in one codebase.** A `+page.server.ts` file next to a `+page.svelte` file runs
   on the server; the `.svelte` file runs in the browser. SvelteKit splits them for you.

## 4. Pin the Node version

Different Node versions behave differently. Pin the version so the tutorial works on your machine
and on CI:

```sh
echo "22" > .nvmrc
```

And declare it in `package.json` so npm refuses to install on an unsupported version. Add the
`engines` block to the existing object, right after `"type": "module"`:

```json
{
	"name": "get-ask",
	"version": "0.0.1",
	"private": true,
	"type": "module",
	"engines": {
		"node": ">=22"
	}
}
```

> `.nvmrc` pins one exact version for version managers; `engines` states a range that npm enforces.
> Both together mean "Node 22 or newer, and please use 22".

One more version to fix: the scaffold writes `"@types/node"` to match the Node version it was run
with. If you ran `sv` under Node 24 or 26 it says `"^26"`, which does not match the Node version
this project targets. Set it to the version you pinned:

```json
"@types/node": "^22"
```

Then run `npm install` again so the lockfile picks up the change.

> The scaffold already set `engine-strict=true` in `.npmrc`, so this rule is enforced, not advisory.

## 5. Configure the linter and the formatter

The scaffold gives you a Prettier config and an ESLint config. Two adjustments make them work for
this project.

### ESLint: ignore generated files

Our app will run on Cloudflare Workers, where the runtime provides bindings (D1, KV, caches). The
`wrangler` CLI can generate a TypeScript file describing them:

```sh
npm run gen
```

This writes `worker-configuration.d.ts`. No Cloudflare account, login or API key is needed —
`wrangler types` only reads `wrangler.jsonc`.

It is generated code, so keep the linter away from it.
In `eslint.config.js`, add an ignore block:

<!-- prettier-ignore -->
```js
export default defineConfig(
	includeIgnoreFile(gitignorePath),
	{
		// Generated by `npm run gen` (wrangler types). Not our code, do not lint it.
		ignores: ['worker-configuration.d.ts']
	},
	// ...the rest of the config
);
```

> The block above is belt-and-braces. The config already calls `includeIgnoreFile(gitignorePath)`, so
> once the file is in `.gitignore` (next section) ESLint ignores it anyway. The explicit block keeps
> the rule visible next to the code that would otherwise complain.

### The generated types file is not committed

`worker-configuration.d.ts` changes every time the project changes — for example, building the app
adds a `GlobalProps` block to it. Committing it means a diff on every build and a stale file in
every clone. So we generate it on demand instead.

Add it to `.gitignore`:

```text
# Generated by `npm run gen` (wrangler types)
worker-configuration.d.ts
```

And make the scripts regenerate it, so the file is never stale. Edit these **three** entries inside
the existing `scripts` object — `gen` already reads `wrangler types`, so it stays as it is. Leave
the other scaffold scripts (`dev`, `preview`, `lint`, `format`, `test`, `test:unit`,
`check:watch`) exactly as they are:

```json
"prepare": "wrangler types && svelte-kit sync",
"check": "wrangler types && svelte-kit sync && svelte-check --tsconfig ./tsconfig.json",
"build": "wrangler types && vite build",
"gen": "wrangler types"
```

`prepare` is an npm lifecycle script: npm runs it automatically at the end of `npm install`. That is
why a fresh clone has the types file before you type a single command.

### Prettier: keep Markdown code samples verbatim

This tutorial lives in the same repository as the app, and `prettier --check .` also checks
`docs/*.md`. By default Prettier reformats the code samples inside Markdown, which would rewrite the
code you are supposed to copy — for example, it would strip a trailing comma and turn a valid snippet
into a broken one.

Turn that off for Markdown only:

```js
/** @type {import("prettier").Config} */
const config = {
	useTabs: true,
	singleQuote: true,
	trailingComma: 'none',
	printWidth: 100,
	plugins: ['prettier-plugin-svelte', 'prettier-plugin-tailwindcss'],
	overrides: [
		{ files: '*.svelte', options: { parser: 'svelte' } },
		// Leave code samples in Markdown exactly as written: they are teaching material,
		// and reformatting them would change the code a reader is supposed to type.
		{ files: '*.md', options: { embeddedLanguageFormatting: 'off' } }
	],
	tailwindStylesheet: './src/routes/layout.css'
};

export default config;
```

> Scope the option to `*.md` — do **not** set `embeddedLanguageFormatting: 'off'` globally. Globally,
> `prettier-plugin-svelte` fails with `Error: unknown node type: Script` and `npm run lint` breaks
> on every `.svelte` file in the project.

Add the generated types file to `.prettierignore` as well, so Prettier never rewrites it:

```text
# Generated by `npm run gen` (wrangler types)
worker-configuration.d.ts
```

> Both ignore files must end with a newline. Some editors strip it, and `git diff` then reports
> `\ No newline at end of file` — the only difference between your copy of this project and the
> repository.

## 6. Keep the build output out of type checking

After the first `npm run build`, the folder `.svelte-kit/output/` fills with generated JavaScript.
`svelte-check` walks the whole workspace, finds those files, and reports hundreds of errors that
have nothing to do with your code.

Two settings in `tsconfig.json` fix it:

```jsonc
{
	"extends": "$app/tsconfig",
	"compilerOptions": {
		"strict": true,
		"types": ["$app/types", "node", "./worker-configuration.d.ts"],
		// Build output lives in .svelte-kit/ and is generated code, not ours.
		// Checking it produces hundreds of bogus errors after every `npm run build`.
		"checkJs": false
	},
	"include": ["src", "vite.config.ts", "prettier.config.js", "eslint.config.js"],
	"exclude": ["node_modules", ".svelte-kit", "build"]
}
```

`checkJs: false` is the setting that actually fixes this: it stops the type checker from reporting
errors inside the plain JavaScript files that the build wrote into `.svelte-kit/output/`. The
`exclude` list is belt-and-braces — `svelte-check` walks the workspace directly, so `exclude`
alone does not stop it.

Run `npm run build` and then `npm run check` — both must pass.

## 7. Remove the scaffold examples

The template ships with demo files we do not need. Delete them:

```sh
rm -rf src/lib/vitest-examples
```

Replace the placeholder home page with a stub we will fill in properly in chapter 03:

```svelte
<!-- src/routes/+page.svelte -->
<h1>Get ASK</h1>
<p>The Accessible Survey Kit — landing page arrives in chapter 03.</p>
```

## 8. Replace the scaffold README

`sv` writes a README describing the Svelte CLI. This project needs its own: what the site is, the
stack, the scripts, and a link to this tutorial.

Paste this exact content into `README.md`:

````markdown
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

| Chapter | Topic                                                             | State   |
| ------- | ----------------------------------------------------------------- | ------- |
| 00      | [Tooling and project setup](docs/00-tooling-and-project-setup.md) | done    |
| 01      | Project tour                                                      | planned |
| 02      | Design system                                                     | planned |
| 03      | Homepage                                                          | planned |
| 04      | Blog                                                              | planned |
| 05      | Blog polish                                                       | planned |
| 06      | SEO and extras                                                    | planned |
| 07      | Cloudflare and D1                                                 | planned |
| 08      | Database schema                                                   | planned |
| 09      | Waitlist form                                                     | planned |
| 10      | Double opt-in                                                     | planned |
| 11      | Up to Date page                                                   | planned |
| 12      | Smaller downloads                                                 | planned |
| 13      | Accessibility                                                     | planned |
| 14      | Testing                                                           | planned |
| 15      | CI and hooks                                                      | planned |
| 16      | Deploy                                                            | planned |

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

| Script            | What it does                                                     |
| ----------------- | ---------------------------------------------------------------- |
| `npm run dev`     | Start the dev server                                             |
| `npm run build`   | Regenerate Cloudflare types and build for production             |
| `npm run preview` | Run the production build locally through `wrangler`              |
| `npm run check`   | Regenerate Cloudflare types and type-check Svelte and TypeScript |
| `npm run lint`    | Check formatting and lint rules                                  |
| `npm run format`  | Format the codebase with Prettier                                |
| `npm test`        | Run the test suites once                                         |
| `npm run gen`     | Regenerate Cloudflare types from `wrangler.jsonc`                |

## Layout

```
src/
├─ routes/          file-based routing; +page.svelte = a page, +page.server.ts = server logic
├─ lib/             our code: components, utilities, server modules
└─ app.html         the HTML shell
static/             files served as-is
docs/               the tutorial
wrangler.jsonc      Cloudflare Workers configuration
```

`worker-configuration.d.ts` is generated by `npm run gen` and is git-ignored: it changes whenever the
project changes, so every clone regenerates it.

## Accessibility

The product is an accessibility tool, so the site has to practise what it preaches. We target
**WCAG 2.2 AA**, verify it with automated checks (`axe-core`) and document manual checks in
chapter 13.
````

The README links into `docs/`. That folder is the tutorial itself: step 12 copies it into the app
so the links resolve.

## 9. Write your first test

Testing setup is only useful once you have seen it work. Create a tiny utility and a test for it:

```ts
// src/lib/utils/slug.ts
/**
 * Turn a human title into a URL-safe slug.
 *
 * Used for blog post URLs, so the rules are deliberately boring:
 * lowercase, ASCII letters and digits only, single dashes between words.
 */
export function slugify(input: string): string {
	return input
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}
```

```ts
// src/lib/utils/slug.spec.ts
import { describe, expect, it } from 'vitest';
import { slugify } from './slug';

describe('slugify', () => {
	it('lowercases and dashes words', () => {
		expect(slugify('Accessible Survey Kit')).toBe('accessible-survey-kit');
	});

	it('collapses punctuation and separators into single dashes', () => {
		expect(slugify('Hello,  World! -- again')).toBe('hello-world-again');
	});

	it('strips leading and trailing dashes', () => {
		expect(slugify('  Spaced Out  ')).toBe('spaced-out');
	});

	it('keeps digits', () => {
		expect(slugify('Ask 2.0 release notes')).toBe('ask-2-0-release-notes');
	});
});
```

Run them:

```sh
npm test
```

Expected output:

```text
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

### About component tests

The scaffold also configures a browser-based test project. It has no test files yet, so `npm test`
above only runs the Node project — that is expected, and no browser is needed yet. From chapter 14
onwards we write component tests, and then you need a Playwright browser:

```sh
npx playwright install chromium
```

## 10. The scripts you will use every day

From `package.json`:

| Script              | What it does                                                        |
| ------------------- | ------------------------------------------------------------------- |
| `npm run dev`       | Start the dev server at `http://localhost:5173`                     |
| `npm run build`     | Regenerate Cloudflare types, then build for production              |
| `npm run preview`   | Run the production build locally through `wrangler`                 |
| `npm run check`     | Regenerate types, then type-check the project (Svelte + TypeScript) |
| `npm run lint`      | Check formatting (Prettier) and lint rules (ESLint)                 |
| `npm run format`    | Rewrite the codebase with Prettier                                  |
| `npm test`          | Run all tests once                                                  |
| `npm run test:unit` | Run tests in watch mode                                             |
| `npm run gen`       | Regenerate Cloudflare types                                         |

`npm run check` is the one that saves you the most pain: it catches type errors in `.svelte` files
before you ever open the browser.

## 11. Checkpoint

Run all four gates:

```sh
npm run check
npm run lint
npm test
npm run build
```

All four must pass before you continue. If they do not:

- `npm run lint` reports `Error: unknown node type: Script` → `embeddedLanguageFormatting: 'off'` is
  set globally in `prettier.config.js` instead of only for `*.md` (step 5).
- `npm run lint` complains about a `docs/*.md` file → the Markdown override is missing, so Prettier
  wants to reformat the tutorial's code samples.
- `npm run check` cannot find `worker-configuration.d.ts` → run `npm run gen` once.

Then start the dev server and open <http://localhost:5173>:

```sh
npm run dev
```

You should see the "Get ASK" stub page.

## 12. Copy the tutorial folder into the project

The project README links into `docs/`, and this tutorial lives in that folder. Copy the tutorial
(and the project brief) into the project, so the links resolve and so the chapter you are reading
is part of the repository:

```sh
mkdir -p docs _goal
cp -R /path/to/get-ask-tutorial/docs/. ./docs
cp -R /path/to/get-ask-tutorial/_goal/. ./_goal
```

Replace `/path/to/get-ask-tutorial` with the folder where your tutorial files actually are. That
folder holds the chapter files you are reading (`docs/00-…` and `docs/01-…`), so copy it _before_
you start this chapter — chapter 01 refers to them.

The `docs/.` form copies the _contents_ of the folder, so it merges into an existing `docs/`
instead of nesting a second one inside it.

If you cloned this repository, both folders are already there — nothing to do.

## 13. Commit

```sh
# Only if this folder is not already a Git repository — running `git init` inside an
# existing repository creates a nested one.
git init
git add -A
git commit -m "chore: scaffold SvelteKit project with linting, tests and Cloudflare tooling"
```

`worker-configuration.d.ts` is git-ignored, so it is not part of this commit — every clone
regenerates it.

That is the end of chapter 00. Next: [Chapter 01 — Project tour](01-project-tour.md).
