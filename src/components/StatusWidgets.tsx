"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import type { MarginResult } from "@/lib/attendance-math";

export function MarginBadge({
  margin,
  minPercentage,
}: {
  margin: MarginResult;
  minPercentage: number;
}) {
  if (margin.state === "no_data") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--neutral-border)] bg-[var(--neutral-bg)] px-2.5 py-1 text-xs font-medium text-[var(--neutral-ink)]">
        <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
        No classes held yet
      </span>
    );
  }

  if (margin.state === "below_min") {
    const label =
      margin.mustAttendForMin === Infinity
        ? `Cannot reach ${minPercentage}%`
        : `Attend next ${margin.mustAttendForMin} ${
            margin.mustAttendForMin === 1 ? "class" : "classes"
          } for ${minPercentage}%`;

    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--danger-ink)] tabular-nums">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        {label}
      </span>
    );
  }

  if (margin.safeToMiss === 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--warn-border)] bg-[var(--warn-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--warn-ink)] tabular-nums">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        On edge - cannot miss next class
      </span>
    );
  }

  const isWarning = margin.band === "warning";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums ${
        isWarning
          ? "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-ink)]"
          : "border-[var(--safe-border)] bg-[var(--safe-bg)] text-[var(--safe-ink)]"
      }`}
    >
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
      Safe to miss {margin.safeToMiss}{" "}
      {margin.safeToMiss === 1 ? "class" : "classes"}
    </span>
  );
}

export function AttendanceProgressBar({
  percentage,
  band,
  minPercentage,
  targetPercentage,
}: {
  percentage: number | null;
  band: "safe" | "warning" | "danger" | "no_data";
  minPercentage: number;
  targetPercentage: number;
}) {
  const widthPct = percentage === null ? 0 : Math.min(100, Math.max(0, percentage));

  const fillColor =
    band === "danger"
      ? "bg-[var(--danger-bar)]"
      : band === "warning"
      ? "bg-[var(--warn-bar)]"
      : band === "safe"
      ? "bg-[var(--safe-bar)]"
      : "bg-[var(--border-strong)]";

  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
      <div
        className={`h-full rounded-full transition-all duration-200 ease-out ${fillColor}`}
        style={{ width: `${widthPct}%` }}
      />
      {/* Minimum threshold tick */}
      <div
        title={`Minimum required: ${minPercentage}%`}
        className="absolute top-0 bottom-0 w-0.5 bg-[var(--ink)]/50"
        style={{ left: `${Math.min(99, Math.max(1, minPercentage))}%` }}
      />
      {/* Safe target tick */}
      {targetPercentage > minPercentage && targetPercentage < 100 && (
        <div
          title={`Safe target: ${targetPercentage}%`}
          className="absolute top-0 bottom-0 w-px bg-[var(--ink)]/25"
          style={{ left: `${targetPercentage}%` }}
        />
      )}
    </div>
  );
}
