"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { AttendanceStatus, SubjectWithStats } from "@/lib/attendance-math";
import {
  getSubjectById,
  getWorkspaceState,
  listLogs,
  type AttendanceLog,
  type WorkspaceState,
} from "@/lib/repository";
import { SubjectDetailClient } from "@/components/SubjectDetailClient";
import {
  WorkspaceErrorShell,
  WorkspaceLoadingShell,
} from "@/components/WorkspaceLoader";
import { WORKSPACE_UPDATED_EVENT } from "@/components/ImportTimetableDialog";

const VALID_STATUSES = new Set<AttendanceStatus>([
  "PRESENT",
  "ABSENT",
  "OD_ML",
  "NOT_ENTERED",
  "CANCELLED",
]);

function SubjectPageContent() {
  const searchParams = useSearchParams();
  const rawId = searchParams.get("id") ?? "";
  const rawStatus = searchParams.get("status") ?? "";

  const parsedId = Number(rawId);
  const subjectId =
    Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

  const initialStatusFilter: AttendanceStatus | "ALL" = VALID_STATUSES.has(
    rawStatus as AttendanceStatus
  )
    ? (rawStatus as AttendanceStatus)
    : "ALL";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    state: WorkspaceState;
    subject: SubjectWithStats | null;
    logs: AttendanceLog[];
  } | null>(null);

  const load = useCallback(async () => {
    if (subjectId === null) {
      setData(null);
      setLoading(false);
      return;
    }
    try {
      const state = await getWorkspaceState();
      const [subject, logs] = await Promise.all([
        getSubjectById(subjectId, state.settings),
        listLogs({ subjectId }),
      ]);
      setData({ state, subject, logs });
      setError(null);
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle(
          "dark",
          state.settings.theme === "dark"
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load subject");
    } finally {
      setLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    const onUpdated = () => {
      void load();
    };
    window.addEventListener(WORKSPACE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(WORKSPACE_UPDATED_EVENT, onUpdated);
  }, [load]);

  if (loading) return <WorkspaceLoadingShell />;
  if (error) return <WorkspaceErrorShell message={error} onRetry={load} />;

  if (!data || !data.subject) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4">
        <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <h1 className="text-lg font-bold text-[var(--ink)]">
            Subject not found
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
            This subject may have been deleted or belongs to a different device.
          </p>
          <div className="mt-4">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              Back to Overview
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <SubjectDetailClient
      initialState={data.state}
      initialSubject={data.subject}
      initialLogs={data.logs}
      initialStatusFilter={initialStatusFilter}
    />
  );
}

export default function SubjectPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingShell />}>
      <SubjectPageContent />
    </Suspense>
  );
}
