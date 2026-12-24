# Working on this repository

This is the NorthBeast sales tracker's new look: one page (`public/tracker-v2.html`) and a small Next.js server that reads and saves through the live tracker's sync API. The README says what each file does and lists the settings.

## This repository is public

- Never write a real person's name, a real sales number, goal or Ops figure, a customer detail, a key, a PIN or its hash, or a private address into any file, comment, commit message or test.
- Private things come from the site's settings. The server reads them in `lib/site.ts` and the page asks for them at `/api/tracker-v2?site=1`. Add a new one the same way.
- The sample pages (`?sample`) use made-up people and stores. Keep them made up.
- Tests must never save to the live tracker.

## The page

- Everything a visitor sees is in `public/tracker-v2.html`: plain HTML, CSS and JavaScript, no build step, no libraries.
- Phone first. Check every change at 402 px wide and at 1280 px wide, on every tab, signed in as a rep, a store manager and a district manager, in light and dark.
- Clean, simple, modern. One accent color (magenta `#e20074`) on charcoal. Sentence case. No gradients, glows or emoji.
- Anything you tap is at least 44 px tall. Text keeps a contrast of 4.5 to 1 or better.
- Every number is always on the page. No "See all" or "More" buttons that hide numbers.
- Plain, short words on the page. Say what a number is and where it came from.

## The numbers

- BTS and HINT are never added together. The one place they combine is total boxes.
- A store's month target is 135% of its goal. Trending is where the number lands at today's pace: green at 135% and up or already hit, yellow from 110 to 134%, red under 110%.
- A day's target is what is left to reach 135%, per day. Green is on pace, yellow is close, red is behind.
- Rates (TBC, PPL, T-Life) are judged against their own goal, never trended.

## Screenshot view

District managers screenshot this view on a phone and post it in a group chat, so it has to read at a glance.

- Stores are listed by GP, highest first, then the total.
- The order is GP, Steps, TBC, Voice, BTS, HINT, Accessories, Upgrades, Boxes. Yesterday only has GP, Voice, Accessories and Boxes.
- A whole district fits on one phone screen with nothing cut off.
- On a computer it stays a table that uses the full width. Rows stop at 58 px tall and the card ends with the table, so a short list never stretches to fill the window.
- A window 1180 px or wider adds columns after those nine: Visa, P360, T-Life and PPL for today, PPL for yesterday, PPL and projected GP for the month. Phones never get them.
- When one store shows on a computer, the table lists that store's reps and the store is the last line. Reps use the same month targets as My team, so a rep trends the same in both places.
- When a district's list is a single store, a phone draws that store's one-store page, big numbers that fill the screen, never one small card on an empty screen. The header names the store, and the other ranges go back to the district.

## Before you commit

```bash
npm run build
```

Then open `/?sample` and walk through every tab.
