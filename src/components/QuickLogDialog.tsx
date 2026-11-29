"use client";

import React, { useEffect, useState } from "react";
import type { AttendanceStatus } from "@/lib/attendance-math";
import type { AttendanceLog } from "@/lib/repository";
import {
  ALL_STATUSES,
  apiJson,
  DAILY_STATUSES,
  getLocalTodayDate,
  STATUS_META,
} from "@/lib/client-utils";
import { ResponsiveModal } from "./ResponsiveModal";
import { SelectField } from "./SelectField";
import { useToast } from "./ToastProvider";

export function QuickLogDialog({
  open,
  subjectId,
  subjectTitle,
  editingLog,
  onClose,
  onSaved,
}: {
  open: boolean;
  subjectId: number;
  subjectTitle: string;
  editingLog?: AttendanceLog | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [logDate, setLogDate] = useState(getLocalTodayDate);
  const [slotLabel, setSlotLabel] = useState("");
  const [status, setStatus] = useState<AttendanceStatus>("PRESENT");
  const [sessionCount, setSessionCount] = useState(1);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (editingLog) {
      setLogDate(editingLog.logDate);
      setSlotLabel(editingLog.slotLabel);
      setStatus(editingLog.status);
      setSessionCount(editingLog.sessionCount ?? 1);
      setNote(editingLog.note);
    } else {
      setLogDate(getLocalTodayDate());
      setSlotLabel("");
      setStatus("PRESENT");
      setSessionCount(1);
      setNote("");
    }
  }, [open, editingLog]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      if (editingLog) {
        await apiJson(`/api/logs/${editingLog.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            logDate,
            slotLabel,
            status,
            sessionCount,
            note,
          }),
        });
        showToast("Attendance entry updated");
      } else {
        await apiJson("/api/logs", {
          method: "POST",
          body: JSON.stringify({
            subjectId,
            logDate,
            slotLabel,
            status,
            sessionCount,
            note,
          }),
        });
        showToast(`Logged ${STATUS_META[status].label}`);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save log");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={editingLog ? "Edit Attendance Entry" : "Log Attendance"}
      subtitle={subjectTitle}
      titleId="quick-log-title"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-8 sm:col-span-5">
            <label
              htmlFor="ql-date"
              className="mb-1.5 block text-xs font-medium text-[var(--ink)]"
            >
              Date
            </label>
            <input
              id="ql-date"
              type="date"
              required
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="col-span-4 sm:col-span-3 sm:order-3">
            <label
              htmlFor="ql-sessions"
              className="mb-1.5 block text-xs font-medium text-[var(--ink)]"
            >
              Sessions
            </label>
            <SelectField
              id="ql-sessions"
              value={sessionCount}
              onChange={(e) => setSessionCount(Number(e.target.value))}
              className="h-10 font-mono text-sm sm:h-9"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </SelectField>
          </div>

          <div className="col-span-12 sm:col-span-4 sm:order-2">
            <label
              htmlFor="ql-slot"
              className="mb-1.5 block text-xs font-medium text-[var(--ink)]"
            >
              Slot{" "}
              <span className="font-normal text-[var(--ink-muted)]">
                (opt.)
              </span>
            </label>
            <input
              id="ql-slot"
              type="text"
              placeholder="10:00 · Lab"
              value={slotLabel}
              onChange={(e) => setSlotLabel(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--ink)]">
            Status
          </span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(editingLog?.status === "NOT_ENTERED"
              ? ALL_STATUSES
              : DAILY_STATUSES
            ).map((st) => {
              const active = status === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  aria-pressed={active}
                  className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs transition-all duration-150 active:scale-[0.97] sm:min-h-[34px] ${
                    active
                      ? STATUS_META[st].activeBtnStyle
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  {STATUS_META[st].label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="ql-note"
            className="mb-1.5 block text-xs font-medium text-[var(--ink)]"
          >
            Proof / Class Note{" "}
            <span className="font-normal text-[var(--ink-muted)]">
              (optional)
            </span>
          </label>
          <textarea
            id="ql-note"
            rows={2}
            placeholder="Topic covered, bench/lab group, or discrepancy note..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        {error && (
          <p className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-ink)]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] sm:h-9"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.98] sm:h-9"
          >
            {submitting
              ? "Saving..."
              : editingLog
              ? "Update Entry"
              : "Save Entry"}
          </button>
        </div>
      </form>
    </ResponsiveModal>
  );
}
