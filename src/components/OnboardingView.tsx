"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CalendarCheck2,
  Moon,
  RotateCcw,
  Sun,
  Upload,
} from "lucide-react";
import {
  computeSemesterStats,
  computeSubjectStats,
  formatPercentage,
  type PolicySettings,
  type SubjectWithStats,
} from "@/lib/attendance-math";
import type { Semester, ThemeMode } from "@/lib/repository";
import { apiJson, readAndParseBackupFile } from "@/lib/client-utils";
import { AttendanceProgressBar, MarginBadge } from "./StatusWidgets";
import { useToast } from "./ToastProvider";

interface PreviewSubjectSeed {
  id: number;
  courseCode: string;
  courseName: string;
  present: number;
  absent: number;
}

const INITIAL_PREVIEW_SUBJECTS: PreviewSubjectSeed[] = [
  {
    id: 1,
    courseCode: "CS24205",
    courseName: "Computer Organization",
    present: 11,
    absent: 2,
  },
  {
    id: 2,
    courseCode: "MA24201",
    courseName: "Discrete Mathematics",
    present: 17,
    absent: 6,
  },
];

const PREVIEW_POLICY: PolicySettings = {
  minPercentage: 75,
  targetPercentage: 80,
  includeOdMl: false,
};

const PROOF_ITEMS = [
  {
    title: "Exact Safe-to-Miss & Recovery Math",
    body: "Custom min %, target buffer, OD/ML toggle, and ×2/×3 lab session weights.",
  },
  {
    title: "1-Tap Class Timetable Share",
    body: "Set up your section's subjects and weekly timetable once - classmates import in 1 tap with zero personal counts.",
  },
  {
    title: "Works Offline, Zero Login",
    body: "Installable desktop & mobile app with on-device storage, instant JSON/CSV backups, and WhatsApp share.",
  },
];

function InteractiveLedgerPreview() {
  const [rows, setRows] = useState<PreviewSubjectSeed[]>(
    INITIAL_PREVIEW_SUBJECTS
  );
  const [dirty, setDirty] = useState(false);

  const computedSubjects: SubjectWithStats[] = useMemo(() => {
    return rows.map((row) => {
      const base = {
        id: row.id,
        semesterId: 1,
        courseCode: row.courseCode,
        courseName: row.courseName,
        facultyName: "",
        plannedSessions: null,
        excludeFromOverall: false,
        openingPresent: row.present,
        openingAbsent: row.absent,
        openingOdMl: 0,
        openingNotEntered: 0,
        createdAt: "",
      };
      return {
        ...base,
        stats: computeSubjectStats(
          base,
          { present: 0, absent: 0, odMl: 0, notEntered: 0, cancelled: 0 },
          PREVIEW_POLICY
        ),
      };
    });
  }, [rows]);

  const overall = useMemo(
    () => computeSemesterStats(computedSubjects, PREVIEW_POLICY),
    [computedSubjects]
  );

  function tapPreview(id: number, kind: "PRESENT" | "ABSENT") {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              present: kind === "PRESENT" ? row.present + 1 : row.present,
              absent: kind === "ABSENT" ? row.absent + 1 : row.absent,
            }
          : row
      )
    );
    setDirty(true);
  }

  function resetPreview() {
    setRows(INITIAL_PREVIEW_SUBJECTS);
    setDirty(false);
  }

  const overallPctColor =
    overall.margin.band === "danger"
      ? "text-[var(--danger-ink)]"
      : overall.margin.band === "warning"
      ? "text-[var(--warn-ink)]"
      : "text-[var(--safe-ink)]";

  return (
    <div className="space-y-4">
      {/* Live App Frame */}
      <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[var(--ink)]">
              Sem 4 · 2026–27
            </span>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
              Interactive preview · tap +P / +A
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {dirty && (
              <button
                type="button"
                onClick={resetPreview}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] active:scale-[0.97]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                Reset
              </button>
            )}
            <span
              className={`font-mono text-sm font-bold tabular-nums ${overallPctColor}`}
            >
              {formatPercentage(overall.activePercentage)}
            </span>
          </div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {computedSubjects.map((sub) => {
            const st = sub.stats;
            const pctColor =
              st.margin.band === "danger"
                ? "text-[var(--danger-ink)]"
                : st.margin.band === "warning"
                ? "text-[var(--warn-ink)]"
                : "text-[var(--safe-ink)]";

            return (
              <div key={sub.id} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink)]">
                      {sub.courseCode}
                    </span>
                    <div className="mt-1.5 text-sm font-semibold text-[var(--ink)]">
                      {sub.courseName}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div
                      className={`font-mono text-xl font-bold tabular-nums ${pctColor}`}
                    >
                      {formatPercentage(st.activePercentage)}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {st.present} P · {st.absent} A / {st.totalHeld}
                    </div>
                  </div>
                </div>

                <AttendanceProgressBar
                  percentage={st.activePercentage}
                  band={st.margin.band}
                  minPercentage={PREVIEW_POLICY.minPercentage}
                  targetPercentage={PREVIEW_POLICY.targetPercentage}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <MarginBadge
                    margin={st.margin}
                    minPercentage={PREVIEW_POLICY.minPercentage}
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => tapPreview(sub.id, "PRESENT")}
                      aria-label={`Simulate +1 Present for ${sub.courseCode}`}
                      className="inline-flex h-11 min-w-[48px] items-center justify-center rounded-lg border border-[var(--safe-border)] bg-[var(--safe-bg)] px-3 font-mono text-xs font-semibold text-[var(--safe-ink)] transition-transform hover:opacity-90 active:scale-[0.96] sm:h-8 sm:min-w-[40px] sm:px-2.5"
                    >
                      +P
                    </button>
                    <button
                      type="button"
                      onClick={() => tapPreview(sub.id, "ABSENT")}
                      aria-label={`Simulate +1 Absent for ${sub.courseCode}`}
                      className="inline-flex h-11 min-w-[48px] items-center justify-center rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 font-mono text-xs font-semibold text-[var(--danger-ink)] transition-transform hover:opacity-90 active:scale-[0.96] sm:h-8 sm:min-w-[40px] sm:px-2.5"
                    >
                      +A
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3-Item Hairline Proof Strip */}
      <div className="grid grid-cols-1 divide-y divide-[var(--border)] border-y border-[var(--border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {PROOF_ITEMS.map((item) => (
          <div key={item.title} className="py-3 sm:px-3.5 sm:first:pl-0 sm:last:pr-0">
            <h2 className="text-xs font-semibold text-[var(--ink)]">
              {item.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {item.body}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OnboardingView({
  onDone,
  standalone = false,
  theme = "light",
  onThemeToggle,
}: {
  onDone: () => void;
  standalone?: boolean;
  theme?: ThemeMode;
  onThemeToggle?: () => void;
}) {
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
      setError(
        err instanceof Error ? err.message : "Failed to create semester"
      );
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

  const startFormCard = (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs sm:p-6">
      {!standalone && (
        <>
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <BookOpen className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-2xl">
            Create your first semester
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
            Track every subject&apos;s attendance and see how many classes you
            can safely miss or must attend. Everything stays saved locally on
            your device.
          </p>
        </>
      )}

      <form
        onSubmit={handleCreate}
        className={standalone ? "space-y-3.5" : "mt-6 space-y-4"}
      >
        <div>
          <label
            htmlFor="onboard-sem-name"
            className="mb-1.5 block text-xs font-semibold text-[var(--ink)] sm:text-sm sm:font-medium"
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
            className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30 sm:h-10"
          />
        </div>

        <div>
          <label
            htmlFor="onboard-sem-year"
            className="mb-1.5 block text-xs font-semibold text-[var(--ink)] sm:text-sm sm:font-medium"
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
            className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30 sm:h-10"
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
          className="h-11 w-full rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 sm:h-10"
        >
          {submitting
            ? "Starting semester..."
            : standalone
            ? "Start Tracking"
            : "Start Semester"}
        </button>
      </form>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3.5">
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
          className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] active:scale-[0.98] disabled:opacity-60 sm:h-9"
        >
          <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
          {restoring ? "Restoring..." : "Restore JSON backup"}
        </button>
      </div>
    </div>
  );

  if (!standalone) {
    return (
      <div className="mx-auto flex max-w-lg flex-col justify-center py-8 sm:py-14">
        {startFormCard}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--accent)] focus:px-3.5 focus:py-2 focus:text-xs font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Minimal 56px Top Bar */}
      <header className="sticky top-0 z-20 h-[calc(3.5rem+env(safe-area-inset-top,0px))] border-b border-[var(--border)] bg-[var(--bg)]/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white">
              <CalendarCheck2 className="h-4 w-4" strokeWidth={2} />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-bold tracking-tight text-[var(--ink)]">
                BunkBudget
              </span>
              <span className="hidden text-xs text-[var(--ink-muted)] sm:inline">
                Attendance Tracker
              </span>
            </div>
          </div>

          {onThemeToggle && (
            <button
              type="button"
              onClick={onThemeToggle}
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              title={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:h-9 sm:w-9"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>
          )}
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl px-4 py-8 focus:outline-none sm:px-6 lg:py-12"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
          <div className="taste-enter space-y-5 lg:col-span-5">
            <div>
              <h1 className="text-3xl font-bold leading-[1.12] tracking-[-0.025em] text-[var(--ink)] sm:text-4xl">
                Know exactly how many classes you can skip.
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
                Custom attendance rules, dated proof logs, and an installable
                offline app for phone &amp; laptop - zero login, saved
                privately on your device.
              </p>
            </div>

            {startFormCard}
          </div>

          <div className="taste-enter lg:col-span-7">
            <InteractiveLedgerPreview />
          </div>
        </div>
      </main>
    </div>
  );
}
