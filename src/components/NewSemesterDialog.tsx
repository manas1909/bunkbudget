"use client";

import React, { useState } from "react";
import type { Semester } from "@/lib/repository";
import { apiJson } from "@/lib/client-utils";
import { ResponsiveModal } from "./ResponsiveModal";
import { useToast } from "./ToastProvider";

export function NewSemesterDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (semester: Semester) => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter a semester name.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const created = await apiJson<Semester>("/api/semesters", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          academicYear: academicYear.trim(),
        }),
      });
      setName("");
      setAcademicYear("");
      showToast(`Created ${created.name}`);
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create semester");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title="New Semester"
      titleId="new-semester-title"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="sem-name-input"
            className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
          >
            Semester Name
          </label>
          <input
            id="sem-name-input"
            type="text"
            autoFocus
            required
            placeholder="e.g., Semester 4"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
          />
        </div>

        <div>
          <label
            htmlFor="sem-year-input"
            className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
          >
            Academic Year{" "}
            <span className="font-normal text-[var(--ink-muted)]">
              (optional)
            </span>
          </label>
          <input
            id="sem-year-input"
            type="text"
            placeholder="e.g., 2026–27"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
          />
        </div>

        {error && (
          <p className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-ink)]">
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
            {submitting ? "Creating..." : "Create Semester"}
          </button>
        </div>
      </form>
    </ResponsiveModal>
  );
}
