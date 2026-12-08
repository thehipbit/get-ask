# Get ASK — build tutorial

A step-by-step guide that builds **Get ASK**, the product announcement site for _ASK — the
Accessible Survey Kit_.

Each chapter is one git commit. Follow along chapter by chapter and you end with a deployed-ready
SvelteKit app plus the understanding of how every piece works.

| #   | Chapter                                                      | What you get                                                                       |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| 00  | [Tooling and project setup](00-tooling-and-project-setup.md) | A working SvelteKit project with linting, formatting, tests and Cloudflare tooling |
| 01  | [Project tour](01-project-tour.md)                           | How the pieces fit together                                                        |
| 02  | [Design system](02-design-system.md)                         | Brand tokens and the app shell                                                     |
| 03  | [Homepage](03-homepage.md)                                   | The static landing page                                                            |
| 04  | [Blog](04-blog.md)                                           | Markdown posts, zod-validated frontmatter, blog list and post pages                |
| 05  | [Blog polish](05-blog-polish.md)                             | Heading anchors, syntax highlighting, a blog index that stays small                |
| 06  | [SEO and extras](06-seo-and-extras.md)                       | Meta tags, sitemap, RSS, legal pages, 404                                          |
| 07  | [Cloudflare and D1](07-cloudflare-and-d1.md)                 | Local D1 development against a real database                                       |
| 08  | [Database schema](08-database-schema.md)                     | Tables, migrations, seed data                                                      |
| 09  | [Waitlist form](09-waitlist-form.md)                         | Signup form with validation, rate limiting and consent                             |
| 10  | [Double opt-in](10-double-opt-in.md)                         | Confirmation tokens and the `/confirm` route                                       |
| 11  | [Up to Date page](11-up-to-date-page.md)                     | Latest announcement, waitlist form, blog teasers                                   |
| 12  | [Smaller downloads](12-smaller-downloads.md)                 | One chunk per post, and no downloading on hover                                    |
| 13  | [Accessibility](13-accessibility.md)                         | WCAG 2.2 AA hardening and automated checks                                         |
| 14  | [Testing](14-testing.md)                                     | Unit and component test suites                                                     |
| 15  | [End-to-end tests](15-end-to-end-tests.md)                   | End-to-end test suites with Playwright                                             |
| 16  | [CI and hooks](16-ci-and-hooks.md)                           | GitHub Actions, husky, lint-staged                                                 |
| 17  | [Deploy](17-deploy.md)                                       | Ship it to Cloudflare Workers                                                      |
| 18  | [Where to go next](18-future-roadmap.md)                     | The work that is left, and the work that is deliberately not                       |

Every chapter is written. The tutorial ends here, and chapter 18 is the map of what comes next.

## The stack

- **SvelteKit 3** with Svelte 5 (runes) and strict TypeScript
- **Tailwind CSS v4** with **shadcn-svelte** components
- **mdsvex** + a zod-validated content layer for the blog
- **Cloudflare Workers** (via `@sveltejs/adapter-cloudflare`) with **D1** for the waitlist
  and a **secret** for the salt
- **Vitest** (unit + component), **Playwright** (end-to-end), ESLint, Prettier
- **GitHub Actions** for the pipeline, **husky** and **lint-staged** for the commit hook

## Conventions used in these chapters

- Commands are shown in full and are safe to copy.
- **Each chapter's own file is committed with the chapter.** `docs/NN-*.md` is part of the commit the
  chapter asks for at the end.
- Every chapter ends with a **Checkpoint**: the commands to run and the output to expect.
- Comments in code explain _why_, not _what_.
- If a command is destructive, it is called out before you run it.
