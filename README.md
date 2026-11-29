# BunkBudget

**Local-first, ERP-accurate college attendance tracker (Installable PWA).**

Track every subject's attendance percentage, see exactly how many classes you can safely miss or must attend to stay above 75%, log daily classes in 1 tap, and share your class timetable with classmates via a single link — with **zero login**, **zero database setup**, and **full offline support**.

---

## Key Features

- **100% On-Device & Private**: Everything is stored locally in your browser's IndexedDB (`bunkbudget-db`) with `navigator.storage.persist()` protection. No accounts, no servers holding student records.
- **Installable Desktop & Mobile App (PWA)**: Install on Windows, macOS, Android, or iOS (`Add to Home Screen`) and use offline inside lecture halls. Updates deploy automatically with a non-disruptive reload prompt.
- **Exact ERP Attendance Math**:
  - `totalHeld = Present + Absent + OD/ML` (`Not Entered` and `Cancelled` are excluded).
  - Subject-wise & weighted semester aggregate percentages (`Strict %` and optional `+ OD/ML %`).
  - Instant **"Safe to miss X"** and **"Attend next X for Y%"** margin badges.
  - Per-subject `Exclude from overall` toggle for audit courses (e.g., NSS).
- **1-Tap Daily Marking & 2-Hour Labs**:
  - Instant `+P` / `+A` buttons with Undo toast on Overview.
  - Weekly Mon–Sat Timetable with configurable `Sessions` (`1`–`6`) for 2-hour labs/double lectures and **Mark All Scheduled Present** on the Today tab.
- **Paste from ERP**: Copy-paste your college ERP attendance table directly into the importer to set up all subjects and mid-semester counts in seconds.
- **Share Class Timetable Link**: Generate a compressed `#tt=...` URL containing *only* subjects and weekly timetable slots (zero personal attendance counts/logs) so classmates can import the entire semester in 1 tap.
- **Backups & Cross-Device Transfer**: Export/restore full JSON backups, export per-semester CSVs, or use the mobile Share Sheet to send a backup to WhatsApp, Google Drive, or Telegram.

---

## Install as an App

- **Windows / macOS (Chrome or Edge)**: Open the site and click the **Install** icon in the address bar (or **Install App** in the sidebar / Settings).
- **Android (Chrome)**: Tap **Install App** banner or browser menu `⋮ → Install app`.
- **iPhone / iPad (Safari)**: Tap the **Share** button → **Add to Home Screen**.

---

## Deploy Your Own (Free on Vercel)

BunkBudget builds as a 100% static Next.js export (`output: "export"`):

1. Push this repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new), import the repository, and click **Deploy** (zero environment variables required).
3. Every future `git push` automatically deploys and notifies installed users of the update.

---

## Local Development

```bash
npm install
npm run dev       # Start Next.js dev server
npm test          # Run Vitest unit & IndexedDB repository tests
npm run lint      # Run ESLint
npm run build     # Stamps public/sw.js and outputs static site to out/
```

---

## Tech Stack

- **Framework**: Next.js 15 (App Router, static `output: "export"`), React 19, TypeScript
- **Styling & Motion**: Tailwind CSS v4, Lucide icons, Motion (`motion/react`)
- **Storage & Validation**: Browser IndexedDB, Zod
- **Testing**: Vitest + `fake-indexeddb`
