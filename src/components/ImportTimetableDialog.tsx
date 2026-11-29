"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, Download, ShieldCheck } from "lucide-react";
import { importSharedTimetable } from "@/lib/repository";
import {
  clearTimetableTokenFromLocation,
  decodeSharedTimetable,
  extractTimetableTokenFromLocation,
  type SharedTimetablePayload,
} from "@/lib/share-timetable";
import { ResponsiveModal } from "./ResponsiveModal";

export const WORKSPACE_UPDATED_EVENT = "bunkbudget:workspace-updated";

export function emitWorkspaceUpdated(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(WORKSPACE_UPDATED_EVENT));
}

export function ImportTimetableDialog() {
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<SharedTimetablePayload | null>(null);
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [bannerMsg, setBannerMsg] = useState("");

  const checkLocationToken = useCallback(async () => {
    const token = extractTimetableTokenFromLocation();
    if (!token) return;
    setOpen(true);
    setError("");
    setPayload(null);
    try {
      const decoded = await decodeSharedTimetable(token);
      setPayload(decoded);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "This timetable share link is invalid or corrupted."
      );
    }
  }, []);

  useEffect(() => {
    void checkLocationToken();
    const onHashChange = () => {
      void checkLocationToken();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [checkLocationToken]);

  function handleDismiss() {
    clearTimetableTokenFromLocation();
    setOpen(false);
    setPayload(null);
    setError("");
  }

  async function handleImport() {
    if (!payload || importing) return;
    setImporting(true);
    setError("");
    try {
      const res = await importSharedTimetable(payload);
      clearTimetableTokenFromLocation();
      setOpen(false);
      setPayload(null);
      emitWorkspaceUpdated();
      setBannerMsg(
        `Imported ${res.semester.name} (${res.subjectCount} subjects, ${res.slotCount} slots)`
      );
      setTimeout(() => setBannerMsg(""), 4000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to import timetable"
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <>
      <ResponsiveModal
        open={open}
        onClose={handleDismiss}
        title="Import Class Timetable"
        subtitle="Shared via BunkBudget link"
        titleId="import-timetable-title"
        maxWidth="max-w-lg"
        icon={
          <CalendarDays
            className="h-4 w-4 shrink-0 text-[var(--accent)]"
            strokeWidth={1.75}
          />
        }
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleDismiss}
              disabled={importing}
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] sm:h-9"
            >
              Dismiss
            </button>
            {payload && (
              <button
                type="button"
                onClick={handleImport}
                disabled={importing}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.98] sm:h-9"
              >
                <Download className="h-4 w-4" strokeWidth={1.75} />
                {importing ? "Importing..." : "Import as New Semester"}
              </button>
            )}
          </div>
        }
      >
        {error ? (
          <div className="space-y-3">
            <p className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-3 text-sm font-medium text-[var(--danger-ink)]">
              {error}
            </p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Ask your classmate to re-copy the full link from their Timetable
              or Settings page.
            </p>
          </div>
        ) : !payload ? (
          <div className="py-6 text-center text-sm text-[var(--ink-secondary)]">
            Reading shared timetable...
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--ink)]">
                  {payload.name}
                </div>
                {payload.academicYear && (
                  <div className="font-mono text-xs text-[var(--ink-muted)]">
                    {payload.academicYear}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 font-mono text-xs font-semibold tabular-nums text-[var(--ink-secondary)]">
                <span>{payload.subjects.length} subjects</span>
                <span>·</span>
                <span>{payload.slots.length} weekly slots</span>
              </div>
            </div>

            <div className="max-h-56 divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
              {payload.subjects.map((sub, idx) => {
                const slotCount = payload.slots.filter(
                  (sl) => sl.subjectIndex === idx
                ).length;
                return (
                  <div
                    key={`${sub.courseCode}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[var(--ink)]">
                          {sub.courseCode}
                        </span>
                        {sub.excludeFromOverall && (
                          <span className="rounded bg-[var(--neutral-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--neutral-ink)]">
                            Excluded
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs font-medium text-[var(--ink-secondary)]">
                        {sub.courseName}
                      </div>
                      {sub.facultyName && (
                        <div className="truncate text-[11px] text-[var(--ink-muted)]">
                          {sub.facultyName}
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[var(--ink-secondary)]">
                      {slotCount} {slotCount === 1 ? "slot" : "slots"}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--safe-ink)]"
                strokeWidth={1.75}
              />
              <span>
                Imports as a brand-new semester with 0 attendance counts. Your
                existing semesters will not be overwritten.
              </span>
            </div>
          </div>
        )}
      </ResponsiveModal>

      {bannerMsg && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl border border-[var(--safe-border)] bg-[var(--surface)] px-4 py-2.5 text-center text-xs font-semibold text-[var(--safe-ink)] shadow-lg md:bottom-6"
        >
          {bannerMsg}
        </div>
      )}
    </>
  );
}
