# Chapter 01 — Project tour

**What you will build:** nothing new that ships to users. This chapter is about understanding the
machine you just installed — how a URL becomes a page, where server code runs, and how the pieces
fit together for the chapters ahead.

You will also build one throwaway route to watch data travel from the server to the screen, and copy
the tutorial folder next to the app so the README links resolve.

**Time:** about 20 minutes.

> This chapter assumes chapter 00 is done, including its `npm install` — you need `node_modules`
> for the type checker and the dev server.

---

## 1. The map of the project

Open the project in your editor. This is everything that is in it right now:

```text
get-ask/
├─ src/
│  ├─ routes/                    ← one folder per URL
│  │  ├─ +layout.svelte          ← the shell around every page
│  │  ├─ +page.svelte            ← the home page, i.e. "/"
│  │  └─ layout.css              ← Tailwind's entry point
│  ├─ lib/                       ← your code: components, utilities, server modules
│  │  ├─ assets/                 ← images imported by components
│  │  ├─ utils/                  ← plain TypeScript helpers (slug.ts and its test)
│  │  └─ index.ts                ← the "#lib" entry point
│  ├─ app.d.ts                   ← app-wide TypeScript types
│  └─ app.html                   ← the HTML shell: <head>, <body>, %sveltekit.body%
├─ static/                       ← served byte for byte: robots.txt (the favicon lives in
│                                  src/lib/assets and is imported by the layout)
├─ docs/                         ← this tutorial
├─ _goal/                        ← the project brief this site is built from
├─ .vscode/                      ← editor recommendations from the scaffold
├─ .nvmrc  .npmrc                ← Node version, npm settings
├─ .gitignore  .prettierignore   ← what git and Prettier must not touch
├─ eslint.config.js              ← lint rules
├─ prettier.config.js            ← formatting rules
├─ tsconfig.json                 ← TypeScript settings
├─ vite.config.ts                ← plugins: Tailwind, mdsvex, enhanced images, adapter
├─ wrangler.jsonc                ← Cloudflare Workers configuration
└─ package.json                  ← scripts and dependencies
```

Three folders matter:

- **`src/routes`** — everything a visitor can reach. The folder structure _is_ the website's
  structure.
- **`src/lib`** — everything a visitor cannot reach directly: components, helpers, server modules.
- **`static`** — files served exactly as they are, with no processing.

Everything else configures the toolchain.

## 2. Files are URLs

SvelteKit uses a filesystem router. The rule is short: **the path of the file is the path of the
page.**

| File                                     | URL                                                 |
| ---------------------------------------- | --------------------------------------------------- |
| `src/routes/+page.svelte`                | `/`                                                 |
| `src/routes/blog/+page.svelte`           | `/blog`                                             |
| `src/routes/blog/[slug]/+page.svelte`    | `/blog/anything` (the `[slug]` part is a parameter) |
| `src/routes/blog/[slug]/+page.server.ts` | not a URL — the server half of the same page        |
| `src/routes/+error.svelte`               | the error page for the whole app                    |
| `src/routes/api/+server.ts`              | `/api`, an API endpoint rather than a page          |

The leading `+` means "this file is special to the router". `+page.svelte` is a page,
`+layout.svelte` is a wrapper, `+server.ts` is an endpoint. Everything else in `src/routes` that
does _not_ start with `+` is ignored by the router — handy for colocating helpers next to the page
that uses them.

Two more files can sit next to any route:

- `+page.server.ts` — code that runs **only on the server**.
- `+page.ts` — code that runs **in the browser and on the server** (useful for universal load
  functions).

## 3. What happens when a visitor clicks a link

```text
 browser                    Cloudflare Worker (or the dev server)
    |                                    |
    |  GET /blog                         |
    | ---------------------------------> |
    |                                    |  1. match the URL to a route
    |                                    |  2. run the server load function
    |                                    |     (+page.server.ts)
    |                                    |  3. run layout loads, outermost first
    |                                    |  4. render the HTML
    | <--------------------------------- |
    |  HTML + the data the page needs    |
    |                                    |
    |  5. the browser hydrates:          |
    |     - the component becomes        |
    |       interactive                  |
    |     - the data is already there,   |
    |       so no second request        |
```

The important consequence: **the server sends the data it already has.** A page that renders a
list of posts does not fetch that list in the browser — the server loaded it and embedded it. The
browser only asks for data later if your code explicitly does so (for example, after a form
submission).

## 4. Layouts: the shell around every page

Open `src/routes/+layout.svelte`:

```svelte
<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
```

Three things to notice:

- `import './layout.css'` pulls Tailwind into the build. Tailwind v4 works from a single CSS file
  that starts with `@import 'tailwindcss';` — there is no `tailwind.config.js` in this project.
- `import favicon from '#lib/assets/favicon.svg'` imports an image _as a URL_, with its hash in the
  name so the browser can cache it forever. The `#lib` alias is defined in `package.json`; the
  built-in `$lib` alias points at `src/lib` too. Use whichever you prefer, but pick one.
- `{@render children()}` is where the page goes. The layout receives the page as a snippet and
  renders it.

A layout applies to everything below it. `src/routes/+layout.svelte` wraps the whole site;
`src/routes/blog/+layout.svelte` would wrap only the blog section. We add the real navigation shell
in chapter 02.

## 5. Server files, component files, and endpoints

| File              | Runs on              | Use it for                                   |
| ----------------- | -------------------- | -------------------------------------------- |
| `+page.svelte`    | browser and server   | markup and interactivity                     |
| `+page.server.ts` | server only          | reading the database, secrets, sending email |
| `+page.ts`        | server, then browser | data that is safe to send to anyone          |
| `+server.ts`      | server only          | API endpoints: `GET`, `POST`, …              |
| `+error.svelte`   | browser and server   | the error page for a section                 |

The rule of thumb: **if it touches a secret or a database, it goes in a `+*.server.ts` file.** Those
files are stripped from the browser bundle, so their contents never reach a visitor.

Inside `+page.server.ts` you get two hooks:

- `load` — runs before the page renders, on the server. It can read the database.
- `actions` — the handlers for form submissions (`POST`). We use these for the waitlist form in
  chapter 09.

## 6. Where your code runs

| Situation         | What happens                                                   |
| ----------------- | -------------------------------------------------------------- |
| `npm run dev`     | Vite serves the app from your machine, with hot reload         |
| `npm run build`   | The app is bundled for a Cloudflare Worker, plus static assets |
| `npm run preview` | The production build runs locally through `wrangler`           |

One more word you will meet later: **prerendering**. A route can be rendered to plain HTML at build
time and served as a static file. That is what we want for the homepage and the blog. A route that
needs a database (the waitlist) stays dynamic. You will set that up in chapter 07.

## 7. Exercise: watch data travel

Let us prove the machine works. We create a temporary route, look at it, and then delete it — the
real pages arrive in chapters 02 to 06.

Create the server half:

```ts
// src/routes/hello/+page.server.ts
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	return {
		name: 'ASK',
		message: 'This sentence was assembled on the server.'
	};
};
```

And the page half:

<!-- prettier-ignore -->
```svelte
<!-- src/routes/hello/+page.svelte -->
<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<h1>Hello {data.name}</h1>
<p>{data.message}</p>
<p><a href="/">Back home</a></p>
```

`PageServerLoad` and `PageProps` are generated types: `svelte-kit sync` writes them into
`.svelte-kit/types/` from the shape of your route, so TypeScript knows exactly what `data` contains.
Run `npm run check` and it will tell you if you mistype a field name.

The types only exist after `npm install` has run — the `prepare` script generates them. If TypeScript
says it cannot find `./$types`, run `npm install` and try again.

Start the dev server and open <http://localhost:5173/hello>:

```sh
npm run dev
```

You should see "Hello ASK" and the message. Now look at the page source (right click → View page
source): the message is **in the HTML**, not fetched by JavaScript. That is the server load
function at work.

Type-check and format your new files:

```sh
npm run check
npm run format
```

Both must pass.

Now clean up — the site gets its real pages in the next chapters:

```sh
rm -rf src/routes/hello
```

Confirm the folder is gone:

```sh
ls src/routes
```

You should see `+layout.svelte`, `+page.svelte` and `layout.css` again.

## 8. The tutorial folder

The project README links into `docs/`, and chapter 00 step 12 copied the tutorial folder into the
project — so `docs/` and `_goal/` are already there, next to the app.

If you skipped that step, copy them now:

```sh
mkdir -p docs _goal
cp -R /path/to/get-ask-tutorial/docs/. ./docs
cp -R /path/to/get-ask-tutorial/_goal/. ./_goal
```

Replace `/path/to/get-ask-tutorial` with the folder where your tutorial files actually are. That
folder holds the chapter files you are reading (`docs/00-…` and `docs/01-…`).

The `docs/.` form copies the _contents_ of the folder, so it merges into an existing `docs/` instead
of nesting a second one inside it.

The copy brings the tutorial's own `docs/README.md` with it. That is the same file the app tracks,
so overwriting it is fine — but if your copy of the tutorial is newer than the app, the sentence in
step 9 may already read `Chapters 02–15`. In that case there is nothing to replace.

## 9. Update the status tables

Two tables track our progress, plus one sentence in the tutorial index. Mark chapter 01 as done in
all three.

In `README.md`, in the **Status** table, replace the row for chapter 01:

```text
| 01      | Project tour                                                      | planned |
```

with:

```text
| 01      | [Project tour](docs/01-project-tour.md)                           | done    |
```

In `docs/README.md`, in the chapter table, replace the row for chapter 01:

```text
| 01  | Project tour                                                 | How the pieces fit together                                                        |
```

with:

```text
| 01  | [Project tour](01-project-tour.md)                           | How the pieces fit together                                                        |
```

Third, the tutorial index says which chapters exist. In `docs/README.md`, replace this sentence — if
it is still there (see step 8, the copy may already have done it):

```text
Chapters 01–15 are not written yet. Each one will land here as a commit.
```

with:

```text
Chapters 02–15 are not written yet. Each one will land here as a commit.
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

All four must pass. Then confirm the project is still clean:

```sh
git status --porcelain
```

Expected: only the files you changed in step 9 (and `docs/01-project-tour.md`) are listed — plus
the tutorial files you copied in step 8, if you copied them. If `src/routes/hello` is listed, you
forgot to delete the throwaway route.

## 11. Commit

```sh
git add -A
git commit -m "docs: add project tour chapter and mark it done"
```

(`docs/01-project-tour.md` — the chapter you are reading — has to be in the repository before you
commit. Step 8 puts it there, or it is already there if you cloned the repository.)

That is the end of chapter 01. Next: [Chapter 02 — Design system](02-design-system.md).
