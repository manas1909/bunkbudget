"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  Plus,
  Trash2,
} from "lucide-react";
import type { AttendanceStatus } from "@/lib/attendance-math";
import type {
  AttendanceLog,
  TimetableSlot,
  WorkspaceState,
} from "@/lib/repository";
import {
  ALL_STATUSES,
  apiJson,
  DAILY_STATUSES,
  DAY_NAMES,
  formatReadableDate,
  getDayOfWeekMonSat,
  getLocalTodayDate,
  shiftDate,
  STATUS_META,
} from "@/lib/client-utils";
import { AppShell } from "./AppShell";
import { OnboardingView } from "./OnboardingView";
import { SelectField } from "./SelectField";
import { useToast } from "./ToastProvider";

function TodayBody({
  state,
  refreshWorkspace,
}: {
  state: WorkspaceState;
  refreshWorkspace: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [selectedDate, setSelectedDate] = useState(getLocalTodayDate);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Scheduled slot note drafts
  const [openNoteSlotId, setOpenNoteSlotId] = useState<number | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [savingSlotId, setSavingSlotId] = useState<number | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Extra class form
  const [extraSubjectId, setExtraSubjectId] = useState<string>("");
  const [extraSlotLabel, setExtraSlotLabel] = useState("");
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>("PRESENT");
  const [extraSessionCount, setExtraSessionCount] = useState(1);
  const [extraNote, setExtraNote] = useState("");
  const [submittingExtra, setSubmittingExtra] = useState(false);

  const activeSemesterId = state.activeSemester?.id;

  const loadDateLogs = useCallback(async () => {
    if (!activeSemesterId) {
      setLogs([]);
      return;
    }
    setLoadingLogs(true);
    try {
      const data = await apiJson<AttendanceLog[]>(
        `/api/logs?semesterId=${activeSemesterId}&date=${selectedDate}`
      );
      setLogs(data);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to load date logs",
        "error"
      );
    } finally {
      setLoadingLogs(false);
    }
  }, [activeSemesterId, selectedDate, showToast]);

  useEffect(() => {
    loadDateLogs();
  }, [loadDateLogs]);

  useEffect(() => {
    if (state.subjects.length > 0 && !extraSubjectId) {
      setExtraSubjectId(String(state.subjects[0].id));
    }
  }, [state.subjects, extraSubjectId]);

  if (!state.activeSemester) {
    return <OnboardingView onDone={refreshWorkspace} />;
  }

  const dayOfWeek = getDayOfWeekMonSat(selectedDate); // 0 = Sun, 1..6 = Mon..Sat
  const scheduledSlots = state.timetableSlots.filter(
    (s) => s.dayOfWeek === dayOfWeek
  );

  const logBySlotId = new Map<number, AttendanceLog>();
  const extraLogs: AttendanceLog[] = [];
  for (const log of logs) {
    if (log.timetableSlotId !== null) {
      logBySlotId.set(log.timetableSlotId, log);
    } else {
      extraLogs.push(log);
    }
  }

  const unloggedScheduledCount = scheduledSlots.filter(
    (s) => !logBySlotId.has(s.id)
  ).length;

  async function handleSlotStatus(
    slot: TimetableSlot,
    status: AttendanceStatus
  ) {
    const prevLogs = logs;
    const existing = logBySlotId.get(slot.id);
    const draftNote =
      noteDrafts[slot.id] !== undefined
        ? noteDrafts[slot.id]
        : existing?.note ?? "";
    const resolvedSlotLabel = slot.endTime
      ? `${slot.startTime}–${slot.endTime} · ${slot.slotLabel}`
      : `${slot.startTime} · ${slot.slotLabel}`;
    const resolvedSessions = slot.sessionCount ?? 1;

    // Instant optimistic update
    setLogs((cur) => {
      if (existing) {
        return cur.map((l) =>
          l.id === existing.id
            ? { ...l, status, note: draftNote, sessionCount: resolvedSessions }
            : l
        );
      }
      const optimisticLog: AttendanceLog = {
        id: -slot.id,
        semesterId: slot.semesterId,
        subjectId: slot.subjectId,
        timetableSlotId: slot.id,
        logDate: selectedDate,
        slotLabel: resolvedSlotLabel,
        status,
        sessionCount: resolvedSessions,
        note: draftNote,
        createdAt: "",
        updatedAt: "",
        courseCode: slot.courseCode,
        courseName: slot.courseName,
        facultyName: slot.facultyName,
      };
      return [optimisticLog, ...cur];
    });

    try {
      const saved = await apiJson<AttendanceLog>("/api/logs", {
        method: "POST",
        body: JSON.stringify({
          subjectId: slot.subjectId,
          timetableSlotId: slot.id,
          logDate: selectedDate,
          slotLabel: resolvedSlotLabel,
          status,
          sessionCount: resolvedSessions,
          note: draftNote,
        }),
      });
      setLogs((cur) => {
        const hasSaved = cur.some(
          (l) => l.timetableSlotId === slot.id && l.logDate === selectedDate
        );
        if (hasSaved) {
          return cur.map((l) =>
            l.timetableSlotId === slot.id && l.logDate === selectedDate
              ? saved
              : l
          );
        }
        return [saved, ...cur];
      });
      showToast(
        `${slot.courseCode ?? "Class"} marked ${STATUS_META[status].label}`
      );
    } catch (err) {
      setLogs(prevLogs);
      showToast(
        err instanceof Error ? err.message : "Failed to mark attendance",
        "error"
      );
    }
  }

  async function handleSaveSlotNote(slot: TimetableSlot) {
    const existing = logBySlotId.get(slot.id);
    const noteText = noteDrafts[slot.id] ?? existing?.note ?? "";
    setSavingSlotId(slot.id);
    try {
      if (existing && existing.id > 0) {
        await apiJson(`/api/logs/${existing.id}`, {
          method: "PATCH",
          body: JSON.stringify({ note: noteText }),
        });
      } else {
        await apiJson("/api/logs", {
          method: "POST",
          body: JSON.stringify({
            subjectId: slot.subjectId,
            timetableSlotId: slot.id,
            logDate: selectedDate,
            status: "PRESENT",
            sessionCount: slot.sessionCount ?? 1,
            note: noteText,
          }),
        });
      }
      await loadDateLogs();
      setOpenNoteSlotId(null);
      showToast("Note saved");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save note",
        "error"
      );
    } finally {
      setSavingSlotId(null);
    }
  }

  async function handleMarkAllPresent() {
    if (!activeSemesterId || dayOfWeek < 1 || dayOfWeek > 6) return;
    setBulkBusy(true);
    try {
      const res = await apiJson<{ count: number }>("/api/logs/bulk", {
        method: "POST",
        body: JSON.stringify({
          semesterId: activeSemesterId,
          logDate: selectedDate,
          dayOfWeek,
        }),
      });
      await loadDateLogs();
      showToast(
        res.count > 0
          ? `Marked ${res.count} scheduled ${
              res.count === 1 ? "class" : "classes"
            } Present`
          : "All scheduled classes already logged"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Bulk update failed",
        "error"
      );
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleAddExtraClass(e: React.FormEvent) {
    e.preventDefault();
    if (!extraSubjectId) return;
    setSubmittingExtra(true);
    try {
      await apiJson("/api/logs", {
        method: "POST",
        body: JSON.stringify({
          subjectId: Number(extraSubjectId),
          logDate: selectedDate,
          slotLabel: extraSlotLabel.trim() || "Extra Class",
          status: extraStatus,
          sessionCount: extraSessionCount,
          note: extraNote.trim(),
        }),
      });
      setExtraSlotLabel("");
      setExtraSessionCount(1);
      setExtraNote("");
      await loadDateLogs();
      showToast("Logged class entry");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to log extra class",
        "error"
      );
    } finally {
      setSubmittingExtra(false);
    }
  }

  async function handleUpdateExtraStatus(
    log: AttendanceLog,
    status: AttendanceStatus
  ) {
    const prevLogs = logs;
    setLogs((cur) => cur.map((l) => (l.id === log.id ? { ...l, status } : l)));
    try {
      await apiJson(`/api/logs/${log.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      showToast(`Updated to ${STATUS_META[status].label}`);
    } catch (err) {
      setLogs(prevLogs);
      showToast(
        err instanceof Error ? err.message : "Failed to update entry",
        "error"
      );
    }
  }

  async function handleDeleteLog(id: number) {
    if (id <= 0) return;
    const prevLogs = logs;
    setLogs((cur) => cur.filter((l) => l.id !== id));
    try {
      await apiJson(`/api/logs/${id}`, { method: "DELETE" });
      showToast("Entry removed");
    } catch (err) {
      setLogs(prevLogs);
      showToast(
        err instanceof Error ? err.message : "Failed to delete entry",
        "error"
      );
    }
  }

  const isToday = selectedDate === getLocalTodayDate();

  return (
    <div className="space-y-6">
      {/* Header + Date Stepper */}
      <div className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">
            Daily Attendance
          </h1>
          <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
            {formatReadableDate(selectedDate)} ·{" "}
            <span className="font-medium text-[var(--ink)]">
              {DAY_NAMES[dayOfWeek]}
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
              aria-label="Previous day"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] active:scale-[0.97] sm:h-9 sm:w-9"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>

            <input
              type="date"
              aria-label="Select date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none sm:h-9 sm:w-auto sm:flex-none"
            />

            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
              aria-label="Next day"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] active:scale-[0.97] sm:h-9 sm:w-9"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          {!isToday && (
            <button
              type="button"
              onClick={() => setSelectedDate(getLocalTodayDate())}
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] sm:h-9 sm:w-auto"
            >
              Jump to Today
            </button>
          )}
        </div>
      </div>

      {/* Scheduled Timetable Classes */}
      <section aria-label="Scheduled classes" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Scheduled Classes ({DAY_NAMES[dayOfWeek]})
          </h2>

          {scheduledSlots.length > 0 && unloggedScheduledCount > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleMarkAllPresent}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.98] sm:h-8 sm:px-3"
            >
              <CheckCheck className="h-3.5 w-3.5" strokeWidth={2} />
              Mark All Scheduled Present ({unloggedScheduledCount})
            </button>
          )}
        </div>

        {loadingLogs && logs.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--ink-muted)]">
            Loading classes...
          </div>
        ) : scheduledSlots.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-[var(--ink)]">
                  {dayOfWeek === 0
                    ? "Sunday - no weekly classes scheduled."
                    : `No timetable slots set for ${DAY_NAMES[dayOfWeek]}.`}
                </p>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  Set your Mon–Sat timetable once to enable 1-tap daily
                  check-ins, or log any class manually below.
                </p>
              </div>
              <Link
                href="/timetable"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] sm:h-9"
              >
                <CalendarDays
                  className="h-3.5 w-3.5 text-[var(--accent)]"
                  strokeWidth={1.75}
                />
                Configure Timetable
              </Link>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {scheduledSlots.map((slot) => {
              const log = logBySlotId.get(slot.id);
              const noteOpen = openNoteSlotId === slot.id;
              const currentNote =
                noteDrafts[slot.id] !== undefined
                  ? noteDrafts[slot.id]
                  : log?.note ?? "";

              return (
                <div key={slot.id} className="p-4 sm:p-5">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[var(--accent)] tabular-nums">
                            {slot.startTime}
                            {slot.endTime ? `–${slot.endTime}` : ""}
                          </span>
                          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                            {slot.slotLabel}
                          </span>
                          {slot.sessionCount > 1 && (
                            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink)] tabular-nums">
                              ×{slot.sessionCount}
                            </span>
                          )}
                          <span className="font-mono text-xs font-semibold text-[var(--ink)]">
                            {slot.courseCode}
                          </span>
                        </div>
                        <div className="mt-1 text-sm font-semibold text-[var(--ink)]">
                          {slot.courseName}
                        </div>
                        {log?.note && !noteOpen && (
                          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                            Note: {log.note}
                          </p>
                        )}
                      </div>

                      {log && log.id > 0 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteLog(log.id)}
                          aria-label="Clear marked status"
                          title="Clear marked status"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)] sm:hidden"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>

                    {/* Mobile: symmetric 2x2 grid for 4 daily statuses + full-width Note; Tablet/Desktop: inline row */}
                    <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
                      {DAILY_STATUSES.map((st) => {
                        const isSelected = log?.status === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleSlotStatus(slot, st)}
                            className={`flex h-11 items-center justify-center rounded-lg border px-2 text-xs transition-all duration-150 active:scale-[0.97] sm:h-9 sm:px-2.5 ${
                              isSelected
                                ? STATUS_META[st].activeBtnStyle
                                : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                            }`}
                          >
                            {STATUS_META[st].shortLabel}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => {
                          setOpenNoteSlotId(noteOpen ? null : slot.id);
                          if (noteDrafts[slot.id] === undefined) {
                            setNoteDrafts((prev) => ({
                              ...prev,
                              [slot.id]: log?.note ?? "",
                            }));
                          }
                        }}
                        title="Add or edit class note"
                        className={`col-span-2 inline-flex h-11 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium sm:col-span-1 sm:h-9 sm:px-2.5 ${
                          log?.note || noteOpen
                            ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                        }`}
                      >
                        <MessageSquarePlus
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={1.75}
                        />
                        <span>Note</span>
                      </button>

                      {log && log.id > 0 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteLog(log.id)}
                          aria-label="Clear marked status"
                          title="Clear marked status"
                          className="hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)] sm:flex"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  </div>

                  {noteOpen && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-[var(--border)] pt-3 sm:flex-row">
                      <input
                        type="text"
                        placeholder="Topic covered, lab proof, or teacher note..."
                        value={currentNote}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [slot.id]: e.target.value,
                          }))
                        }
                        className="h-10 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none sm:h-9"
                      />
                      <button
                        type="button"
                        disabled={savingSlotId === slot.id}
                        onClick={() => handleSaveSlotNote(slot)}
                        className="h-10 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] sm:h-9"
                      >
                        Save Note
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Log Extra / Any Class */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[var(--ink)]">
          Log Extra or Unscheduled Class
        </h2>
        <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
          Log an extra lecture, makeup lab, or any class on{" "}
          {formatReadableDate(selectedDate)} not in your weekly timetable.
        </p>

        {state.subjects.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--ink-muted)]">
            Add at least one subject on the{" "}
            <Link
              href="/"
              className="font-medium text-[var(--accent)] underline"
            >
              Overview page
            </Link>{" "}
            before logging classes.
          </p>
        ) : (
          <form
            onSubmit={handleAddExtraClass}
            className="mt-4 grid grid-cols-12 gap-3"
          >
            <div className="col-span-12 lg:col-span-4">
              <label
                htmlFor="extra-subject"
                className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Subject
              </label>
              <SelectField
                id="extra-subject"
                value={extraSubjectId}
                onChange={(e) => setExtraSubjectId(e.target.value)}
                className="h-10 text-sm sm:h-9"
              >
                {state.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.courseCode} - {sub.courseName}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="col-span-8 sm:col-span-5 lg:col-span-3">
              <label
                htmlFor="extra-slot"
                className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Time / Slot
              </label>
              <input
                id="extra-slot"
                type="text"
                placeholder="e.g., 15:00 · Extra"
                value={extraSlotLabel}
                onChange={(e) => setExtraSlotLabel(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none sm:h-9"
              />
            </div>

            <div className="col-span-4 sm:col-span-2 sm:order-4 lg:col-span-2">
              <label
                htmlFor="extra-sessions"
                className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Sessions
              </label>
              <SelectField
                id="extra-sessions"
                value={extraSessionCount}
                onChange={(e) => setExtraSessionCount(Number(e.target.value))}
                className="h-10 font-mono text-sm sm:h-9"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="col-span-12 sm:col-span-5 sm:order-3 lg:col-span-3">
              <label
                htmlFor="extra-status"
                className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Status
              </label>
              <SelectField
                id="extra-status"
                value={extraStatus}
                onChange={(e) =>
                  setExtraStatus(e.target.value as AttendanceStatus)
                }
                className="h-10 text-sm sm:h-9"
              >
                {DAILY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="col-span-12 sm:col-span-9 sm:order-5">
              <input
                type="text"
                aria-label="Class proof note"
                placeholder="Optional note (e.g., Lab sheet signed, extra DSA lecture)"
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none sm:h-9"
              />
            </div>

            <div className="col-span-12 sm:col-span-3 sm:order-6">
              <button
                type="submit"
                disabled={submittingExtra}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.98] sm:h-9"
              >
                <Plus className="h-4 w-4" strokeWidth={2} />
                {submittingExtra ? "Logging..." : "Log Class"}
              </button>
            </div>
          </form>
        )}

        {/* Extra logs already recorded on selectedDate */}
        {extraLogs.length > 0 && (
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              Logged Extra / Manual Classes on {formatReadableDate(selectedDate)}
            </h3>
            <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
              {extraLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--ink)]">
                        {log.courseCode}
                      </span>
                      <span className="text-sm font-medium text-[var(--ink)]">
                        {log.courseName}
                      </span>
                      {log.slotLabel && (
                        <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--ink-secondary)]">
                          {log.slotLabel}
                        </span>
                      )}
                      {log.sessionCount > 1 && (
                        <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink)] tabular-nums">
                          ×{log.sessionCount}
                        </span>
                      )}
                    </div>
                    {log.note && (
                      <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                        {log.note}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-1.5">
                    <SelectField
                      aria-label="Change logged status"
                      value={log.status}
                      onChange={(e) =>
                        handleUpdateExtraStatus(
                          log,
                          e.target.value as AttendanceStatus
                        )
                      }
                      wrapperClassName="w-36"
                      className="h-11 text-xs font-medium sm:h-8"
                    >
                      {(log.status === "NOT_ENTERED"
                        ? ALL_STATUSES
                        : DAILY_STATUSES
                      ).map((st) => (
                        <option key={st} value={st}>
                          {STATUS_META[st].label}
                        </option>
                      ))}
                    </SelectField>
                    <button
                      type="button"
                      onClick={() => handleDeleteLog(log.id)}
                      aria-label="Delete log"
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)] sm:h-8 sm:w-8"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function TodayClient({
  initialState,
}: {
  initialState: WorkspaceState;
}) {
  const [state, setState] = useState<WorkspaceState>(initialState);

  useEffect(() => {
    setState(initialState);
  }, [initialState]);

  async function refreshWorkspace() {
    const fresh = await apiJson<WorkspaceState>("/api/state");
    setState(fresh);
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
      onRefresh={refreshWorkspace}
    >
      <TodayBody state={state} refreshWorkspace={refreshWorkspace} />
    </AppShell>
  );
}
