# Get ASK — build tutorial

A step-by-step guide that builds **Get ASK**, the product announcement site for _ASK — the Accessible Survey Kit_.

Each chapter is one git commit. Follow along chapter by chapter and you end with a deployed-ready
SvelteKit app plus the understanding of how every piece works.

| #   | Chapter                                                      | What you get                                                                       |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| 00  | [Tooling and project setup](00-tooling-and-project-setup.md) | A working SvelteKit project with linting, formatting, tests and Cloudflare tooling |
| 01  | [Project tour](01-project-tour.md)                           | How the pieces fit together                                                        |
| 02  | [Design system](02-design-system.md)                         | Brand tokens and the app shell                                                     |
| 03  | [Homepage](03-homepage.md)                                   | The static landing page                                                            |
| 04  | Blog                                                         | Markdown posts, zod-validated frontmatter, blog list and post pages                |
| 05  | Blog polish                                                  | Heading anchors, syntax highlighting, a blog index that stays small                |
| 06  | SEO and extras                                               | Meta tags, sitemap, RSS, legal pages, 404                                          |
| 07  | Cloudflare and D1                                            | Local D1 development against a real database                                       |
| 08  | Database schema                                              | Tables, migrations, seed data                                                      |
| 09  | Waitlist form                                                | Signup form with validation and rate limiting                                      |
| 10  | Double opt-in                                                | Confirmation tokens and the `/confirm` route                                       |
| 11  | Up to Date page                                              | Latest announcement, waitlist form, blog teasers                                   |
| 12  | Accessibility                                                | WCAG 2.2 AA hardening and automated checks                                         |
| 13  | Testing                                                      | Unit, component and end-to-end test suites                                         |
| 14  | CI and hooks                                                 | GitHub Actions, husky, lint-staged                                                 |
| 15  | Deploy                                                       | Ship it to Cloudflare Workers                                                      |

Chapters 04–15 are not written yet. Each one will land here as a commit.

## The stack

- **SvelteKit 3** with Svelte 5 (runes) and strict TypeScript
- **Tailwind CSS v4** with **shadcn-svelte** components
- **mdsvex** + a zod-validated content layer for the blog
- **Cloudflare Workers** (via `@sveltejs/adapter-cloudflare`) with **D1** for the waitlist
- **Vitest** (unit + component), **Playwright** (end-to-end), ESLint, Prettier

## Conventions used in these chapters

- Commands are shown in full and are safe to copy.
- Every chapter ends with a **Checkpoint**: the commands to run and the output to expect.
- Comments in code explain _why_, not _what_.
- If a command is destructive, it is called out before you run it.
