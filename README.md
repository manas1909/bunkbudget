# BunkBudget

Every college student does the same 8 AM mental math before deciding whether to get out of bed: how many lectures can I skip this week without dropping under 75%? Campus ERP portals rarely give you that number, and most attendance apps ask for an account, lose counts on 2-hour labs, or break the moment you lose signal inside a lecture hall.

BunkBudget is a local-first, offline-capable attendance tracker built originally for BIT Mesra and designed to work at any college or university. Live at [bunkbudget.vercel.app](https://bunkbudget.vercel.app), it runs completely inside your browser with no sign-up and no backend database.

## How a normal day works in the app

**Overview (`/`)** lists every subject with its live percentage, progress bar, and margin badge (`Safe to miss 4` or `Attend next 3 for 75%`). Each row has `+P` and `+A` buttons that update your count immediately and pop an Undo toast if your thumb slips. When a semester fills up, you can filter by risk state (`All`, `At Risk`, `On Edge`, `Pending NE`) or sort by lowest percentage, most safe skips, or course code.

**Today (`/today`)** loads the classes scheduled for today (or any past date you pick) from your weekly timetable. You can mark each slot as Present, Absent, OD/ML, or Cancelled, attach a dated note as proof in case faculty records disagree later, log extra unscheduled classes, or hit **Mark All Scheduled Present** after a full day. Whenever today still has unmarked classes, the Today tab shows a live count badge.

**Timetable (`/timetable`)** covers Monday through Saturday. Each slot holds a subject, start and end times, a type (`Lecture`, `Lab`, or `Tutorial`), and a session weight (`1` to `6`, so a 2-hour lab counts as 2 sessions in your percentage math). You can edit any slot inline without deleting it, and removing a slot keeps all past attendance logs intact.

**Subject detail (`/subject`)** shows the complete dated log history for a course with search and status filters. If an ERP import brought in `Not Entered` sessions, you can resolve them to Present or Absent in one click until the pending count hits zero.

**Settings (`/settings`)** lets you change the minimum required percentage (default `75%`), set a safe warning buffer (default `80%`), toggle whether approved OD/ML counts toward your primary percentage, and manage multiple semesters across your degree.

## Getting your timetable set up

1. Paste straight from BIT Mesra's ERP attendance table. BunkBudget parses both browser tab-separated rows and whitespace-separated text (up to 50 subjects), previews the counts, and flags anomalies such as unentered labs where `Present = 0` and `Absent = Not Entered`.
2. Add subjects manually with opening balances. If you attend another college or start mid-semester, enter your existing Present, Absent, OD/ML, and Not Entered totals when creating each subject.
3. Import a classmate's timetable link in one tap. One student sets up the semester's subjects and weekly timetable once, then clicks Share Timetable. BunkBudget packs the subjects and slots into a compact tuple, compresses it in the browser with `CompressionStream("deflate-raw")`, and puts the result into the URL hash (`#tt=v1z....`). Sending that link on WhatsApp lets classmates import the entire semester without overwriting their own data. Personal attendance counts and notes are never included in the link.

## The math and storage model

BunkBudget matches standard college ERP rules:

```text
totalHeld = Present + Absent + OD/ML
Strict %  = (Present / totalHeld) * 100
+ OD/ML % = ((Present + OD/ML) / totalHeld) * 100
```

`Not Entered` and `Cancelled` entries are excluded from `totalHeld`. Any subject marked `Exclude from overall` (such as NSS or audit activities) still tracks its own counts while staying out of the weighted semester aggregate. If you have zero OD/ML entries anywhere, the header `Strict % | + OD/ML` switch stays hidden to keep the bar clean.

Everything lives in your browser's IndexedDB (`bunkbudget-db`) across five object stores (`meta`, `semesters`, `subjects`, `timetable_slots`, `attendance_logs`), backed by `navigator.storage.persist()` so the browser avoids evicting your data under storage pressure. Because there is no server copy, Settings includes a **Last backup** freshness badge, one-tap JSON backup downloads, mobile Share Sheet export (WhatsApp, Google Drive, Telegram), spreadsheet-safe CSV exports, and **Erase All Device Data** for shared lab computers.

## Installing on your phone or laptop

BunkBudget is a static Progressive Web App (`manifest.webmanifest` plus a build-stamped Service Worker in `public/sw.js`). Once installed, pages load offline from cache and long-pressing the app icon opens shortcuts straight to **Today's Classes** or **Weekly Timetable**. When a new version deploys, a quiet **New version available** banner offers a one-tap reload.

Different browsers handle installation differently on mobile and desktop:

| Platform & Browser | How to install | Where it appears |
| --- | --- | --- |
| Android (Chrome, Edge, Samsung Internet, Opera) | Tap **Install** in the top bar or browser menu (`Install app`) | Home Screen and App Drawer (Android builds the WebAPK in 5-20s in the background) |
| Android (Brave, Firefox) | Tap **Install** or browser menu (`Add to Home screen` / `Install`) | Home Screen shortcut only (Brave and Firefox skip Google's WebAPK service by design) |
| iPhone & iPad (Safari and iOS browsers) | Tap **Share** then **Add to Home Screen** | Home Screen |
| macOS (Safari) | Open **File** then **Add to Dock** (or **Share** then **Add to Dock**) | Dock and Applications |
| Windows, macOS, Linux (Chrome, Edge, Brave, Opera) | Click the address bar install icon or **Install App** in the sidebar | Standalone desktop window (Desktop Firefox has no native PWA install) |

BunkBudget shows a live **Installing BunkBudget...** status pill during background WebAPK builds and confirms with **BunkBudget is installed** across browsers using `appinstalled`, display-mode media queries, and first standalone launch detection.

## Security and privacy

No personal attendance records, class notes, or ERP pastes ever leave your device. Every import path validates inputs with Zod schemas (`src/lib/validation.ts`), JSON backup uploads are capped at 5 MB, CSV exports neutralize formula-injection prefixes (`=`, `+`, `-`, `@`, tab, carriage return), and `vercel.json` enforces strict `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, and `X-Content-Type-Options: nosniff` headers. Same-origin caching is enforced inside `src/sw-template.js`.

## Project layout

```text
src/
  app/                Next.js App Router static pages (/, /today, /timetable, /subject, /settings)
  components/         Client views, AppShell navigation, dialogs, and PwaProvider
  lib/
    attendance-math.ts   Percentage, safe-to-miss, and recovery calculations
    erp-parser.ts        BIT Mesra ERP table parser (TSV and whitespace)
    share-timetable.ts   Deflate-raw URL hash encoder and decoder (#tt=)
    idb.ts               IndexedDB setup and persistent storage helper
    repository.ts        Local CRUD, backup export/import, CSV export, and workspace state
    optimistic.ts        Instant +P / +A UI delta helpers
    validation.ts        Zod schemas, CSV formula sanitization, and string cleaning
    __tests__/           27 Vitest tests backed by fake-indexeddb
  sw-template.js      Service worker template stamped at build time
public/
  manifest.webmanifest   PWA metadata, icons, and Today/Timetable shortcuts
  sw.js                  Generated service worker with content-hashed cache version
scripts/
  stamp-sw.mjs           Stamps CACHE_VERSION into public/sw.js before next build
  generate-assets.mjs    Generates PNG app icons and Open Graph preview image
```

## Local development and deployment

BunkBudget uses Next.js 16 (App Router with `output: "export"`), React 19, TypeScript, Tailwind CSS v4, Lucide icons, Motion, Zod 4, and Vitest 5 with `fake-indexeddb`.

```bash
npm install
npm run dev        # Start local Next.js dev server
npm test           # Run Vitest unit, IndexedDB, parser, and security tests
npm run typecheck  # Run strict TypeScript check (tsc --noEmit)
npm run build      # Stamp public/sw.js and export static site to out/
```

To host your own copy on Vercel, push the repository to GitHub, import it at [vercel.com/new](https://vercel.com/new), and deploy with no environment variables required.

## Author

Designed and built by **Manas Sanchetee** ([GitHub](https://github.com/manas1909) | [LinkedIn](https://www.linkedin.com/in/manas1909/) | [Email](mailto:endcode09@gmail.com)).
