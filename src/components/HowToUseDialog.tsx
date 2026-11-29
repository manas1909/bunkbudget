"use client";

import React from "react";
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardPaste,
  Database,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { ResponsiveModal } from "./ResponsiveModal";

const GUIDE_ITEMS = [
  {
    icon: ClipboardPaste,
    title: "1. Set up your semester",
    body: "Create a semester and add your subjects manually, or click Paste from ERP on Overview to copy-paste your entire college ERP attendance table in seconds.",
  },
  {
    icon: CheckCircle2,
    title: "2. Mark classes in 1 tap",
    body: "Tap +P or +A right on any subject row (with instant Undo). You can also add your weekly classes in Timetable so the Today page lists them for 1-tap marking and Mark All Present.",
  },
  {
    icon: ShieldCheck,
    title: "3. Subject-wise 75% rule",
    body: "Each subject must stay above your minimum % (75% by default) to avoid exam risk. Every subject card shows how many classes you can safely skip or must attend next, and the top dashboard groups subjects into Safe, On Edge, and Below 75%.",
  },
  {
    icon: Layers,
    title: "4. Labs and double lectures",
    body: "When a 2-hour lab or double lecture counts as 2 classes, set Sessions to 2 on that timetable slot or manual log so a single tap adds 2 classes.",
  },
  {
    icon: CalendarDays,
    title: "5. Excluded courses and ERP pending counts",
    body: "Turn on Exclude from overall for audit courses like NSS so they do not affect your semester totals. If an ERP import brings Not Entered counts, open that subject and tap Present or Absent to clear them once ERP updates.",
  },
  {
    icon: Database,
    title: "6. Private, offline & shareable",
    body: "Everything stays privately in your browser's on-device storage (works offline as an installed app) with zero login. Share your weekly timetable link with classmates, or use Settings to export a JSON backup or CSV anytime.",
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
      subtitle="Simple guide to tracking attendance and safe skips"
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
            className="h-10 w-full rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] active:scale-[0.98] sm:h-9 sm:w-auto"
          >
            Got it
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {GUIDE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5"
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--accent)]">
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
