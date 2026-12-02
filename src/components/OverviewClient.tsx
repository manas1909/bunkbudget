"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { MotionConfig } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  formatPercentage,
  type AttendanceStatus,
  type SubjectWithStats,
} from "@/lib/attendance-math";
import type {
  AppSettings,
  AttendanceLog,
  WorkspaceState,
} from "@/lib/repository";
import { applyWorkspaceSubjectDelta } from "@/lib/optimistic";
import { apiJson, getLocalTodayDate } from "@/lib/client-utils";
import { AppShell } from "./AppShell";
import { ErpImportDialog } from "./ErpImportDialog";
import { OnboardingView } from "./OnboardingView";
import { AttendanceProgressBar, MarginBadge } from "./StatusWidgets";
import { SubjectFormDialog } from "./SubjectFormDialog";
import { QuickLogDialog } from "./QuickLogDialog";
import { SelectField } from "./SelectField";
import { ToastProvider, useToast } from "./ToastProvider";

type OverviewFilter = "ALL" | "SAFE" | "ON_EDGE" | "AT_RISK" | "PENDING_NE";
type OverviewSort = "DEFAULT" | "LOWEST_PCT" | "SAFE_SKIPS" | "CODE";

function OverviewBody({
  state,
  setState,
  refreshState,
}: {
  state: WorkspaceState;
  setState: React.Dispatch<React.SetStateAction<WorkspaceState>>;
  refreshState: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [erpModalOpen, setErpModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectWithStats | null>(
    null
  );
  const [quickLogSubject, setQuickLogSubject] =
    useState<SubjectWithStats | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [filter, setFilter] = useState<OverviewFilter>("ALL");
  const [sortBy, setSortBy] = useState<OverviewSort>("DEFAULT");
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (openMenuId === null) return;
    function handleOutside(e: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [openMenuId]);

  const subjects = state.subjects;

  const { safeCount, onEdgeCount, atRiskCount, pendingNeCount } = useMemo(() => {
    let safe = 0;
    let onEdge = 0;
    let atRisk = 0;
    let pendingNe = 0;
    for (const s of subjects) {
      if (s.stats.notEntered > 0) pendingNe += 1;
      if (s.excludeFromOverall) continue;
      if (s.stats.margin.band === "safe") safe += 1;
      else if (s.stats.margin.band === "warning") onEdge += 1;
      else if (s.stats.margin.band === "danger") atRisk += 1;
    }
    return {
      safeCount: safe,
      onEdgeCount: onEdge,
      atRiskCount: atRisk,
      pendingNeCount: pendingNe,
    };
  }, [subjects]);

  const activeFilter: OverviewFilter =
    (filter === "SAFE" && safeCount === 0) ||
    (filter === "ON_EDGE" && onEdgeCount === 0) ||
    (filter === "AT_RISK" && atRiskCount === 0) ||
    (filter === "PENDING_NE" && pendingNeCount === 0)
      ? "ALL"
      : filter;

  const visibleSubjects = useMemo(() => {
    let list = subjects;
    if (activeFilter === "SAFE") {
      list = subjects.filter(
        (s) => !s.excludeFromOverall && s.stats.margin.band === "safe"
      );
    } else if (activeFilter === "ON_EDGE") {
      list = subjects.filter(
        (s) => !s.excludeFromOverall && s.stats.margin.band === "warning"
      );
    } else if (activeFilter === "AT_RISK") {
      list = subjects.filter(
        (s) => !s.excludeFromOverall && s.stats.margin.band === "danger"
      );
    } else if (activeFilter === "PENDING_NE") {
      list = subjects.filter((s) => s.stats.notEntered > 0);
    }

    if (sortBy === "DEFAULT") return list;

    return [...list].sort((a, b) => {
      if (sortBy === "LOWEST_PCT") {
        const pa = a.stats.activePercentage;
        const pb = b.stats.activePercentage;
        if (pa === null && pb === null) return 0;
        if (pa === null) return 1;
        if (pb === null) return -1;
        return pa - pb;
      }
      if (sortBy === "SAFE_SKIPS") {
        const diff = b.stats.margin.safeToMiss - a.stats.margin.safeToMiss;
        if (diff !== 0) return diff;
        return (
          (b.stats.activePercentage ?? -1) - (a.stats.activePercentage ?? -1)
        );
      }
      return a.courseCode.localeCompare(b.courseCode);
    });
  }, [subjects, activeFilter, sortBy]);

  if (!state.activeSemester) {
    return <OnboardingView onDone={refreshState} />;
  }

  const { settings, activeSemester, overallStats } = state;

  async function handleQuickTap(
    subject: SubjectWithStats,
    status: Extract<AttendanceStatus, "PRESENT" | "ABSENT">
  ) {
    const delta = status === "PRESENT" ? { present: 1 } : { absent: 1 };
    const undoDelta = status === "PRESENT" ? { present: -1 } : { absent: -1 };
    const snapshot = state;

    setState((prev) => applyWorkspaceSubjectDelta(prev, subject.id, delta));

    try {
      const created = await apiJson<AttendanceLog>("/api/logs", {
        method: "POST",
        body: JSON.stringify({
          subjectId: subject.id,
          logDate: getLocalTodayDate(),
          status,
          sessionCount: 1,
        }),
      });
      const label = status === "PRESENT" ? "Present" : "Absent";
      showToast(`Logged ${label} for ${subject.courseCode}`, "success", {
        label: "Undo",
        onClick: async () => {
          setState((prev) =>
            applyWorkspaceSubjectDelta(prev, subject.id, undoDelta)
          );
          try {
            await apiJson(`/api/logs/${created.id}`, { method: "DELETE" });
            await refreshState();
            showToast(`Undid ${label} for ${subject.courseCode}`);
          } catch {
            await refreshState();
            showToast("Could not undo entry", "error");
          }
        },
      });
    } catch (err) {
      setState(snapshot);
      showToast(
        err instanceof Error ? err.message : "Failed to log class",
        "error"
      );
    }
  }

  async function handleDeleteSubject(subject: SubjectWithStats) {
    setDeletingId(subject.id);
    try {
      await apiJson(`/api/subjects/${subject.id}`, { method: "DELETE" });
      setConfirmDeleteId(null);
      setOpenMenuId(null);
      showToast(`Removed ${subject.courseCode}`);
      await refreshState();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to remove subject",
        "error"
      );
    } finally {
      setDeletingId(null);
    }
  }

  // Subject-wise eligibility determines the overall dashboard health state
  const heldCount = overallStats.heldSubjectCount;
  const overallBand =
    heldCount === 0
      ? "no_data"
      : overallStats.atRiskCount > 0 || overallStats.margin.band === "danger"
      ? "danger"
      : overallStats.borderlineSubjectCount > 0 ||
        overallStats.margin.band === "warning"
      ? "warning"
      : "safe";

  const overallColor =
    overallBand === "danger"
      ? "text-[var(--danger-ink)]"
      : overallBand === "warning"
      ? "text-[var(--warn-ink)]"
      : overallBand === "safe"
      ? "text-[var(--safe-ink)]"
      : "text-[var(--ink)]";

  const edgeSubLabel =
    settings.targetPercentage > settings.minPercentage
      ? `${settings.minPercentage}–${settings.targetPercentage - 1}%`
      : "0 margin";

  function toggleFilterTile(target: "SAFE" | "ON_EDGE" | "AT_RISK") {
    setFilter((cur) => (cur === target ? "ALL" : target));
  }

  return (
    <div className="space-y-6">
      {/* Semester Overall Dashboard */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
        <div className="flex flex-col gap-3.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-2xl">
              {activeSemester.name}
              {activeSemester.academicYear ? (
                <span className="whitespace-nowrap">
                  {" "}
                  · {activeSemester.academicYear}
                </span>
              ) : null}
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              <span className="font-mono font-medium tabular-nums text-[var(--ink)]">
                {overallStats.countedSubjectCount}
              </span>{" "}
              {overallStats.countedSubjectCount === 1 ? "subject" : "subjects"}{" "}
              tracked
              {overallStats.excludedSubjectCount > 0 && (
                <span className="text-[var(--ink-muted)]">
                  {" "}
                  · {overallStats.excludedSubjectCount} excluded
                </span>
              )}
              {settings.includeOdMl && (
                <span className="text-[var(--accent-ink)]"> · + OD/ML</span>
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:flex-wrap sm:items-center">
            <Link
              href="/today"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.98] sm:h-9"
            >
              <CalendarCheck2
                className="h-4 w-4 shrink-0 text-[var(--accent)]"
                strokeWidth={1.75}
              />
              <span>Mark Today</span>
            </Link>
            <button
              type="button"
              onClick={() => setErpModalOpen(true)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.98] sm:h-9"
            >
              <ClipboardPaste
                className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]"
                strokeWidth={1.75}
              />
              <span>Paste from ERP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingSubject(null);
                setSubjectModalOpen(true);
              }}
              className="col-span-2 inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98] sm:col-span-1 sm:h-9"
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span>Add Subject</span>
            </button>
          </div>
        </div>

        {/* Aggregate % + Subject-Wise Health Breakdown */}
        <div className="mt-5 grid grid-cols-1 gap-5 border-t border-[var(--border)] pt-5 md:grid-cols-12 md:items-center">
          <div className="md:col-span-5">
            <div className="flex items-baseline gap-3">
              <span
                className={`font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${overallColor}`}
              >
                {formatPercentage(overallStats.activePercentage)}
              </span>
              <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                {settings.includeOdMl
                  ? `${overallStats.present + overallStats.odMl}/${
                      overallStats.totalHeld
                    } held`
                  : `${overallStats.present}/${overallStats.totalHeld} held`}
              </span>
            </div>

            <div className="mt-2.5">
              <AttendanceProgressBar
                percentage={overallStats.activePercentage}
                band={overallBand}
                minPercentage={settings.minPercentage}
                targetPercentage={settings.targetPercentage}
              />
            </div>

            <div className="mt-3">
              {heldCount === 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--neutral-border)] bg-[var(--neutral-bg)] px-2.5 py-1 text-xs font-medium text-[var(--neutral-ink)]">
                  <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  No classes held yet
                </span>
              ) : overallStats.atRiskCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--danger-ink)] tabular-nums">
                  <ShieldAlert
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.75}
                  />
                  {overallStats.atRiskCount} below {settings.minPercentage}% (exam risk)
                </span>
              ) : overallStats.borderlineSubjectCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--warn-border)] bg-[var(--warn-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--warn-ink)] tabular-nums">
                  <AlertTriangle
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.75}
                  />
                  All {heldCount} ≥ {settings.minPercentage}% ·{" "}
                  {overallStats.borderlineSubjectCount} on edge
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--safe-border)] bg-[var(--safe-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--safe-ink)] tabular-nums">
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.75}
                  />
                  All {heldCount} {heldCount === 1 ? "subject" : "subjects"}{" "}
                  eligible (≥ {settings.minPercentage}%)
                </span>
              )}
            </div>
          </div>

          {/* 3 Clickable Subject-Health Segments (hairline strip, zero nested borders) */}
          <div className="grid grid-cols-3 divide-x divide-[var(--border)] overflow-hidden rounded-lg bg-[var(--surface-subtle)]/55 md:col-span-7">
            <button
              type="button"
              disabled={safeCount === 0}
              onClick={() => toggleFilterTile("SAFE")}
              aria-pressed={activeFilter === "SAFE"}
              className={`px-3 py-3 text-left transition-colors active:scale-[0.99] disabled:cursor-default disabled:active:scale-100 sm:px-4 ${
                activeFilter === "SAFE"
                  ? "bg-[var(--safe-bg)] shadow-[inset_0_-2px_0_var(--safe-bar)]"
                  : safeCount > 0
                  ? "hover:bg-[var(--safe-bg)]/70"
                  : ""
              }`}
            >
              <div className="text-xs font-medium text-[var(--ink-secondary)]">
                Safe
              </div>
              <div
                className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                  safeCount > 0 ? "text-[var(--safe-ink)]" : "text-[var(--ink)]"
                }`}
              >
                {safeCount}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                ≥ {settings.targetPercentage}%
              </div>
            </button>

            <button
              type="button"
              disabled={onEdgeCount === 0}
              onClick={() => toggleFilterTile("ON_EDGE")}
              aria-pressed={activeFilter === "ON_EDGE"}
              className={`px-3 py-3 text-left transition-colors active:scale-[0.99] disabled:cursor-default disabled:active:scale-100 sm:px-4 ${
                activeFilter === "ON_EDGE"
                  ? "bg-[var(--warn-bg)] shadow-[inset_0_-2px_0_var(--warn-bar)]"
                  : onEdgeCount > 0
                  ? "hover:bg-[var(--warn-bg)]/70"
                  : ""
              }`}
            >
              <div className="text-xs font-medium text-[var(--ink-secondary)]">
                On Edge
              </div>
              <div
                className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                  onEdgeCount > 0
                    ? "text-[var(--warn-ink)]"
                    : "text-[var(--ink)]"
                }`}
              >
                {onEdgeCount}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                {edgeSubLabel}
              </div>
            </button>

            <button
              type="button"
              disabled={atRiskCount === 0}
              onClick={() => toggleFilterTile("AT_RISK")}
              aria-pressed={activeFilter === "AT_RISK"}
              className={`px-3 py-3 text-left transition-colors active:scale-[0.99] disabled:cursor-default disabled:active:scale-100 sm:px-4 ${
                activeFilter === "AT_RISK"
                  ? "bg-[var(--danger-bg)] shadow-[inset_0_-2px_0_var(--danger-bar)]"
                  : atRiskCount > 0
                  ? "hover:bg-[var(--danger-bg)]/70"
                  : ""
              }`}
            >
              <div className="text-xs font-medium text-[var(--ink-secondary)]">
                Below {settings.minPercentage}%
              </div>
              <div
                className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                  atRiskCount > 0
                    ? "text-[var(--danger-ink)]"
                    : "text-[var(--ink)]"
                }`}
              >
                {atRiskCount}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                Exam risk
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Subjects Ledger */}
      <section aria-label="Subjects">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Subjects
            </h2>

            {(atRiskCount > 0 ||
              onEdgeCount > 0 ||
              pendingNeCount > 0 ||
              activeFilter !== "ALL") && (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                <button
                  type="button"
                  onClick={() => setFilter("ALL")}
                  className={`min-h-[44px] shrink-0 rounded-md border px-3 py-1 text-xs font-medium transition-colors sm:min-h-[32px] sm:px-2.5 ${
                    activeFilter === "ALL"
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  All ({subjects.length})
                </button>
                {atRiskCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter("AT_RISK")}
                    className={`min-h-[44px] shrink-0 rounded-md border px-3 py-1 text-xs font-medium transition-colors sm:min-h-[32px] sm:px-2.5 ${
                      activeFilter === "AT_RISK"
                        ? "border-[var(--danger-border)] bg-[var(--danger-bg)] font-semibold text-[var(--danger-ink)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    At Risk ({atRiskCount})
                  </button>
                )}
                {onEdgeCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter("ON_EDGE")}
                    className={`min-h-[44px] shrink-0 rounded-md border px-3 py-1 text-xs font-medium transition-colors sm:min-h-[32px] sm:px-2.5 ${
                      activeFilter === "ON_EDGE"
                        ? "border-[var(--warn-border)] bg-[var(--warn-bg)] font-semibold text-[var(--warn-ink)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    On Edge ({onEdgeCount})
                  </button>
                )}
                {safeCount > 0 && activeFilter === "SAFE" && (
                  <button
                    type="button"
                    onClick={() => setFilter("SAFE")}
                    className="min-h-[44px] shrink-0 rounded-md border border-[var(--safe-border)] bg-[var(--safe-bg)] px-3 py-1 text-xs font-semibold text-[var(--safe-ink)] sm:min-h-[32px] sm:px-2.5"
                  >
                    Safe ({safeCount})
                  </button>
                )}
                {pendingNeCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter("PENDING_NE")}
                    className={`min-h-[44px] shrink-0 rounded-md border px-3 py-1 text-xs font-medium transition-colors sm:min-h-[32px] sm:px-2.5 ${
                      activeFilter === "PENDING_NE"
                        ? "border-[var(--border-strong)] bg-[var(--surface-subtle)] font-semibold text-[var(--ink)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    Pending NE ({pendingNeCount})
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <span className="text-xs text-[var(--ink-muted)]">
              Min {settings.minPercentage}% · Target {settings.targetPercentage}%
            </span>
            {subjects.length > 1 && (
              <SelectField
                aria-label="Sort subjects"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as OverviewSort)}
                wrapperClassName="w-40"
                className="h-9 text-xs font-medium sm:h-8"
              >
                <option value="DEFAULT">Sort: Default</option>
                <option value="LOWEST_PCT">Lowest % first</option>
                <option value="SAFE_SKIPS">Most safe skips</option>
                <option value="CODE">Course code (A-Z)</option>
              </SelectField>
            )}
          </div>
        </div>

        {subjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center sm:p-8">
            <h3 className="text-base font-semibold text-[var(--ink)]">
              No subjects in {activeSemester.name} yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-secondary)]">
              Add your subjects one by one (with optional Opening Balances),
              import a classmate&apos;s Timetable Link, or paste rows from BIT
              Mesra ERP.
            </p>
            <div className="mt-4 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => setErpModalOpen(true)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)] active:scale-[0.98] sm:h-9"
              >
                <ClipboardPaste
                  className="h-4 w-4 text-[var(--accent)]"
                  strokeWidth={1.75}
                />
                Paste from ERP
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingSubject(null);
                  setSubjectModalOpen(true);
                }}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] active:scale-[0.98] sm:h-9"
              >
                <Plus className="h-4 w-4" strokeWidth={2} />
                Add First Subject
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {visibleSubjects.map((subject, idx) => {
              const st = subject.stats;
              const pctColor =
                st.margin.band === "danger"
                  ? "text-[var(--danger-ink)]"
                  : st.margin.band === "warning"
                  ? "text-[var(--warn-ink)]"
                  : st.margin.band === "safe"
                  ? "text-[var(--safe-ink)]"
                  : "text-[var(--ink-muted)]";

              const isFirst = idx === 0;
              const isLast = idx === visibleSubjects.length - 1;
              const menuOpen = openMenuId === subject.id;

              return (
                <div
                  key={subject.id}
                  className={`flex flex-col gap-3 p-4 transition-colors hover:bg-[var(--surface-subtle)]/40 sm:gap-2.5 sm:p-4 ${
                    isFirst ? "rounded-t-xl" : ""
                  } ${isLast ? "rounded-b-xl" : ""}`}
                >
                  {/* Top zone */}
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 sm:justify-start">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--ink)]">
                            {subject.courseCode}
                          </span>
                          {subject.excludeFromOverall && (
                            <span className="rounded-md border border-[var(--neutral-border)] bg-[var(--neutral-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--neutral-ink)]">
                              Excluded
                            </span>
                          )}
                        </div>
                        <span
                          className={`font-mono text-xl font-bold tabular-nums sm:hidden ${pctColor}`}
                        >
                          {formatPercentage(st.activePercentage)}
                        </span>
                      </div>

                      <Link
                        href={`/subject?id=${subject.id}`}
                        className="group mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-[var(--ink)] transition-colors hover:text-[var(--accent)] sm:mt-1 sm:text-base"
                      >
                        <span>{subject.courseName}</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
                          strokeWidth={1.75}
                        />
                      </Link>

                      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
                        {subject.facultyName ? (
                          <p className="text-xs text-[var(--ink-muted)]">
                            {subject.facultyName}
                          </p>
                        ) : (
                          <span />
                        )}
                        <span className="font-mono text-xs text-[var(--ink-secondary)] tabular-nums sm:hidden">
                          {st.present} P · {st.absent} A
                          {st.odMl > 0 ? ` · ${st.odMl} OD` : ""} /{" "}
                          {st.totalHeld}
                        </span>
                      </div>
                    </div>

                    <div className="hidden shrink-0 flex-col items-end gap-0.5 sm:flex">
                      <span
                        className={`font-mono text-2xl font-bold tabular-nums ${pctColor}`}
                      >
                        {formatPercentage(st.activePercentage)}
                      </span>
                      <span className="font-mono text-xs text-[var(--ink-secondary)] tabular-nums">
                        {st.present} P · {st.absent} A
                        {st.odMl > 0 ? ` · ${st.odMl} OD` : ""} / {st.totalHeld}
                      </span>
                    </div>
                  </div>

                  <AttendanceProgressBar
                    percentage={st.activePercentage}
                    band={st.margin.band}
                    minPercentage={settings.minPercentage}
                    targetPercentage={settings.targetPercentage}
                  />

                  {/* Bottom zone: per-subject MarginBadge + actions */}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <MarginBadge
                        margin={st.margin}
                        minPercentage={settings.minPercentage}
                      />
                      {st.notEntered > 0 && (
                        <Link
                          href={`/subject?id=${subject.id}&status=NOT_ENTERED`}
                          className="inline-flex items-center rounded-md border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2 py-1 font-mono text-xs font-medium text-[var(--ink-secondary)] tabular-nums hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
                        >
                          {st.notEntered} Not Entered
                        </Link>
                      )}
                    </div>

                    {/* Tablet & Desktop inline action bar */}
                    <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                      <button
                        type="button"
                        onClick={() => handleQuickTap(subject, "PRESENT")}
                        title={`Mark 1 Present today for ${subject.courseCode}`}
                        className="inline-flex h-8 items-center rounded-lg border border-[var(--safe-border)] bg-[var(--safe-bg)] px-2.5 font-mono text-xs font-semibold text-[var(--safe-ink)] transition-transform hover:opacity-90 active:scale-[0.96]"
                      >
                        +P
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickTap(subject, "ABSENT")}
                        title={`Mark 1 Absent today for ${subject.courseCode}`}
                        className="inline-flex h-8 items-center rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 font-mono text-xs font-semibold text-[var(--danger-ink)] transition-transform hover:opacity-90 active:scale-[0.96]"
                      >
                        +A
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuickLogSubject(subject)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
                      >
                        <FileText
                          className="h-3.5 w-3.5 text-[var(--ink-secondary)]"
                          strokeWidth={1.75}
                        />
                        Log
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubject(subject);
                          setSubjectModalOpen(true);
                        }}
                        aria-label={`Edit ${subject.courseCode}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>

                      {confirmDeleteId === subject.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === subject.id}
                            onClick={() => handleDeleteSubject(subject)}
                            className="h-8 rounded-lg bg-[var(--danger-bar)] px-2.5 text-xs font-semibold text-white hover:opacity-90"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-8 rounded-lg border border-[var(--border)] px-2 text-xs text-[var(--ink-secondary)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(subject.id)}
                          aria-label={`Delete ${subject.courseCode}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>

                    {/* Mobile dedicated touch toolbar */}
                    <div
                      ref={menuOpen ? menuContainerRef : undefined}
                      className="relative flex items-center gap-2 pt-0.5 sm:hidden"
                    >
                      <button
                        type="button"
                        onClick={() => handleQuickTap(subject, "PRESENT")}
                        aria-label={`Mark 1 Present for ${subject.courseCode}`}
                        className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-[var(--safe-border)] bg-[var(--safe-bg)] font-mono text-sm font-semibold text-[var(--safe-ink)] active:scale-[0.97]"
                      >
                        +P
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickTap(subject, "ABSENT")}
                        aria-label={`Mark 1 Absent for ${subject.courseCode}`}
                        className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] font-mono text-sm font-semibold text-[var(--danger-ink)] active:scale-[0.97]"
                      >
                        +A
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickLogSubject(subject)}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink)] active:scale-[0.97]"
                      >
                        <FileText
                          className="h-3.5 w-3.5 text-[var(--ink-secondary)]"
                          strokeWidth={1.75}
                        />
                        Log
                      </button>
                      <button
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        aria-label={`More actions for ${subject.courseCode}`}
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setOpenMenuId(menuOpen ? null : subject.id);
                        }}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] active:scale-[0.96]"
                      >
                        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                      </button>

                      {menuOpen && (
                        <div
                          role="menu"
                          className={`absolute right-0 z-30 w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl ${
                            isLast && visibleSubjects.length > 1
                              ? "bottom-full mb-1.5"
                              : "top-full mt-1.5"
                          }`}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setEditingSubject(subject);
                              setSubjectModalOpen(true);
                            }}
                            className="flex h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                          >
                            <Pencil
                              className="h-3.5 w-3.5 text-[var(--ink-secondary)]"
                              strokeWidth={1.75}
                            />
                            Edit Subject
                          </button>

                          {confirmDeleteId === subject.id ? (
                            <div className="mt-1 space-y-1 border-t border-[var(--border)] pt-1.5">
                              <button
                                type="button"
                                disabled={deletingId === subject.id}
                                onClick={() => handleDeleteSubject(subject)}
                                className="flex h-11 w-full items-center justify-center rounded-lg bg-[var(--danger-bar)] text-xs font-semibold text-white"
                              >
                                {deletingId === subject.id
                                  ? "Deleting..."
                                  : "Confirm Delete"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="flex h-11 w-full items-center justify-center rounded-lg border border-[var(--border)] text-xs text-[var(--ink-secondary)]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => setConfirmDeleteId(subject.id)}
                              className="flex h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left text-xs font-medium text-[var(--danger-ink)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Delete Subject
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <SubjectFormDialog
        open={subjectModalOpen}
        semesterId={activeSemester.id}
        editingSubject={editingSubject}
        onClose={() => {
          setSubjectModalOpen(false);
          setEditingSubject(null);
        }}
        onSaved={refreshState}
      />

      <ErpImportDialog
        open={erpModalOpen}
        semesterId={activeSemester.id}
        existingCourseCodes={subjects.map((s) => s.courseCode)}
        onClose={() => setErpModalOpen(false)}
        onImported={refreshState}
      />

      {quickLogSubject && (
        <QuickLogDialog
          open={true}
          subjectId={quickLogSubject.id}
          subjectTitle={`${quickLogSubject.courseCode} · ${quickLogSubject.courseName}`}
          onClose={() => setQuickLogSubject(null)}
          onSaved={refreshState}
        />
      )}
    </div>
  );
}

export function OverviewClient({
  initialState,
}: {
  initialState: WorkspaceState;
}) {
  const [state, setState] = useState<WorkspaceState>(initialState);

  useEffect(() => {
    setState(initialState);
  }, [initialState]);

  async function refreshState() {
    const fresh = await apiJson<WorkspaceState>("/api/state");
    setState(fresh);
  }

  async function handleStandaloneThemeToggle() {
    const nextTheme = state.settings.theme === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    document.documentElement.style.colorScheme = nextTheme;
    try {
      const updated = await apiJson<AppSettings>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ theme: nextTheme }),
      });
      setState((prev) => ({ ...prev, settings: updated }));
    } catch {
      document.documentElement.classList.toggle(
        "dark",
        state.settings.theme === "dark"
      );
      document.documentElement.style.colorScheme = state.settings.theme;
    }
  }

  if (!state.activeSemester) {
    return (
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <OnboardingView
            standalone
            theme={state.settings.theme}
            onThemeToggle={() => void handleStandaloneThemeToggle()}
            onDone={refreshState}
          />
        </ToastProvider>
      </MotionConfig>
    );
  }

  const showOdMlToggle =
    state.overallStats.odMl > 0 || state.subjects.some((s) => s.stats.odMl > 0);

  return (
    <AppShell
      settings={state.settings}
      semesters={state.semesters}
      activeSemester={state.activeSemester}
      todayUnloggedCount={state.todayUnloggedCount}
      showOdMlToggle={showOdMlToggle}
      onSettingsChange={(nextSettings) => {
        setState((prev) => ({ ...prev, settings: nextSettings }));
      }}
      onRefresh={refreshState}
    >
      <OverviewBody
        state={state}
        setState={setState}
        refreshState={refreshState}
      />
    </AppShell>
  );
}
