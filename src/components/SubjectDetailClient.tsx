"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  formatPercentage,
  type AttendanceStatus,
  type SubjectWithStats,
} from "@/lib/attendance-math";
import type { AttendanceLog, WorkspaceState } from "@/lib/repository";
import { applySubjectCountDelta } from "@/lib/optimistic";
import {
  apiJson,
  DAILY_STATUSES,
  formatReadableDate,
  STATUS_META,
} from "@/lib/client-utils";
import { AppShell } from "./AppShell";
import { AttendanceProgressBar, MarginBadge } from "./StatusWidgets";
import { SubjectFormDialog } from "./SubjectFormDialog";
import { QuickLogDialog } from "./QuickLogDialog";
import { useToast } from "./ToastProvider";

function SubjectDetailBody({
  state,
  subject,
  setSubject,
  logs,
  setLogs,
  initialStatusFilter,
  refreshData,
}: {
  state: WorkspaceState;
  subject: SubjectWithStats;
  setSubject: React.Dispatch<React.SetStateAction<SubjectWithStats>>;
  logs: AttendanceLog[];
  setLogs: React.Dispatch<React.SetStateAction<AttendanceLog[]>>;
  initialStatusFilter: AttendanceStatus | "ALL";
  refreshData: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<AttendanceStatus | "ALL">(
    initialStatusFilter
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [editSubjectOpen, setEditSubjectOpen] = useState(false);
  const [logDialogOpen, setLogDialogOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<AttendanceLog | null>(null);

  const { statusCounts, totalLogSessions } = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = {
      PRESENT: 0,
      ABSENT: 0,
      OD_ML: 0,
      NOT_ENTERED: 0,
      CANCELLED: 0,
    };
    let total = 0;
    for (const log of logs) {
      const n = log.sessionCount ?? 1;
      counts[log.status] += n;
      total += n;
    }
    return { statusCounts: counts, totalLogSessions: total };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (statusFilter !== "ALL" && log.status !== statusFilter) return false;
      if (!q) return true;
      return (
        log.logDate.toLowerCase().includes(q) ||
        formatReadableDate(log.logDate).toLowerCase().includes(q) ||
        log.note.toLowerCase().includes(q) ||
        log.slotLabel.toLowerCase().includes(q)
      );
    });
  }, [logs, statusFilter, searchQuery]);

  async function handleResolveLog(
    log: AttendanceLog,
    targetStatus: Extract<AttendanceStatus, "PRESENT" | "ABSENT">
  ) {
    const prevLogs = logs;
    const prevSubject = subject;
    const n = log.sessionCount ?? 1;

    // Instant optimistic update
    setLogs((cur) =>
      cur.map((item) =>
        item.id === log.id ? { ...item, status: targetStatus } : item
      )
    );
    setSubject((cur) =>
      applySubjectCountDelta(
        cur,
        {
          notEntered: -n,
          ...(targetStatus === "PRESENT" ? { present: n } : { absent: n }),
        },
        state.settings
      )
    );

    try {
      await apiJson(`/api/logs/${log.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: targetStatus }),
      });
      showToast(`Resolved entry to ${STATUS_META[targetStatus].label}`);
      void refreshData();
    } catch (err) {
      setLogs(prevLogs);
      setSubject(prevSubject);
      showToast(
        err instanceof Error ? err.message : "Failed to resolve entry",
        "error"
      );
    }
  }

  async function handleResolveOpeningNe(
    target: Extract<AttendanceStatus, "PRESENT" | "ABSENT">
  ) {
    if (subject.openingNotEntered <= 0) return;
    const prevSubject = subject;

    // Instant optimistic update
    setSubject((cur) => {
      const updated = applySubjectCountDelta(
        cur,
        {
          notEntered: -1,
          ...(target === "PRESENT" ? { present: 1 } : { absent: 1 }),
        },
        state.settings
      );
      return {
        ...updated,
        openingNotEntered: Math.max(0, cur.openingNotEntered - 1),
        openingPresent:
          target === "PRESENT" ? cur.openingPresent + 1 : cur.openingPresent,
        openingAbsent:
          target === "ABSENT" ? cur.openingAbsent + 1 : cur.openingAbsent,
      };
    });

    try {
      await apiJson(`/api/subjects/${subject.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          openingNotEntered: subject.openingNotEntered - 1,
          ...(target === "PRESENT"
            ? { openingPresent: subject.openingPresent + 1 }
            : { openingAbsent: subject.openingAbsent + 1 }),
        }),
      });
      showToast(
        `Resolved 1 opening Not Entered → ${STATUS_META[target].label}`
      );
      void refreshData();
    } catch (err) {
      setSubject(prevSubject);
      showToast(
        err instanceof Error ? err.message : "Failed to update opening balance",
        "error"
      );
    }
  }

  async function handleDeleteLog(id: number) {
    try {
      await apiJson(`/api/logs/${id}`, { method: "DELETE" });
      showToast("Entry deleted");
      await refreshData();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete entry",
        "error"
      );
    }
  }

  const st = subject.stats;
  const showOdMlTile = st.odMl > 0 || state.settings.includeOdMl;
  const showNotEnteredTile = st.notEntered > 0;
  const tileCount = 2 + (showOdMlTile ? 1 : 0) + (showNotEnteredTile ? 1 : 0);
  const tileGridClass =
    tileCount === 4
      ? "grid-cols-2 divide-x divide-y sm:grid-cols-4 sm:divide-y-0"
      : tileCount === 3
      ? "grid-cols-3 divide-x"
      : "grid-cols-2 divide-x";

  const visibleFilterStatuses: AttendanceStatus[] =
    statusCounts.NOT_ENTERED > 0 || statusFilter === "NOT_ENTERED"
      ? [...DAILY_STATUSES, "NOT_ENTERED"]
      : DAILY_STATUSES;
  const pctColor =
    st.margin.band === "danger"
      ? "text-[var(--danger-ink)]"
      : st.margin.band === "warning"
      ? "text-[var(--warn-ink)]"
      : st.margin.band === "safe"
      ? "text-[var(--safe-ink)]"
      : "text-[var(--ink)]";

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink)] sm:min-h-[32px]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          Back to Overview
        </Link>
      </div>

      {/* Subject Summary Card */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--ink)]">
                {subject.courseCode}
              </span>
              {subject.excludeFromOverall && (
                <span className="rounded-md border border-[var(--neutral-border)] bg-[var(--neutral-bg)] px-2 py-0.5 text-xs font-medium text-[var(--neutral-ink)]">
                  Excluded from overall
                </span>
              )}
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-[var(--ink)] sm:text-2xl">
              {subject.courseName}
            </h1>
            {subject.facultyName && (
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                Faculty: {subject.facultyName}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
            <button
              type="button"
              onClick={() => setEditSubjectOpen(true)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] active:scale-[0.98] sm:h-9"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              Edit Subject
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingLog(null);
                setLogDialogOpen(true);
              }}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] active:scale-[0.98] sm:h-9"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Log Date
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 border-t border-[var(--border)] pt-5 md:grid-cols-12 md:items-center">
          <div className="md:col-span-5">
            <div className="flex items-baseline gap-3">
              <span
                className={`font-mono text-3xl font-bold tabular-nums ${pctColor}`}
              >
                {formatPercentage(st.activePercentage)}
              </span>
              <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                {state.settings.includeOdMl
                  ? `${st.present + st.odMl}/${st.totalHeld} held`
                  : `${st.present}/${st.totalHeld} held`}
              </span>
            </div>
            <div className="mt-2">
              <AttendanceProgressBar
                percentage={st.activePercentage}
                band={st.margin.band}
                minPercentage={state.settings.minPercentage}
                targetPercentage={state.settings.targetPercentage}
              />
            </div>
            <div className="mt-3">
              <MarginBadge
                margin={st.margin}
                minPercentage={state.settings.minPercentage}
              />
            </div>
          </div>

          <div
            className={`grid divide-[var(--border)] overflow-hidden rounded-lg bg-[var(--surface-subtle)]/55 md:col-span-7 ${tileGridClass}`}
          >
            <div className="px-3.5 py-2.5">
              <div className="text-xs text-[var(--ink-muted)]">Present</div>
              <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--ink)]">
                {st.present}
              </div>
            </div>
            <div className="px-3.5 py-2.5">
              <div className="text-xs text-[var(--ink-muted)]">Absent</div>
              <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--ink)]">
                {st.absent}
              </div>
            </div>
            {showOdMlTile && (
              <div className="px-3.5 py-2.5">
                <div className="text-xs text-[var(--ink-muted)]">OD / ML</div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--ink)]">
                  {st.odMl}
                </div>
              </div>
            )}
            {showNotEnteredTile && (
              <div className="px-3.5 py-2.5">
                <div className="text-xs text-[var(--ink-muted)]">
                  Not Entered
                </div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--ink)]">
                  {st.notEntered}
                </div>
              </div>
            )}
          </div>
        </div>

        {st.hasOpeningBalance && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border)] pt-3.5 text-xs text-[var(--ink-secondary)]">
            <div>
              Opening balance included:{" "}
              <span className="font-mono font-medium text-[var(--ink)] tabular-nums">
                {subject.openingPresent} P · {subject.openingAbsent} A
                {subject.openingOdMl > 0
                  ? ` · ${subject.openingOdMl} OD/ML`
                  : ""}
                {subject.openingNotEntered > 0
                  ? ` · ${subject.openingNotEntered} Not Entered`
                  : ""}
              </span>
            </div>

            {subject.openingNotEntered > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                  Resolve 1 opening NE:
                </span>
                <button
                  type="button"
                  onClick={() => handleResolveOpeningNe("PRESENT")}
                  className="h-11 rounded-md border border-[var(--safe-border)] bg-[var(--safe-bg)] px-3 text-xs font-semibold text-[var(--safe-ink)] hover:opacity-90 active:scale-[0.97] sm:h-7 sm:px-2.5 sm:text-[11px]"
                >
                  Present
                </button>
                <button
                  type="button"
                  onClick={() => handleResolveOpeningNe("ABSENT")}
                  className="h-11 rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 text-xs font-semibold text-[var(--danger-ink)] hover:opacity-90 active:scale-[0.97] sm:h-7 sm:px-2.5 sm:text-[11px]"
                >
                  Absent
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Date Log & Filter Bar */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`h-11 shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors sm:h-8 sm:px-2.5 ${
                statusFilter === "ALL"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
              }`}
            >
              All ({totalLogSessions})
            </button>
            {visibleFilterStatuses.map((stKey) => (
              <button
                key={stKey}
                type="button"
                onClick={() => setStatusFilter(stKey)}
                className={`h-11 shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors sm:h-8 sm:px-2.5 ${
                  statusFilter === stKey
                    ? STATUS_META[stKey].activeBtnStyle
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                }`}
              >
                {STATUS_META[stKey].shortLabel} ({statusCounts[stKey]})
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]"
              strokeWidth={1.75}
            />
            <input
              type="search"
              placeholder="Search date or note..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-3 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none sm:h-8"
            />
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center">
            <p className="text-sm font-medium text-[var(--ink)]">
              {logs.length === 0
                ? "No dated classes logged for this subject yet."
                : "No entries match this filter."}
            </p>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Every class you mark with a date and note is saved here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-[var(--ink)] tabular-nums">
                      {formatReadableDate(log.logDate)}
                    </span>
                    <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                      ({log.logDate})
                    </span>
                    {log.slotLabel && (
                      <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                        {log.slotLabel}
                      </span>
                    )}
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                        STATUS_META[log.status].pillStyle
                      }`}
                    >
                      {STATUS_META[log.status].label}
                    </span>
                    {log.sessionCount > 1 && (
                      <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink)] tabular-nums">
                        ×{log.sessionCount}
                      </span>
                    )}
                  </div>

                  {log.note ? (
                    <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                      {log.note}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-[var(--ink-muted)]">
                      No note attached
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {log.status === "NOT_ENTERED" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleResolveLog(log, "PRESENT")}
                        className="h-11 rounded-lg border border-[var(--safe-border)] bg-[var(--safe-bg)] px-3 text-xs font-semibold text-[var(--safe-ink)] hover:opacity-90 active:scale-[0.97] sm:h-8 sm:px-2.5"
                      >
                        Present
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveLog(log, "ABSENT")}
                        className="h-11 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 text-xs font-semibold text-[var(--danger-ink)] hover:opacity-90 active:scale-[0.97] sm:h-8 sm:px-2.5"
                      >
                        Absent
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLog(log);
                      setLogDialogOpen(true);
                    }}
                    aria-label="Edit log entry"
                    className="inline-flex h-11 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] sm:h-8 sm:px-2.5"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteLog(log.id)}
                    aria-label="Delete log entry"
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)] sm:h-8 sm:w-8"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <SubjectFormDialog
        open={editSubjectOpen}
        semesterId={subject.semesterId}
        editingSubject={subject}
        onClose={() => setEditSubjectOpen(false)}
        onSaved={refreshData}
      />

      <QuickLogDialog
        open={logDialogOpen}
        subjectId={subject.id}
        subjectTitle={`${subject.courseCode} · ${subject.courseName}`}
        editingLog={editingLog}
        onClose={() => {
          setLogDialogOpen(false);
          setEditingLog(null);
        }}
        onSaved={refreshData}
      />
    </div>
  );
}

export function SubjectDetailClient({
  initialState,
  initialSubject,
  initialLogs,
  initialStatusFilter = "ALL",
}: {
  initialState: WorkspaceState;
  initialSubject: SubjectWithStats;
  initialLogs: AttendanceLog[];
  initialStatusFilter?: AttendanceStatus | "ALL";
}) {
  const [state, setState] = useState<WorkspaceState>(initialState);
  const [subject, setSubject] = useState<SubjectWithStats>(initialSubject);
  const [logs, setLogs] = useState<AttendanceLog[]>(initialLogs);

  useEffect(() => {
    setState(initialState);
    setSubject(initialSubject);
    setLogs(initialLogs);
  }, [initialState, initialSubject, initialLogs]);

  async function refreshData() {
    const [freshState, freshSubject, freshLogs] = await Promise.all([
      apiJson<WorkspaceState>("/api/state"),
      apiJson<SubjectWithStats>(`/api/subjects/${subject.id}`),
      apiJson<AttendanceLog[]>(`/api/logs?subjectId=${subject.id}`),
    ]);
    setState(freshState);
    setSubject(freshSubject);
    setLogs(freshLogs);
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
      onRefresh={refreshData}
    >
      <SubjectDetailBody
        state={state}
        subject={subject}
        setSubject={setSubject}
        logs={logs}
        setLogs={setLogs}
        initialStatusFilter={initialStatusFilter}
        refreshData={refreshData}
      />
    </AppShell>
  );
}
