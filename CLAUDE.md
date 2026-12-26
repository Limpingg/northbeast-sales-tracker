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
- Nothing is printed over anything else and no table is cut, down to a 320 px phone. When two things do not fit side by side, the second one goes under the first (a note under its label, one button under the other, a tag under a store name), or a long name shrinks and then wraps. A wide table gets the full width of the page before it gets a sideways scroll. A row of tabs always shows every tab (the six Leaderboard tabs spread out to fit instead of scrolling). Two numbers side by side in a tile strip are never closer than 6 px: the numbers get smaller on a phone under 340 px wide, and a strip with more tiles than fit goes to a second row. A headline never breaks inside a name and its number, and no line starts with a loose dot.
- Every store's Home ends with a By rep table for the month, for managers and reps. On a phone it sits under the month, from 900 px wide it is its own full-width card. What sits beside what is decided when the page is drawn, so the page redraws when a window crosses one of the widths in the `matchMedia` list near the top of the script. Add a width there if a new one decides what is drawn.

## The numbers

- BTS and HINT are never added together. The one place they combine is total boxes.
- A box is a voice line, a BTS line, a HINT line, an upgrade or a prepaid line. A day's boxes are those five added up. A rate plan upgrade (moving a customer from a cheaper plan to a higher one) is shown on the page and never counts as a box. The month's boxes are the monthly sheet's own total, which counts them the same way. Wherever a card or a headline shows Boxes without the full table beside it, it names the prepaid count next to Boxes when there is any, so the total can be added up on the page.
- PPL is GP over boxes. TBC is boxes over steps. T-Life is T-Life transactions over boxes, with a goal of 80%: every box should go through T-Life, and a box done outside it is a miss. PB3 acts are voice, BTS and HINT only. A rate is worked out once, from the two counts, and rounded once, so the same day reads the same percent on every page. Negative money is written with the minus first (−$17.00), in red, on one line, and an amount that rounds to 0 is 0, never −0. A zero is gray and regular, so it never shouts.
- A store's month target is 135% of its goal. Trending is where the number lands at today's pace: green at 135% and up or already hit, yellow from 110 to 134%, red under 110%.
- A day's target is what is left to reach 135%, per day. While the store is open (10 to 8, Sunday 11 to 5, Eastern), green is on pace for the day's goal, yellow is on pace for 83% of it, red is under. Before a tenth of the open day has gone there is no pace yet, and the legend says when it starts. After closing, the same cut-offs judge the finished day. A day with no clock time is green at the goal, yellow from 75% of it, red under.
- Every legend states its rule in numbers and has to be true for the hour on screen. If a line or a pace is not drawn, the legend does not mention it. A list sorted by TBC, PPL or T-Life states that number's own rule.
- Rates (TBC, PPL, T-Life) are judged against their own goal, never trended: green at goal, yellow from 90% of it. PPL is a dash while GP is not above $0, on every page and in every total row. T-Life is never printed over 100%.
- A rep's month goals are used exactly as the goal sheet gives them, never rounded before the math. A count goal on screen is rounded up (12.2 reads "of 13"). One rep shows the same trend and color on My team, My Store, their own Home, the Screenshot table and the store pop-up, and the text a manager sends from My team says the same percent as the card it was opened from.
- Pace is judged at the time of the read it is drawn from, and the legend names that time. A read from 11:05 AM is judged at 11:05 AM even if the page is opened later.
- On a closed day (Easter, Thanksgiving, Christmas) there are no targets and no pace. The page says the stores are closed first, says when they open again, and talks about the next shift, never "today's target" or "by tonight". A rep's own next shift and month come before the store's. All stores and the Screenshot view show the month in the day's place, never a page of zeros. A district whose stores do not share a live day gets the same: Today says so and shows the month. A day whose targets are not in yet says so.
- A number that has not been posted is a dash, never 0.
- A store's daily need is rounded up to a whole dollar, and a district's is the sum of its stores, so the stores always add up to it.
- When a rep's row has no color, it says why under the name: "Off today", "No target" or "Month hit".
- Words about the line on a bar show only where a line is drawn, and name the time of the read.

## Screenshot view

District managers screenshot this view on a phone and post it in a group chat, so it has to read at a glance.

- Stores are listed by GP, highest first, then the total.
- The order is GP, Steps, TBC, Voice, BTS, HINT, Accessories, Upgrades, Boxes. Yesterday only has GP, Voice, Accessories and Boxes.
- A whole district fits on one phone screen with nothing cut off.
- On a computer it stays a table that uses the full width. Rows stop at 58 px tall and the card ends with the table, so a short list never stretches to fill the window.
- A window 1180 px or wider adds columns after those nine: Visa, P360, T-Life and PPL for today, PPL for yesterday, PPL and projected GP for the month. Phones never get them.
- When one store shows on a computer, the table lists that store's reps and the store is the last line, labeled "Store total". Reps use the same month targets as My team, so a rep trends the same in both places. Today adds one "On pace for" line under the store's total, with the same pace numbers as the phone's bars. In that line every number sits at the same height with one short label under it ("$120 behind"), never into the next column. The month adds a "Target 135%" line the same way. Its small label says "behind pace" or "ahead of pace", because the gap to the target is a different number.
- Month pictures and the month text say what is needed per day to finish at 135%. In a text it gets its own line, because a line over 40 characters wraps badly in a chat.
- When a store's reps show for today on a computer, each rep is colored against their own day, and the note says so.
- When a district's list is a single store, a phone draws that store's one-store page, big numbers that fill the screen, never one small card on an empty screen. The header names the store, and the other ranges go back to the district.
- "Send as text" sits at the bottom right of the card, in the row of its footnote, on every size. It writes what the view shows as plain text (one store: its numbers one per line, each with how far it is behind or ahead of pace; a district: the total and how it is trending first, then a short block per store, GP high to low, then the total's own block) and opens the phone's share sheet, so nothing has to be saved as a picture. Where a browser has no share sheet it copies. The text is built from the same rows the view just drew, so it always matches the screen.

## Before you commit

```bash
npm run build
```

Then open `/?sample` and walk through every tab, on a phone size (402 wide) and on a computer (1280 wide), in light and dark.

Check widths with the page's own font (Geist) loaded. A fallback font is narrower and hides label and number overlaps, most of all between 900 and 1100 px wide. Also look at 320 and 360 px wide, at 900 to 1200 px wide where cards sit two to a row, and at a closed day.
