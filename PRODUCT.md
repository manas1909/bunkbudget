# PRODUCT.md - BunkBudget

## Purpose
A local-first, ERP-accurate college attendance tracker (installable PWA) that maintains a permanent, date-stamped record across semesters so students always know their exact attendance percentage, how many classes they can safely skip or must attend, and have a clean dated log with notes to verify or dispute teacher attendance records.

## Locked Product Decisions
1. **Local-First Browser Storage & Backups**
   - Stored privately on-device in browser **IndexedDB** (`bunkbudget-db`) with `navigator.storage.persist()` protection.
   - Full JSON backup export & transactional JSON restore, per-semester CSV export, and 1-tap mobile Web Share Sheet backup (`WhatsApp` / `Drive` / `Telegram`).
2. **ERP-Exact Clean Attendance Math**
   - Per subject:
     - `present = opening_present + sum(session_count where status = PRESENT)`
     - `absent = opening_absent + sum(session_count where status = ABSENT)`
     - `odMl = opening_od_ml + sum(session_count where status = OD_ML)`
     - `notEntered = opening_not_entered + sum(session_count where status = NOT_ENTERED)`
     - `totalHeld = present + absent + odMl` (`NOT_ENTERED` and `CANCELLED` are excluded from `totalHeld`).
     - Strict `% = totalHeld > 0 ? (present / totalHeld) * 100 : null`
     - OD/ML `% = totalHeld > 0 ? ((present + odMl) / totalHeld) * 100 : null`
   - Semester overall aggregate (weighted aggregate across subjects where `exclude_from_overall = false`):
     - Strict `% = sum(present) / sum(totalHeld) * 100`
     - OD/ML `% = sum(present + odMl) / sum(totalHeld) * 100`
   - Per-subject `excludeFromOverall` toggle for audit/activity courses (e.g. NSS) or zero-entry courses.
3. **Eligibility, Minimal Margin Badges & Pending Resolution**
   - 75% minimum per subject (configurable in Settings), customizable safe target (default 80%).
   - Header `Strict % | + OD/ML` toggle and `OD / ML` stat card automatically hide when no `OD/ML` counts exist (`odMl === 0`).
   - Minimal **"Safe to miss X"** or **"Attend next X for Y%"** badge on every subject and on the semester summary.
   - Daily marking uses `Present`, `Absent`, `OD/ML`, and `Cancelled`. `Not Entered` is only surfaced when brought in by an ERP import or opening balance, with 1-click Resolve (`Present` / `Absent`) until cleared to 0.
4. **Fast Daily Marking & Multi-Session Slots**
   - Instant 1-tap `+P` / `+A` buttons directly on Overview subject rows (with toast **Undo**), plus filter pills (`All`, `At Risk`, `Pending NE`) when applicable.
   - Optional Mon–Sat weekly timetable with configurable `Sessions` (`1`–`6`, default `1` for regular classes, `2` for 2-hour labs) that auto-populates **Today's Classes** for 1-tap marking and **Mark All Scheduled Present**.
   - Supports extra/unscheduled classes, multiple slots of the same subject on the same date, and editing any past date.
5. **Onboarding, ERP Importer & Shareable Class Timetables**
   - Starts completely empty (no pre-seeded sample data) with a calm onboarding screen to create the first semester or restore a JSON backup.
   - **Paste from ERP** modal parses copied 11/12-column ERP attendance tables, previews counts & ERP anomalies, and bulk-imports selected subjects.
   - **Share Class Timetable** generates a zero-backend compressed `#tt=...` link containing only semester metadata, subjects, and weekly slots (never personal attendance counts or logs); classmates preview and tap **Import as New Semester** in 1 click.
   - Optional Opening Balance fields (`openingPresent`, `openingAbsent`, `openingOdMl`, `openingNotEntered`) on any subject for mid-semester onboarding.
6. **PWA Offline Support & Auto-Updates**
   - Installable on Windows, macOS, Android, and iOS (`manifest.webmanifest` + Service Worker `public/sw.js`).
   - Network-first page navigation with offline cache fallback and a non-disruptive `"New version available - Reload"` toast when updates ship.
7. **Visual Style**
   - Operate-mode Academic Ledger: Crisp Academic Light mode default + Charcoal Slate Dark Mode toggle.

## Non-Goals
- No mandatory authentication, backend user database, or personal attendance cloud sync.
- No ERP count comparator/dispute-letter generator, monthly calendar grid, or what-if simulator (kept intentionally focused).
