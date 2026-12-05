# Chapter 16 — CI and hooks

**What you will build:** two gates that run your checks for you — a git hook that checks the
files you are about to commit, and a GitHub Actions workflow that checks the whole project on
every push and every pull request.

**Time:** about 45 minutes.

> This chapter assumes chapter 15 is done.

---

## 1. The brief

Every chapter so far has ended with the same checkpoint. Chapter 15's was:

```sh
npm run check
npm run lint
npm test
npm run build
npm run test:e2e
```

Five commands, in that order, every time. That is the gate you will eventually forget — not
because you are careless, but because the gap between "I have written a feature" and "I have
remembered to run five commands" is where good intentions go to die.

There are two answers to that, and this chapter builds both of them.

**Before the commit.** A git hook runs when you commit. It looks at the files you staged — the
ones you changed — and checks those. It takes a second or two.

**After the commit.** A CI pipeline runs when you push. It looks at the whole project, on a
clean machine that has none of your settings, your shortcuts or your history. It takes a few
minutes.

| Where               | What it runs                                       | When                                     | Can it be skipped? |
| ------------------- | -------------------------------------------------- | ---------------------------------------- | ------------------ |
| The pre-commit hook | prettier, eslint, markdownlint — staged files only | Every commit                             | Yes: `--no-verify` |
| GitHub Actions      | check, lint, test, build, e2e                      | Every push to `main`, every pull request | No                 |

The last column is the whole point of the chapter.

A git hook lives in your working copy. It can be switched off — `git commit --no-verify` skips
it, and `HUSKY=0 git commit …` switches off every hook you have — and it only ever sees what
you remembered to stage. It is a convenience.

A CI run lives on GitHub's servers. It cannot be skipped by a tired developer, it sees the
repository the way everybody else sees it, and it is the same for every contributor.

So: **the hook is a convenience, CI is the gate.** You want both. If you can only keep one,
keep the one that cannot be bypassed.

There is a second reason to want the hook. CI tells you a commit is broken _after_ you have
pushed it. The hook tells you _before_ you commit it — while the change is still one thought in
your head and nobody has seen it. A broken commit that never leaves your machine is a much
cheaper thing than a broken commit on a pull request.

## 2. Husky

Git has had hooks for nearly twenty years. You can put a script in `.git/hooks/pre-commit`, and
Git runs it before every commit. It works, and almost nobody uses it, because `.git/` is not in
the repository: the next person to clone the project has no hooks at all.

**Husky** makes the hooks part of the project. It keeps the hook scripts in a folder that _is_
in the repository, and points Git at that folder.

Install it:

```sh
npm install --save-dev husky
```

> This project wants Node 22.22.2 exactly — `.nvmrc` pins it and `.npmrc` sets
> `engine-strict=true`, so npm refuses to install on anything else. If the command above fails
> with `EBADENGINE`, run `nvm use` first.

Then let it set itself up:

```sh
npx husky init
```

Two things happen. The first one is expected. The second one is a problem.

**`.husky/pre-commit` appears**, with one line in it:

```sh
npm test
```

**The `prepare` script in `package.json` changes.** `husky init` does not merge its own way
into it; it replaces it:

```diff
- "prepare": "wrangler types && svelte-kit sync",
+ "prepare": "husky",
```

That matters here, because our `prepare` script was doing real work. `npm install` runs
`prepare`, and ours regenerated the Cloudflare types and synced SvelteKit — which is why a fresh
clone works straight away, without anybody typing `npm run gen` first.

So put it back, with husky at the end:

```json
"prepare": "wrangler types && svelte-kit sync && husky"
```

The order is the order of the work. The types and the sync come first, because husky does not
need either of them, and a failure in the first two should stop the third from running.

### How husky works

Two details are worth knowing, because they explain what you will and will not see in the
repository.

Husky does not put a script in `.git/hooks/`. It points Git at a different folder:

```sh
git config core.hooksPath .husky/_
```

The `.husky/_` folder is generated — a small shim per hook, and the wrapper that runs them. It
is not yours to edit, and it is not yours to commit: husky writes a `.gitignore` inside it
containing `*`, so the folder ignores itself. You will never see it in `git status`.

And husky gives up quietly when it should. `HUSKY=0` in the environment stops it installing
anything, and stops every hook from running. Section 5 needs that.

## 3. lint-staged

A hook that runs `npm test` is a hook nobody keeps. The test suite runs a real browser, and it
takes tens of seconds; a hook that slow gets skipped, and a skipped hook is no hook at all.

**lint-staged** is the other half. It runs tasks against the files you have staged, and against
nothing else. Prettier formats them, ESLint fixes them, markdownlint checks them — a second or
two, and only for the files you actually touched.

Install it:

```sh
npm install --save-dev lint-staged
```

### The tasks

The configuration is a list of glob patterns, and the command to run on the files that match.
Create `lint-staged.config.js`:

```js
/**
 * What runs on the files you are about to commit.
 *
 * The keys are glob patterns and the values are the commands to run. Every
 * command gets the list of matching staged files as its arguments.
 *
 * The order matters. Prettier and ESLint both edit the same files, and
 * lint-staged runs the patterns below at the same time — two tools writing one
 * file is a race. An array runs its commands one after another, so ESLint sees
 * the code Prettier has just formatted, in the same order `npm run lint` uses.
 *
 * `package-lock.json` is not a problem: Prettier honours `.prettierignore`,
 * even for a file it is handed by name.
 */
export default {
	'*.{js,mjs,ts,svelte}': ['prettier --write', 'eslint --fix'],
	'*.{css,json,yml,yaml}': 'prettier --write',
	'*.md': ['prettier --write', 'markdownlint']
};
```

Three things in there are worth reading twice.

**The array runs its commands in order.** Prettier and ESLint both _edit_ the files they are
given, and lint-staged runs the patterns below at the same time. Two tools writing the same file
at the same moment is a race, and the winner is whichever one finished last. An array —
`['prettier --write', 'eslint --fix']` — runs one after the other, so ESLint sees the code
Prettier has just formatted. That is the order `npm run lint` uses as well: `prettier --check .`
first, then `eslint .`, then `markdownlint`.

**The globs have no directory in them.** `*.ts` matches `src/lib/thing.ts` and
`src/routes/+page.ts` alike, because a pattern without a slash matches the file name anywhere in
the project.

**The Markdown gets both tools.** Prettier formats the code samples inside the Markdown — this
project's Prettier config does that on purpose, so that a sample in the tutorial cannot drift
from the file it teaches — and then markdownlint checks the result. The order settles any
disagreement between them: format first, then lint what was formatted.

### The lockfile

The `*.json` pattern matches `package-lock.json`, and Prettier would happily reformat it — and a
lockfile that changes shape on every commit is a lockfile nobody can read a diff of. That is why
`.prettierignore` lists it, and why Prettier honours that file even for a file it is handed by
name: the lockfile is left alone.

### The config file in the project

`tsconfig.json` has an `include` list: the files that belong to the project. The other two
config files are on it — `eslint.config.js` and `prettier.config.js` — so add this one too:

```jsonc
"include": [
	"src",
	"e2e",
	"vite.config.ts",
	"playwright.config.ts",
	"prettier.config.js",
	"eslint.config.js",
	"lint-staged.config.js"
],
```

### What it does to your working copy

lint-staged takes a backup of your unstaged changes before it starts, and puts them back
afterwards. That is what makes it safe to run a formatter on a file you have half-changed: if
the task fails, your half-finished version is still there.

If a task _succeeds_ and changed the file, the new version is put back into the staging area.
The commit therefore contains the fixed file, not the broken one.

## 4. The hook in practice

Replace the contents of `.husky/pre-commit`:

```sh
# The files you are about to commit, and only those.
#
# lint-staged runs the tasks in `lint-staged.config.js` against the staged
# files: Prettier formats them, ESLint fixes them, markdownlint checks them.
#
# It is fast because it only looks at what changed. The full test suite runs in
# CI, where nobody has to wait for it.
npx lint-staged
```

Now test it. Make a mess, stage it, and commit:

```sh
printf 'export const answer   =   42;\n' > src/lib/probe.ts
git add src/lib/probe.ts
git commit -m "feat: add a probe"
```

The commit does not fail. The hook rewrites the file, puts the rewritten version back into the
staging area, and the commit goes through — with the fix in it:

```text
export const answer = 42;
```

That is the useful part. The hook is not a gate that says no. It is a formatter that says "here,
let me fix that", and fixes it for you. The commit that lands is already formatted, and you
never saw a diff of it.

Take the probe back, so that this chapter is still one commit at the end:

```sh
git reset --soft HEAD~1
git rm --cached src/lib/probe.ts
rm src/lib/probe.ts
```

`git reset --soft` moves the branch back one commit and leaves the index alone, so the probe is
still staged — as a new file, because the commit it was in no longer exists. `git rm --cached`
takes it out of the index again, and `rm` deletes it from disk. Nothing is left over.

Now the other way round, with something ESLint cannot fix:

```sh
printf 'export function probe() {\n\tif (true) {\n\t\treturn 1;\n\t}\n}\n' > src/lib/probe.ts
git add src/lib/probe.ts
git commit -m "feat: add a probe"
```

This time the commit is refused, and the reason is printed:

```text
  2:6  error  Unexpected constant condition  no-constant-condition

✖ 1 problem (1 error, 0 warnings)
```

The file is not committed. Nothing is lost — the change is still in your working copy, and the
commit can be retried once the error is gone.

Take the probe out of the way before you go on:

```sh
git rm --cached src/lib/probe.ts && rm src/lib/probe.ts
```

`git rm --cached` takes the file out of the staging area and leaves it on disk; `rm` deletes it.
Both are needed — the first one alone would leave a file behind that nothing is going to use.

### Getting out of the way

Two escape hatches, and both of them are worth knowing.

`git commit --no-verify` skips the hooks for one commit. It is the right answer for the commit
that has to go in now, whatever it contains.

`HUSKY=0 git commit …` switches every husky hook off for one command. It is the right answer
when the hooks themselves are broken — which happens, and which is why the escape hatch exists.

Neither of them is a good habit. The whole point of the chapter is the difference between a
check you can skip and a check you cannot.

## 5. GitHub Actions

A git hook only ever runs on the machine that has it. GitHub Actions runs on GitHub's servers:
every push and every pull request starts a job on a fresh Linux machine, installs the
dependencies, and runs what you tell it to.

### The project has to be on GitHub

Everything up to now has been local. Chapter 00 ran `git init`, which made a repository with
history and no remote — nothing has ever left this machine. A workflow only runs on a project
that is on GitHub, so the project has to go there.

> If your project already has a remote — because you cloned it, or because you added one
> earlier — skip this section. Everything below it still works.

Create an empty repository on GitHub: a repository with no README, no `.gitignore` and no
licence, so that the first push has nothing to reconcile. Then point the local project at it:

```sh
git remote add origin https://github.com/<your-name>/get-ask.git
```

`git remote add` writes the address into `.git/config` — the local half of the project, and the
half that is not in the repository. Nothing is pushed yet: the push comes at the end of the
chapter, with the chapter's own commit on it.

> The URL is yours to fill in. GitHub shows it on the new repository's page, and the push
> command is on the same page under **Push an existing repository**.
>
> A reader with no GitHub account can still do everything else in this chapter: the hook is
> local, and the workflow file is in the repository either way. It is the last section that
> needs the account.

### The workflow

The configuration is a YAML file in `.github/workflows/`. Create `.github/workflows/ci.yml`:

```yaml
# The checks every chapter ends with, run by somebody else.
#
# The workflow answers one question: would this commit have passed the
# checkpoint in the chapter it belongs to? Check, lint, test, build, e2e.
#
# It is deliberately the same five commands a reader runs by hand. A check that
# is not the one you run locally is a check you cannot reproduce.

name: CI

on:
  push:
    branches: [main]
  pull_request:

# Least privilege: this workflow reads the repository and nothing else.
permissions:
  contents: read

# One run per branch or pull request. A new push makes the run before it
# pointless, so it is cancelled.
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    name: Check, lint and test
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      # Husky installs git hooks. A CI machine has no use for them, and
      # `npm ci` runs the `prepare` script that does it.
      HUSKY: 0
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

      - name: Type-check
        run: npm run check

      - name: Lint
        run: npm run lint

      # The component tests run in a real browser, through Vitest's browser
      # mode. `--with-deps` installs the system libraries a headless browser
      # needs on a bare Linux image.
      - name: Install the browser
        run: npx playwright install --with-deps chromium

      - name: Test
        run: npm test

      - name: Build
        run: npm run build

      # The sizes chapter 12 measured by hand, measured on every push. It
      # reports; it does not fail.
      - name: Measure the routes
        run: node scripts/bundle-size.mjs

  e2e:
    name: End-to-end tests
    runs-on: ubuntu-latest
    timeout-minutes: 15
    # The end-to-end tests need a browser, a database and a build. They are
    # worth their minutes only if the cheap checks passed first.
    needs: verify
    env:
      HUSKY: 0
    steps:
      - name: Check out the repository
        uses: actions/checkout@v7

      - name: Set up Node
        uses: actions/setup-node@v7
        with:
          node-version-file: '.nvmrc'
          cache: 'npm'

      - name: Install the dependencies
        run: npm ci

      - name: Install the browser
        run: npx playwright install --with-deps chromium

      - name: Run the end-to-end tests
        run: npm run test:e2e

      # The report of a failed run: what the browser did, step by step.
      - name: Upload the report
        if: failure()
        uses: actions/upload-artifact@v7
        with:
          name: playwright-report
          path: playwright-report/
```

Reading it from the top.

**The triggers.** The workflow runs on a push to `main`, and on every pull request — whether
that pull request comes from a branch in this repository or from a fork. A push to a branch
that is not `main` does not start a run of its own; the pull request does that job.

**The permissions.** `contents: read` and nothing else. A workflow that only reads the
repository does not need to write to it, and saying so is the difference between a job that can
push to your branch and one that cannot.

**The concurrency.** One run per branch or pull request. A new push makes the run before it
pointless, so it is cancelled rather than left to finish for nobody.

**`HUSKY: 0`.** `npm ci` runs the `prepare` script, and our `prepare` script ends with husky.
Without this, every CI run would install git hooks into a machine that has no use for them, and
would print a line about it. With it, husky prints one line and moves on.

### The first job

`verify` runs the cheap checks, in the order a chapter's checkpoint runs them.

`node-version-file: '.nvmrc'` is worth a second look. The project pins its Node version in
`.nvmrc` and declares it in `package.json`; the workflow reads the same file, so there is one
place to change and not two. `cache: 'npm'` keeps the npm cache between runs, keyed on the
lockfile — the download of the packages is the slowest part of `npm ci`, and it is the same
download every time.

`npm ci` rather than `npm install`, and the difference is the point. `npm ci` installs exactly
what the lockfile says, and it _fails_ if `package.json` and the lockfile disagree. A
dependency that was added to `package.json` but never installed is a broken build; `npm ci` says
so before the build starts.

Then the browser. `npm test` needs it, and this is not obvious from the script name: the
component tests from chapter 14 run in Chromium, through Vitest's browser mode. On your machine
the browser is already downloaded, because `npm run test:e2e:install` put it there. On a fresh
Linux image there is nothing, and the tests fail with a message about a missing browser.
`--with-deps` installs the system libraries a headless browser needs as well.

### The second job

The end-to-end tests get their own job, because they need a browser, a database and a build,
and because they take minutes. `needs: verify` means they only run when the cheap checks
passed — a lint error does not need an end-to-end suite behind it, and the minutes are worth
saving.

The database is a local one. The tests use `--local --persist-to .wrangler/e2e`, so the suite
writes to its own directory and never to yours — which means **the CI needs no Cloudflare
credentials**. There is nothing to put in the repository settings, and nothing to leak.

`npm run test:e2e` builds the app again, because chapter 15's Playwright configuration builds
the artifact it tests. That build is the minutes this job spends, and it is deliberate: the
tests run the same code that goes to Cloudflare, not the dev server.

The last step uploads the report of a failed run, so that a red pull request comes with the
trace of what the browser did.

### The environment GitHub sets

GitHub Actions sets `CI=true` for every job, and the project already reads it.

Chapter 15's `playwright.config.ts` has two lines that turn on when `CI` is set:

```ts
forbidOnly: !!process.env.CI,
retries: process.env.CI ? 1 : 0,
```

and a reporter that changes with it:

```ts
reporter: process.env.CI
	? [['github'], ['list'], ['html', { open: 'never' }]]
	: [['list'], ['html', { open: 'never' }]],
```

So on CI the end-to-end suite refuses to run a test marked `.only`, it retries a flaky test
once, and it writes its annotations onto the pull request — the `github` reporter, which puts a
failure next to the line that caused it instead of at the bottom of the log.

None of that needed changing in this chapter. It needed a CI to happen on.

## 6. The size table on every pull request

Chapter 12 measured how much JavaScript each route costs, with `scripts/bundle-size.mjs`. It
was a command you typed.

The workflow runs it too, after the build:

```yaml
- name: Measure the routes
  run: node scripts/bundle-size.mjs
```

It works because the build has already run: the script reads the chunk graph the build wrote
into `.svelte-kit/output/client/_app/immutable` and adds the sizes up.

It **reports; it does not fail**. The script has no threshold, so a route that grew by ten
kilobytes is a line in the log, not a red cross on the pull request. Making it fail would mean
giving the script a budget, which is a change to the script rather than to the pipeline — a
chapter of its own, on a day when the sizes are worth arguing about.

What it buys is attention. The sizes that chapter 12 measured by hand are now measured on every
push, so a change that quietly doubles a route shows up in the log of the pull request that
caused it.

## 7. Optional: the commit message hook

This section is optional. Skip it and nothing else in the chapter changes.

The git history in this repository is already conventional commits — `feat:`, `docs:`, `fix:`,
`chore:`, `refactor:` — because that is what the chapters in `docs/` have been using. A hook
that refuses a message like `fixed stuff` keeps that from quietly becoming the habit.

Install commitlint:

```sh
npm install --save-dev @commitlint/cli @commitlint/config-conventional
```

Configure it, in `commitlint.config.js`:

```js
/**
 * The rules a commit message has to follow.
 *
 * The conventional commit rules are the ones this repository's history already
 * follows: a type, a colon, a subject. `feat:`, `docs:`, `fix:` and the rest.
 */
export default { extends: ['@commitlint/config-conventional'] };
```

And add it to the `include` list in `tsconfig.json`, next to the other config files:

```jsonc
"eslint.config.js",
"lint-staged.config.js",
"commitlint.config.js"
```

And add the hook, in `.husky/commit-msg`:

```sh
# The message you are about to write, checked against the conventional
# commit rules in `commitlint.config.js`.
#
# `$1` is the file git wrote the message into, and `--edit` tells commitlint to
# read that file. `--no` stops npx from installing anything: if commitlint is
# missing, the commit should fail loudly rather than quietly download a
# different version of it.
npx --no -- commitlint --edit "$1"
```

A message that does not follow the rules is refused:

```text
⧗   --- input ---
fixed stuff
✖   subject may not be empty [subject-empty]
✖   type may not be empty [type-empty]

✖   found 2 problems, 0 warnings
```

`$1` is the path to the file git wrote the message into — the hook is handed a path, not the
text of the message, which is why `--edit` is needed at all.

And `--no` matters for a reason that is easy to miss. Without it, npx would install commitlint
on the spot if it were missing, and the commit would be checked against whatever version npx
found that day. A missing dependency should fail loudly, not be papered over.

The rules themselves are the conventional ones: a type from a fixed list, a colon, a subject
that is not empty, a subject with no full stop at the end, and a subject that fits on one line.

## 8. Update the status tables

Mark chapter 16 as done.

In `README.md`, in the **Status** table, replace the row for chapter 16:

```text
| 16      | CI and hooks                                                      | planned |
```

with:

```text
| 16      | [CI and hooks](docs/16-ci-and-hooks.md)                           | done    |
```

The **Layout** section in the same file gains the two new folders:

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

And a new section, after **Scripts**, says what the checks are:

```markdown
## Continuous integration

Every push and every pull request runs the same checks a developer runs by hand: type checking,
linting, the unit and component tests, a production build and the end-to-end tests. The
workflow is [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

Before a commit, a [husky](https://typicode.github.io/husky/) hook runs
[lint-staged](https://github.com/lint-staged/lint-staged) over the files you staged, so
formatting and linting are fixed before the commit is made.
```

In `docs/README.md`, in the chapter table, replace the row for chapter 16:

```text
| 16  | CI and hooks                                                 | GitHub Actions, husky, lint-staged                                                 |
```

with:

```text
| 16  | [CI and hooks](16-ci-and-hooks.md)                           | GitHub Actions, husky, lint-staged                                                 |
```

And update the sentence that says which chapters are not written yet:

```text
Chapters 16–17 are not written yet. Each one will land here as a commit.
```

becomes:

```text
Chapter 17 is not written yet. It will land here as a commit.
```

The **The stack** list in the same file gains a line:

```markdown
- **Vitest** (unit + component), **Playwright** (end-to-end), ESLint, Prettier
- **GitHub Actions** for the pipeline, **husky** and **lint-staged** for the commit hook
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

All five must pass — the same five the workflow runs, in the same order.

Then check the hook itself. Make a mess in a file, stage it, and commit:

```sh
printf 'export const answer   =   42;\n' > src/lib/probe.ts
git add src/lib/probe.ts
git commit -m "feat: add a probe"
```

The commit goes through, and the file in it is formatted — the hook rewrote it before the commit
was made:

```text
export const answer = 42;
```

Now take the probe commit back, so that this chapter is still one commit:

```sh
git reset --soft HEAD~1
git rm --cached src/lib/probe.ts
rm src/lib/probe.ts
```

The same three commands as in section 4: the branch goes back one commit, the probe comes out of
the index, and the file comes off the disk. Nothing is left over.

## 10. Commit

```sh
git add -A
git commit -m "feat: add the CI workflow and the commit hook"
```

Then push it and open a pull request — which is the part nothing before this could prove:

```sh
git switch -c ci/try-it
git push --set-upstream origin ci/try-it
```

GitHub prints the address of the new branch when the push is done, and the page it opens has a
**Compare & pull request** button. Press it, and the checks start.

> `git switch -c` creates a branch and switches to it — the newer spelling of `git checkout -b`.

A green run is the first proof that CI works. Everything before this was a proof that the
commands work on your machine, which is a different thing and a weaker one.

That is the end of chapter 16. Next: [Chapter 17 — Deploy](17-deploy.md).
