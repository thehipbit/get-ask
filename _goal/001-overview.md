# Get ASK

## Summary

This will be a product announcement website of an under-development product called "ASK -- the
Accessible Survey Kit". It has a static homepage, an occasionally-updated blog page, and a mostly
dynamic "Up to Date" page where users can see a latest news post and subscribe to a waitlist to be
notified of early-access releases.

### Proposed Tech Stack

Prefer static and optimised assets for things that can be, like a simple homepage with marketting
text. Use markdown (via mdsvex) for content collections like blog posts and render at build time.
Use clientside svelte for dynamic clientside interactive content.

It will follow best developer practices by having linter, formatters and tests (use recommended
svelte-community standards and practices). This app is destined to be deployed to cloudflare Workers
when it is ready, but development should be local. It will use D1 to store and work with the
waitinglist sign ups and the latest news announcements content.

## Suggested initialisation step

This is just a suggestion, replace with the real steps as you discover and optimise them:

```sh
npx sv@1.4.0 create --template minimal --types ts --add prettier eslint vitest="usages:unit,component" tailwindcss="plugins:none" enhanced-img mdsvex sveltekit-adapter="adapter:cloudflare+cfTarget:workers" --install npm get-ask
```

Suggest using `shadcn-svelte` for the component design library.
