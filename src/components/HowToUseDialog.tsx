"use client";

import React from "react";
import {
  BookOpen,
  CheckCircle2,
  ClipboardPlus,
  Database,
  Share2,
  SlidersHorizontal,
  Smartphone,
} from "lucide-react";
import { ResponsiveModal } from "./ResponsiveModal";

const GUIDE_ITEMS = [
  {
    icon: ClipboardPlus,
    title: "1. Set up your semester (any college)",
    body: "Create a semester and add subjects manually - use Opening Balances if you're starting mid-semester so your existing Present/Absent counts carry over right away. Students at BIT Mesra can also click Paste from ERP on Overview to import the BIT Mesra ERP attendance table in seconds.",
  },
  {
    icon: Share2,
    title: "2. Share & import your class timetable",
    body: "One student in your batch adds the subjects and Mon–Sat timetable once, then taps Share Timetable (on Timetable or Settings) to send a link to your class group. Classmates import the entire setup in 1 tap - zero personal attendance counts are ever shared.",
  },
  {
    icon: CheckCircle2,
    title: "3. 1-tap daily marking & dated proof logs",
    body: "Tap +P or +A right on any subject row (with instant Undo), or open the Today tab for scheduled check-ins and Mark All Scheduled Present. Add dated notes on any class to keep an accurate log if faculty attendance records need verification.",
  },
  {
    icon: SlidersHorizontal,
    title: "4. Custom rules, ×2 labs & excluded courses",
    body: "Match your college's policy in Settings by customizing Minimum Required % (75% default) and Safe Target %, toggle + OD/ML when approved leaves count, set Sessions to 2 (or more) for 2-hour labs, and enable Exclude from overall for audit courses like NSS.",
  },
  {
    icon: Smartphone,
    title: "5. Install as an offline desktop & mobile app",
    body: "Install BunkBudget from your browser (or Settings → Install as App) on Windows, macOS, Android, or iOS (Share → Add to Home Screen). It works offline inside lecture halls and prompts you with a 1-tap Reload toast whenever updates ship.",
  },
  {
    icon: Database,
    title: "6. Private storage, backups & device reset",
    body: "Everything stays privately in your browser's on-device storage (IndexedDB) with zero login or server database. Use Settings to export JSON/CSV backups, share a backup file via WhatsApp or Drive to move between phone and laptop, or tap Erase All Device Data on shared computers.",
  },
];

export function HowToUseDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title="How to Use BunkBudget"
      subtitle="Works for any college · built to stay private on your device"
      titleId="how-to-use-title"
      maxWidth="max-w-lg"
      icon={
        <BookOpen
          className="h-4 w-4 shrink-0 text-[var(--accent)]"
          strokeWidth={1.75}
        />
      }
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-11 w-full rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] active:scale-[0.98] sm:h-9 sm:w-auto"
          >
            Got it
          </button>
        </div>
      }
    >
      <div className="divide-y divide-[var(--border)]">
        {GUIDE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="flex items-start gap-3.5 py-3.5 first:pt-0 last:pb-0"
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                <Icon className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {item.body}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </ResponsiveModal>
  );
}
