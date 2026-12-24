# NorthBeast Sales Tracker

A new look for the sales tracker. One page for reps, store managers and district managers, built for a phone first and a computer second.

To see it with made-up people and numbers, add `?sample` to the address. Nothing is saved from the sample pages.

## What's in here

| File | What it does |
| --- | --- |
| `public/tracker-v2.html` | The whole page: layout, styles and code in one file. |
| `app/api/tracker-v2/route.ts` | Reads today's numbers from the live tracker and saves changes back to it. |
| `lib/northbeast.ts` | Talks to the live tracker's sync API. |
| `lib/gate.ts` | The save PIN, and the check that a save came from this site. |
| `lib/site.ts` | This site's private settings, and the connection to the Performance Hub. |
| `app/api/performance`, `app/api/daily-goals` | Pass the Performance Hub's numbers to the page, when the hub is connected. |
| `next.config.ts` | Shows the page at `/` and `/tracker-v2`. |

## This repository is public

Anyone can read every file here. So:

- No real names, sales numbers, goals or customer details in any file.
- No keys, PINs, passwords or private addresses in any file.
- Private things go in the site's settings (below). The page asks the server for them when it opens.

## Run it on your computer

You need Node.js 22.13 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open `http://localhost:3000/?sample`.

For live numbers, copy `.env.example` to `.env.local` and fill it in. `.env.local` stays on your computer and is never committed.

## Put it on Vercel

1. In Vercel choose **Add New**, then **Project**, and import this repository.
2. Vercel sees it is a Next.js project. Leave the build settings as they are.
3. Open **Settings**, then **Environment Variables**, and add the settings below.
4. Deploy.
5. Open **Settings**, then **Domains**, and add your domain.

After you change a setting, redeploy so the site picks it up.

If the repository is not in Vercel's list:

- Vercel only imports a repository you own, or one owned by a GitHub organization where you are an owner, or a member with write access. A collaborator on someone else's personal repository cannot import it.
- On the import screen pick the right GitHub account or organization at the top of the list, then click **Adjust GitHub App Permissions** and give Vercel access to this repository.

## Settings

All of them are optional. The page still opens with none set, and `?sample` always works. Live numbers need the first three and `TCC_DASHBOARD_URL`.

| Name | What it turns on |
| --- | --- |
| `NORTHBEAST_BASE_URL` | Live numbers. The live tracker's address, like `https://tracker.example.com`. The buttons that open the live tracker use it too. |
| `NORTHBEAST_INGEST_KEY` | Live numbers. The live tracker's sync key. |
| `NORTHBEAST_STORE` | Live numbers. The home store's number in the tracker. |
| `NORTHBEAST_SAVE_PIN_SHA256` | Saving. The SHA-256 of the save PIN, 64 characters. Saving is off while this is empty. |
| `NORTHBEAST_ROSTER` | People to list first: full names with commas between them. |
| `TCC_DASHBOARD_URL` | Every store's numbers and the sign-in list. The page reads the TCC dashboard from the visitor's browser. |
| `PERFORMANCE_HUB_URL` | Rep goals and the month so far for the home store, from the Performance Hub. Read "Connecting the other tools" first. |
| `PERFORMANCE_HUB_REPS` | Whose goals to ask the hub for: full names with commas between them. |
| `PERFORMANCE_HUB_LINK` | Shows a link to the Performance Hub. |
| `PROMO_FINDER_URL` | Shows the links to the Promo Finder. |
| `RESOURCE_NUMBERS` | Extra phone numbers for Resources, as JSON: `[["Help desk","1-800-555-0100"]]` |
| `RESOURCE_LINKS` | Extra links for Resources, as JSON: `[["Call coach","https://calls.example.com","Your call queue"]]` |

To make the SHA-256 of a PIN on a Mac or Linux computer:

```bash
printf '%s' 'your-pin-here' | shasum -a 256
```

On Windows, in PowerShell:

```powershell
$b=[Text.Encoding]::UTF8.GetBytes('your-pin-here'); -join ([Security.Cryptography.SHA256]::Create().ComputeHash($b) | % { $_.ToString('x2') })
```

Use a long PIN. Do not reuse one from anywhere else.

## Who can see what

- There is no sign-in. "Who's this?" on the page only picks whose view to show. Anyone with the address can open the page and read what it shows.
- Saving needs the save PIN. Too many wrong tries lock saving for 15 minutes.
- Do not put customer names, phone numbers, account numbers or notes on the page.

## Connecting the other tools

The tracker can work with the Performance Hub, the Promo Finder and the live tracker. None of their addresses are in the code. They come from the settings.

- **Links.** Set `PERFORMANCE_HUB_LINK` or `PROMO_FINDER_URL` and the page shows a link to that tool. Any other tool can get a link in Resources through `RESOURCE_LINKS`.
- **Hub numbers.** Set `PERFORMANCE_HUB_URL` and `PERFORMANCE_HUB_REPS`. This server then asks the hub for the month so far and for those people's daily goals, and passes the answers to the page. The page never talks to the hub itself.

Before you turn the hub on: this site has no sign-in, so anyone who can open the site can also read those hub numbers. Leave `PERFORMANCE_HUB_URL` empty until that is fine with everyone it covers.

To connect another tool the same way, add its address as a setting in `lib/site.ts` and a small route like `app/api/performance/route.ts` that passes its answer on. Keep addresses and keys out of the page.

## What is not connected yet

Some pages only work with sample data for now: Ops, to-dos, appointments, daily steps and requests. On real pages they say so.

## Changing the page

Everything a visitor sees is in `public/tracker-v2.html`. After a change, open `/?sample` in a phone-sized window and a computer-sized one and walk through every tab before you commit.
