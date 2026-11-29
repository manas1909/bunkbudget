"use client";

import React from "react";
import Link from "next/link";
import { CalendarCheck2 } from "lucide-react";

export function WorkspaceLoadingShell() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4">
      <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--ink-secondary)]">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white">
          <CalendarCheck2 className="h-4 w-4" strokeWidth={2} />
        </div>
        <span>Loading BunkBudget...</span>
      </div>
    </div>
  );
}

export function WorkspaceErrorShell({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4">
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <h1 className="text-lg font-bold text-[var(--ink)]">
          Could not open on-device storage
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {message}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Retry
            </button>
          )}
          <Link
            href="/"
            className="inline-flex h-9 items-center rounded-lg border border-[var(--border)] px-4 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            Go to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
