"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Share2, Trash2 } from "lucide-react";
import type { TimetableSlot, WorkspaceState } from "@/lib/repository";
import { apiJson, SHORT_DAY_NAMES } from "@/lib/client-utils";
import { AppShell } from "./AppShell";
import { OnboardingView } from "./OnboardingView";
import { SelectField } from "./SelectField";
import { ShareTimetableDialog } from "./ShareTimetableDialog";
import { useToast } from "./ToastProvider";

function TimetableBody({
  state,
  refreshWorkspace,
}: {
  state: WorkspaceState;
  refreshWorkspace: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [subjectId, setSubjectId] = useState<string>("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [slotLabel, setSlotLabel] = useState("Lecture");
  const [sessionCount, setSessionCount] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const [editingSlotId, setEditingSlotId] = useState<number | null>(null);
  const [editSubjectId, setEditSubjectId] = useState<string>("");
  const [editStartTime, setEditStartTime] = useState("09:00");
  const [editEndTime, setEditEndTime] = useState("10:00");
  const [editSlotLabel, setEditSlotLabel] = useState("Lecture");
  const [editSessionCount, setEditSessionCount] = useState(1);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (state.subjects.length > 0 && !subjectId) {
      setSubjectId(String(state.subjects[0].id));
    }
  }, [state.subjects, subjectId]);

  if (!state.activeSemester) {
    return <OnboardingView onDone={refreshWorkspace} />;
  }

  const daySlots = state.timetableSlots.filter(
    (s) => s.dayOfWeek === selectedDay
  );
  const currentDayInfo = SHORT_DAY_NAMES.find((d) => d.day === selectedDay)!;

  async function handleAddSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!state.activeSemester || !subjectId) return;
    setSubmitting(true);
    try {
      await apiJson("/api/timetable", {
        method: "POST",
        body: JSON.stringify({
          semesterId: state.activeSemester.id,
          subjectId: Number(subjectId),
          dayOfWeek: selectedDay,
          startTime,
          endTime,
          slotLabel,
          sessionCount,
        }),
      });
      await refreshWorkspace();
      showToast(`Added ${currentDayInfo.label} slot`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to add timetable slot",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  }

  function startEditSlot(slot: TimetableSlot) {
    setEditingSlotId(slot.id);
    setEditSubjectId(String(slot.subjectId));
    setEditStartTime(slot.startTime);
    setEditEndTime(slot.endTime || "");
    setEditSlotLabel(slot.slotLabel || "Lecture");
    setEditSessionCount(slot.sessionCount || 1);
  }

  async function handleSaveEditSlot(e: React.FormEvent, slotId: number) {
    e.preventDefault();
    if (!editSubjectId) return;
    setSavingEdit(true);
    try {
      await apiJson(`/api/timetable/${slotId}`, {
        method: "PATCH",
        body: JSON.stringify({
          subjectId: Number(editSubjectId),
          startTime: editStartTime,
          endTime: editEndTime,
          slotLabel: editSlotLabel,
          sessionCount: editSessionCount,
        }),
      });
      setEditingSlotId(null);
      await refreshWorkspace();
      showToast("Updated timetable slot");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to update slot",
        "error"
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteSlot(id: number) {
    try {
      await apiJson(`/api/timetable/${id}`, { method: "DELETE" });
      await refreshWorkspace();
      showToast("Removed timetable slot");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to remove slot",
        "error"
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">
              Weekly Timetable
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              Add your weekly Mon-Sat classes for {state.activeSemester.name} once.
              They appear on the{" "}
              <Link
                href="/today"
                className="font-medium text-[var(--accent)] underline"
              >
                Today
              </Link>{" "}
              page for 1-tap marking. Use Sessions = 2 for 2-hour labs.
            </p>
          </div>
          {state.subjects.length > 0 && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] active:scale-[0.98] sm:h-9 sm:px-3"
            >
              <Share2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
              Share Timetable
            </button>
          )}
        </div>

        {/* Mon-Sat Tabs - always single clean 6-column row */}
        <div
          role="tablist"
          aria-label="Days of week"
          className="mt-4 grid grid-cols-6 gap-1 sm:gap-1.5"
        >
          {SHORT_DAY_NAMES.map((d) => {
            const count = state.timetableSlots.filter(
              (s) => s.dayOfWeek === d.day
            ).length;
            const active = selectedDay === d.day;
            return (
              <button
                key={d.day}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDay(d.day)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 text-xs font-semibold transition-colors sm:min-h-[38px] sm:flex-row sm:gap-1.5 sm:px-3 ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                }`}
              >
                <span>{d.label}</span>
                {count > 0 && (
                  <span className="rounded bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums text-[var(--ink)]">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Add Slot Form */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[var(--ink)]">
          Add Class on {currentDayInfo.full}
        </h2>

        {state.subjects.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--ink-muted)]">
            Add your subjects on the{" "}
            <Link
              href="/"
              className="font-medium text-[var(--accent)] underline"
            >
              Overview page
            </Link>{" "}
            first.
          </p>
        ) : (
          <form
            onSubmit={handleAddSlot}
            className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-12 sm:items-end"
          >
            <div className="col-span-2 sm:col-span-12 lg:col-span-4">
              <label
                htmlFor="tt-subject"
                className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Subject
              </label>
              <SelectField
                id="tt-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="h-11 text-sm sm:h-9"
              >
                {state.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.courseCode} - {sub.courseName}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="col-span-1 sm:col-span-3 lg:col-span-2">
              <label
                htmlFor="tt-start"
                className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Start
              </label>
              <input
                id="tt-start"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none sm:h-9"
              />
            </div>

            <div className="col-span-1 sm:col-span-3 lg:col-span-2">
              <label
                htmlFor="tt-end"
                className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                End
              </label>
              <input
                id="tt-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none sm:h-9"
              />
            </div>

            <div className="col-span-1 sm:col-span-3 lg:col-span-2">
              <label
                htmlFor="tt-label"
                className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Type
              </label>
              <SelectField
                id="tt-label"
                value={slotLabel}
                onChange={(e) => setSlotLabel(e.target.value)}
                className="h-11 text-sm sm:h-9"
              >
                <option value="Lecture">Lecture</option>
                <option value="Lab">Lab</option>
                <option value="Tutorial">Tutorial</option>
              </SelectField>
            </div>

            <div className="col-span-1 sm:col-span-3 lg:col-span-2">
              <label
                htmlFor="tt-sessions"
                className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Sessions
              </label>
              <SelectField
                id="tt-sessions"
                value={sessionCount}
                onChange={(e) => setSessionCount(Number(e.target.value))}
                className="h-11 font-mono text-sm sm:h-9"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="col-span-2 flex justify-end sm:col-span-12">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.98] sm:h-9 sm:w-auto"
              >
                <Plus className="h-4 w-4" strokeWidth={2} />
                {submitting ? "Adding..." : `Add to ${currentDayInfo.label}`}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Slots List */}
      <section aria-label="Day schedule">
        <h2 className="mb-3 text-base font-semibold text-[var(--ink)]">
          {currentDayInfo.full} Schedule
        </h2>

        {daySlots.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--ink-muted)]">
            No classes scheduled for {currentDayInfo.full}.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {daySlots.map((slot) =>
              editingSlotId === slot.id ? (
                <form
                  key={slot.id}
                  onSubmit={(e) => void handleSaveEditSlot(e, slot.id)}
                  className="grid grid-cols-2 gap-3 bg-[var(--surface-subtle)]/50 p-4 sm:grid-cols-12 sm:items-end"
                >
                  <div className="col-span-2 sm:col-span-4">
                    <label
                      htmlFor={`edit-sub-${slot.id}`}
                      className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                    >
                      Subject
                    </label>
                    <SelectField
                      id={`edit-sub-${slot.id}`}
                      value={editSubjectId}
                      onChange={(e) => setEditSubjectId(e.target.value)}
                      className="h-11 text-sm sm:h-9"
                    >
                      {state.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.courseCode} - {sub.courseName}
                        </option>
                      ))}
                    </SelectField>
                  </div>

                  <div className="col-span-1 sm:col-span-2">
                    <label
                      htmlFor={`edit-start-${slot.id}`}
                      className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                    >
                      Start
                    </label>
                    <input
                      id={`edit-start-${slot.id}`}
                      type="time"
                      required
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-sm text-[var(--ink)] sm:h-9"
                    />
                  </div>

                  <div className="col-span-1 sm:col-span-2">
                    <label
                      htmlFor={`edit-end-${slot.id}`}
                      className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                    >
                      End
                    </label>
                    <input
                      id={`edit-end-${slot.id}`}
                      type="time"
                      value={editEndTime}
                      onChange={(e) => setEditEndTime(e.target.value)}
                      className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-sm text-[var(--ink)] sm:h-9"
                    />
                  </div>

                  <div className="col-span-1 sm:col-span-2">
                    <label
                      htmlFor={`edit-type-${slot.id}`}
                      className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                    >
                      Type
                    </label>
                    <SelectField
                      id={`edit-type-${slot.id}`}
                      value={editSlotLabel}
                      onChange={(e) => setEditSlotLabel(e.target.value)}
                      className="h-11 text-sm sm:h-9"
                    >
                      <option value="Lecture">Lecture</option>
                      <option value="Lab">Lab</option>
                      <option value="Tutorial">Tutorial</option>
                    </SelectField>
                  </div>

                  <div className="col-span-1 sm:col-span-2">
                    <label
                      htmlFor={`edit-sessions-${slot.id}`}
                      className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                    >
                      Sessions
                    </label>
                    <SelectField
                      id={`edit-sessions-${slot.id}`}
                      value={editSessionCount}
                      onChange={(e) =>
                        setEditSessionCount(Number(e.target.value))
                      }
                      className="h-11 font-mono text-sm sm:h-9"
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </SelectField>
                  </div>

                  <div className="col-span-2 flex justify-end gap-2 sm:col-span-12">
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => setEditingSlotId(null)}
                      className="h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] sm:h-9"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="h-11 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.98] sm:h-9"
                    >
                      {savingEdit ? "Saving..." : "Save"}
                    </button>
                  </div>
                </form>
              ) : (
                <div
                  key={slot.id}
                  className="flex items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                        {slot.startTime}
                        {slot.endTime ? `–${slot.endTime}` : ""}
                      </span>
                      <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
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
                    {slot.facultyName && (
                      <div className="text-xs text-[var(--ink-muted)]">
                        {slot.facultyName}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditSlot(slot)}
                      aria-label="Edit timetable slot"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] sm:h-9 sm:w-9"
                    >
                      <Pencil className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(slot.id)}
                      aria-label="Remove timetable slot"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)] sm:h-9 sm:w-9"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </section>

      <ShareTimetableDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        state={state}
      />
    </div>
  );
}

export function TimetableClient({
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
      <TimetableBody state={state} refreshWorkspace={refreshWorkspace} />
    </AppShell>
  );
}
