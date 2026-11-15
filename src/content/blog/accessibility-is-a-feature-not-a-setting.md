---
title: Accessibility is a feature, not a setting
summary: Treating accessibility as an export format means it is always the thing that gets cut. Here is how we plan to keep it from being cut.
date: 2026-02-12
tags:
  - accessibility
  - process
---

The word "feature" does a lot of work in product teams. A feature is a thing
that can be scheduled, and scheduled things can be deprioritised. Accessibility
as a feature is accessibility as a candidate for the next sprint, and the next
sprint never comes.

So we are treating it as a property of the product instead.

## The test is the deliverable

Every question type in ASK goes through the same checklist before it is
considered done:

1. Can it be answered with the keyboard alone, in a sensible order?
2. Does a screen reader announce the question, its type and its options
   correctly?
3. Does the error state explain itself without colour?
4. Does it still work at 200% zoom, on a small screen, with reduced motion?

A question type that fails any of those is not "almost ready". It is not done.

## The uncomfortable part

This is slower than shipping the fast version. It is also cheaper: nobody has
to come back later and untangle a focus trap, re-label a group of radio
buttons, or work out why the error message is announced twice. We have watched
that work happen; we would rather not pay for it.

## What we are measuring

Not "does the audit pass". We run automated checks with
[axe-core](https://github.com/dequelabs/axe-core) on every page, and we do the
manual passes by hand. The automated checks are the floor, not the ceiling.

## A question, done properly

```html
<label for="email">Email address</label>
<input id="email" type="email" autocomplete="email" required />
```

The label is a real `<label>` pointing at a real input. A screen reader announces
the question when the field takes focus, and the browser's own validation
message appears in the right place.
