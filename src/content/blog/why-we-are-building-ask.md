---
title: Why we are building ASK
summary: Survey software treats accessibility as an export format. We think that is backwards, so we are starting from the other end.
date: 2026-01-15
tags:
  - about
  - accessibility
---

Most survey tools have an "accessible version" behind a toggle. You export a
document, upload it, and hope the result reads well with a screen reader. The
questions, the logic and the layout were designed for people who can see a
form, and accessibility arrives at the end, if at all.

ASK starts somewhere else.

## One version, and it is the accessible one

There is no accessible mode in ASK, because there is no other mode. Every
question type is built once, and it is built to be operated with a keyboard, a
screen reader, a switch or a joystick. If a question cannot be answered that
way, it does not ship.

That sounds like a constraint, and it is one — but it removes an entire class
of work later. A survey that was designed for a keyboard does not need an
accessibility pass. It needs a test.

## What that buys you

- Focus order that follows the reading order, always.
- Error messages that say what went wrong and how to fix it.
- Progress that never relies on colour alone.
- A form that works on a phone, on a slow connection, on a screen reader.

## Where we are

ASK is under active development. The public beta will be announced on this
blog and on the [Up to Date](/up-to-date) page. If you want early access, join
the waitlist.
