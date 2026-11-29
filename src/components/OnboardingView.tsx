"use client";

import React, { useRef, useState } from "react";
import { BookOpen, Upload } from "lucide-react";
import type { Semester } from "@/lib/repository";
import { apiJson, readAndParseBackupFile } from "@/lib/client-utils";
import { useToast } from "./ToastProvider";

export function OnboardingView({ onDone }: { onDone: () => void }) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState("");

  async function handleCreate(e: React.FormEvent) {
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
      showToast(`Started ${created.name}`);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create semester");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    setError("");
    try {
      const parsed = await readAndParseBackupFile(file);
      await apiJson("/api/backup/import", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
      showToast("Backup restored successfully");
      onDone();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invalid backup JSON file"
      );
    } finally {
      setRestoring(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col justify-center py-8 sm:py-14">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xs sm:p-8">
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
          <BookOpen className="h-5 w-5" strokeWidth={1.75} />
        </div>

        <h1 className="text-xl font-bold tracking-tight text-[var(--ink)] sm:text-2xl">
          Create your first semester
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
          Track every subject&apos;s attendance and see how many classes you can
          safely miss or must attend. Everything stays saved locally on your
          device.
        </p>

        <form onSubmit={handleCreate} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="onboard-sem-name"
              className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
            >
              Semester Name
            </label>
            <input
              id="onboard-sem-name"
              type="text"
              required
              autoFocus
              placeholder="e.g., Semester 4"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
            />
          </div>

          <div>
            <label
              htmlFor="onboard-sem-year"
              className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
            >
              Academic Year{" "}
              <span className="font-normal text-[var(--ink-muted)]">
                (optional)
              </span>
            </label>
            <input
              id="onboard-sem-year"
              type="text"
              placeholder="e.g., 2026–27"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-ink)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2"
          >
            {submitting ? "Starting semester..." : "Start Semester"}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-[var(--border)] pt-4">
          <span className="text-xs text-[var(--ink-muted)]">
            Have an existing backup?
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleRestoreFile}
          />
          <button
            type="button"
            disabled={restoring}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
            {restoring ? "Restoring..." : "Restore JSON backup"}
          </button>
        </div>
      </div>
    </div>
  );
}
