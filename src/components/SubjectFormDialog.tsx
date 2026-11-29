"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { SubjectWithStats } from "@/lib/attendance-math";
import { apiJson } from "@/lib/client-utils";
import { ResponsiveModal } from "./ResponsiveModal";
import { useToast } from "./ToastProvider";

export function SubjectFormDialog({
  open,
  semesterId,
  editingSubject,
  onClose,
  onSaved,
}: {
  open: boolean;
  semesterId: number;
  editingSubject: SubjectWithStats | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [courseCode, setCourseCode] = useState("");
  const [courseName, setCourseName] = useState("");
  const [facultyName, setFacultyName] = useState("");
  const [excludeFromOverall, setExcludeFromOverall] = useState(false);
  const [showOpening, setShowOpening] = useState(false);
  const [openingPresent, setOpeningPresent] = useState("0");
  const [openingAbsent, setOpeningAbsent] = useState("0");
  const [openingOdMl, setOpeningOdMl] = useState("0");
  const [openingNotEntered, setOpeningNotEntered] = useState("0");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (editingSubject) {
      setCourseCode(editingSubject.courseCode);
      setCourseName(editingSubject.courseName);
      setFacultyName(editingSubject.facultyName);
      setExcludeFromOverall(editingSubject.excludeFromOverall);
      const hasOpening =
        editingSubject.openingPresent > 0 ||
        editingSubject.openingAbsent > 0 ||
        editingSubject.openingOdMl > 0 ||
        editingSubject.openingNotEntered > 0;
      setShowOpening(hasOpening);
      setOpeningPresent(String(editingSubject.openingPresent));
      setOpeningAbsent(String(editingSubject.openingAbsent));
      setOpeningOdMl(String(editingSubject.openingOdMl));
      setOpeningNotEntered(String(editingSubject.openingNotEntered));
    } else {
      setCourseCode("");
      setCourseName("");
      setFacultyName("");
      setExcludeFromOverall(false);
      setShowOpening(false);
      setOpeningPresent("0");
      setOpeningAbsent("0");
      setOpeningOdMl("0");
      setOpeningNotEntered("0");
    }
  }, [open, editingSubject]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!courseCode.trim() || !courseName.trim()) {
      setError("Course code and course name are required.");
      return;
    }

    const payload = {
      courseCode: courseCode.trim().toUpperCase(),
      courseName: courseName.trim(),
      facultyName: facultyName.trim(),
      excludeFromOverall,
      openingPresent: Math.max(0, Number(openingPresent) || 0),
      openingAbsent: Math.max(0, Number(openingAbsent) || 0),
      openingOdMl: Math.max(0, Number(openingOdMl) || 0),
      openingNotEntered: Math.max(0, Number(openingNotEntered) || 0),
    };

    setSubmitting(true);
    setError("");
    try {
      if (editingSubject) {
        await apiJson(`/api/subjects/${editingSubject.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        showToast(`Updated ${payload.courseCode}`);
      } else {
        await apiJson("/api/subjects", {
          method: "POST",
          body: JSON.stringify({ semesterId, ...payload }),
        });
        showToast(`Added ${payload.courseCode}`);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save subject");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={editingSubject ? "Edit Subject" : "Add Subject"}
      titleId="subject-dialog-title"
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="sub-code"
              className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
            >
              Course Code
            </label>
            <input
              id="sub-code"
              type="text"
              required
              autoFocus
              autoCapitalize="characters"
              autoCorrect="off"
              placeholder="CS24205"
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm uppercase text-[var(--ink)] placeholder:normal-case placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="sub-name"
              className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
            >
              Course Name
            </label>
            <input
              id="sub-name"
              type="text"
              required
              placeholder="Computer Organization and Architecture"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="sub-faculty"
            className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
          >
            Faculty Name{" "}
            <span className="font-normal text-[var(--ink-muted)]">
              (optional)
            </span>
          </label>
          <input
            id="sub-faculty"
            type="text"
            placeholder="Dr. Dheeraj Bhardwaj"
            value={facultyName}
            onChange={(e) => setFacultyName(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
          />
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--ink)]">
          <input
            type="checkbox"
            checked={excludeFromOverall}
            onChange={(e) => setExcludeFromOverall(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--border-strong)] accent-[var(--accent)]"
          />
          <div>
            <span className="text-xs font-semibold text-[var(--ink)]">
              Exclude from overall attendance &amp; risk alerts
            </span>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Good for NSS, audit, or unrecorded courses (its own stats are still tracked).
            </p>
          </div>
        </label>

        {/* Collapsible Opening Balance */}
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]">
          <button
            type="button"
            onClick={() => setShowOpening((prev) => !prev)}
            className="flex min-h-[42px] w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)]"
          >
            <span>Mid-semester? Add opening balance counts</span>
            {showOpening ? (
              <ChevronDown className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            )}
          </button>

          {showOpening && (
            <div className="border-t border-[var(--border)] px-3.5 pb-3.5 pt-3">
              <p className="mb-3 text-xs text-[var(--ink-muted)]">
                Starting mid-semester? Enter your current ERP counts here. Leave
                at 0 if starting fresh.
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="op-present"
                    className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    Present
                  </label>
                  <input
                    id="op-present"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={500}
                    value={openingPresent}
                    onChange={(e) => setOpeningPresent(e.target.value)}
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="op-absent"
                    className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    Absent
                  </label>
                  <input
                    id="op-absent"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={500}
                    value={openingAbsent}
                    onChange={(e) => setOpeningAbsent(e.target.value)}
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="op-od"
                    className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    OD / ML
                  </label>
                  <input
                    id="op-od"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={500}
                    value={openingOdMl}
                    onChange={(e) => setOpeningOdMl(e.target.value)}
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="op-ne"
                    className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    Not Entered
                  </label>
                  <input
                    id="op-ne"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={500}
                    value={openingNotEntered}
                    onChange={(e) => setOpeningNotEntered(e.target.value)}
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--ink)]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {error && (
          <p className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-ink)]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] active:scale-[0.98] sm:h-9"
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
              : editingSubject
              ? "Save Changes"
              : "Add Subject"}
          </button>
        </div>
      </form>
    </ResponsiveModal>
  );
}
