# BunkBudget

**Local-first, ERP-accurate college attendance tracker (Installable Offline PWA).**

Originally built for students at **BIT Mesra** and designed to work for **students at any college or university**. Track every subject's attendance percentage, see exactly how many classes you can safely miss or must attend to stay eligible, keep dated proof logs with notes, and share your section's timetable with classmates in one tap - with **zero login**, **zero database setup**, and **full offline support**.

---

## Key Features

- **100% On-Device & Private**: Everything is stored locally in your browser's IndexedDB (`bunkbudget-db`) with `navigator.storage.persist()` protection. No accounts, no servers holding student records.
- **Installable Desktop & Mobile App (PWA)**: Install on Windows, macOS, Linux, Android, or iOS with app icon shortcuts (`Today`, `Timetable`), an install status banner across browsers, and offline support inside lecture halls. Updates deploy automatically with a non-disruptive `New version available - Reload` banner.
- **Exact Attendance & Margin Math**:
  - `totalHeld = Present + Absent + OD/ML` (`Not Entered` and `Cancelled` are excluded).
  - Subject-wise and weighted semester aggregate percentages (`Strict %` and optional `+ OD/ML %`).
  - Instant **"Safe to miss X"** and **"Attend next X for Y%"** margin badges, plus Overview sorting by default order, lowest percentage, most safe skips, or course code.
  - Per-subject `Exclude from overall` toggle for audit/activity courses (e.g., NSS).
- **1-Tap Daily Marking & 2-Hour Labs**:
  - Instant `+P` / `+A` buttons with Undo toast on Overview, plus an unmarked-class badge on the **Today** tab.
  - Weekly Mon–Sat Timetable with inline slot editing, configurable `Sessions` (`1`–`6`) for 2-hour labs/double lectures, and **Mark All Scheduled Present** on the Today tab.
  - Dated logs with editable notes so you have clear proof when verifying faculty attendance records.
- **1-Tap Class Timetable Share**: Generate a compressed `#tt=...` URL containing *only* subjects and weekly timetable slots (zero personal attendance counts or logs) so classmates can import the entire semester in 1 click without overwriting existing data.
- **Backups & Cross-Device Transfer**: Export/restore full JSON backups (5 MB size-capped & schema-validated) with a **Last backup** freshness indicator in Settings, export CSVs (with spreadsheet formula neutralization), share backups to WhatsApp/Drive/Telegram via the mobile Share Sheet, or wipe everything in two taps with **Erase All Device Data**.
- **BIT Mesra ERP Importer**: Copy-paste your BIT Mesra ERP attendance table into **Paste from ERP** to bulk-import all subjects and opening counts in seconds.

---

## For Students at Any College (Things to Keep in Mind)

Every core feature in BunkBudget works at **any university or college** - keep these few points in mind:

1. **Setting Up Subjects (`Paste from ERP` vs. Manual / Timetable Link)**
   - **Paste from ERP** parses **BIT Mesra's ERP** 11/12-column attendance table format specifically.
   - If you study at another college, simply add your subjects manually on Overview - use the optional **Opening Balances** (`Present`, `Absent`, `OD/ML`) if you're starting mid-semester so your existing counts carry over immediately.
   - Even faster for a batch: **one student** adds the subjects and Mon–Sat timetable once and shares the **Class Timetable Link** (`Timetable → Share Timetable`) so everyone else sets up in 1 tap.
2. **Matching Your College's Attendance Policy**
   - Default minimum is **75%** with an **80%** safe buffer target. Open **Settings → Attendance Eligibility Policy** to set any minimum (e.g., `75%`, `80%`, `85%`) and whether approved `OD/ML` (On-Duty / Medical Leave) counts toward eligibility by default.
3. **Device Storage & Moving Between Phone and Laptop**
   - Because there is no login or cloud database, your data lives inside the browser/installed app on the device you entered it on.
   - To move or back up your history between your laptop and phone, use **Settings → Share Backup (WhatsApp / Drive)** or **Download Full JSON Backup**, then **Restore from JSON Backup** on the other device.
   - Using a shared hostel or lab PC? Tap **Settings → Erase All Device Data** when you're done to permanently wipe your records from that browser.
4. **Hardened Client-Side Security**
   - Ships with strict `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, same-origin Service Worker caching, CSV formula-injection neutralization, and `0` known dependency vulnerabilities (`npm audit`).

---

## Install as an App

Install BunkBudget from the **Install** button in the top bar (mobile), sidebar (desktop), or **Settings → Install as App**. BunkBudget shows a **"BunkBudget is installed"** confirmation across supported browsers and OSes:

- **Android (Chrome / Edge / Samsung Internet / Opera)**: Tap **Install** or browser menu `⋮ → Install app`. Android builds and installs the app in the background (typically 5-20 seconds) to both your **Home Screen** and **App Drawer**.
- **Android (Brave / Firefox)**: Tap **Install** or browser menu `⋮ → Add to Home screen` (or `Install` in Firefox). Note that Brave and Firefox create a **Home Screen** shortcut only rather than an App Drawer entry due to browser privacy/WebAPK differences.
- **Windows / macOS / Linux (Chrome / Edge / Brave / Opera)**: Click **Install** in the address bar or sidebar / Settings to run BunkBudget in its own desktop window. (Desktop Firefox does not support native PWA installation.)
- **macOS (Safari)**: Open **File → Add to Dock** (or **Share → Add to Dock**).
- **iPhone / iPad (Safari & iOS browsers)**: Tap **Share → Add to Home Screen**.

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
npm run dev        # Start Next.js dev server
npm test           # Run Vitest unit, IndexedDB & security tests
npm run typecheck  # Run TypeScript strict type check (tsc --noEmit)
npm run build      # Stamps public/sw.js and outputs static site to out/
```

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, static `output: "export"`), React 19, TypeScript
- **Styling & Motion**: Tailwind CSS v4, Lucide icons, Motion (`motion/react`)
- **Storage, Validation & Security**: Browser IndexedDB, Zod 4, strict `vercel.json` CSP & security headers
- **Testing**: Vitest 5 + `fake-indexeddb`
