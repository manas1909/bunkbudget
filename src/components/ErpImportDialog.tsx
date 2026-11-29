"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, ClipboardPaste, Info } from "lucide-react";
import { parseErpTableText, type ParsedErpSubject } from "@/lib/erp-parser";
import { apiJson } from "@/lib/client-utils";
import { ResponsiveModal } from "./ResponsiveModal";
import { useToast } from "./ToastProvider";

interface ImportRowState extends ParsedErpSubject {
  selected: boolean;
  alreadyExists: boolean;
}

export function ErpImportDialog({
  open,
  semesterId,
  existingCourseCodes,
  onClose,
  onImported,
}: {
  open: boolean;
  semesterId: number;
  existingCourseCodes: string[];
  onClose: () => void;
  onImported: () => void;
}) {
  const { showToast } = useToast();
  const [rawText, setRawText] = useState("");
  const [rows, setRows] = useState<ImportRowState[]>([]);
  const [includeCounts, setIncludeCounts] = useState(true);
  const [parsedOnce, setParsedOnce] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setRawText("");
    setRows([]);
    setIncludeCounts(true);
    setParsedOnce(false);
    setError("");
  }, [open]);

  const existingSet = new Set(
    existingCourseCodes.map((c) => c.trim().toUpperCase())
  );

  function runParse(text: string) {
    setError("");
    const parsed = parseErpTableText(text);
    setParsedOnce(true);
    if (parsed.length === 0) {
      setRows([]);
      return;
    }

    const mapped: ImportRowState[] = parsed.map((item) => {
      const exists = existingSet.has(item.courseCode.toUpperCase());
      return {
        ...item,
        selected: !exists,
        alreadyExists: exists,
      };
    });

    const hasAnyCounts = mapped.some(
      (r) =>
        r.openingPresent > 0 ||
        r.openingAbsent > 0 ||
        r.openingOdMl > 0 ||
        r.openingNotEntered > 0
    );
    setIncludeCounts(hasAnyCounts);
    setRows(mapped);
  }

  function updateRow(index: number, patch: Partial<ImportRowState>) {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  }

  const selectedRows = rows.filter((r) => r.selected);

  async function handleImport() {
    if (selectedRows.length === 0) {
      setError("Select at least one subject to import.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const payload = {
        semesterId,
        subjects: selectedRows.map((r) => ({
          courseCode: r.courseCode.trim().toUpperCase(),
          courseName: r.courseName.trim(),
          facultyName: r.facultyName.trim(),
          excludeFromOverall: r.excludeFromOverall,
          openingPresent: includeCounts ? r.openingPresent : 0,
          openingAbsent: includeCounts ? r.openingAbsent : 0,
          openingOdMl: includeCounts ? r.openingOdMl : 0,
          openingNotEntered: includeCounts ? r.openingNotEntered : 0,
        })),
      };

      const res = await apiJson<{ count: number }>("/api/subjects/bulk", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      showToast(
        `Imported ${res.count} ${res.count === 1 ? "subject" : "subjects"}`
      );
      onImported();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import subjects");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title="Paste from ERP"
      subtitle="Built for BIT Mesra's ERP attendance table"
      titleId="erp-import-title"
      maxWidth="max-w-2xl"
      icon={
        <ClipboardPaste
          className="h-4 w-4 shrink-0 text-[var(--accent)]"
          strokeWidth={1.75}
        />
      }
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] active:scale-[0.98] sm:h-9"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || selectedRows.length === 0}
            onClick={handleImport}
            className="h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 active:scale-[0.98] sm:h-9"
          >
            {submitting
              ? "Importing..."
              : `Import ${selectedRows.length} ${
                  selectedRows.length === 1 ? "Subject" : "Subjects"
                }`}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--info-border)] bg-[var(--info-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--info-ink)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span>
            <strong>Built for BIT Mesra ERP</strong> — students from other
            colleges can add subjects manually (with optional Opening Balances
            for mid-semester setup) or import a classmate&apos;s Timetable Link.
          </span>
        </div>

        <div>
          <label
            htmlFor="erp-paste-box"
            className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]"
          >
            Open your BIT Mesra ERP attendance page, copy the table rows, and
            paste them below.
          </label>
          <textarea
            id="erp-paste-box"
            rows={4}
            autoFocus
            placeholder="Copy rows from your BIT Mesra ERP attendance table and paste here..."
            value={rawText}
            onChange={(e) => {
              const next = e.target.value;
              setRawText(next);
              if (next.trim().includes("\t") || next.includes("\n")) {
                runParse(next);
              }
            }}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--ink)] placeholder:font-sans placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[var(--ink-muted)]">
              Supports standard 11 or 12-column ERP copy-paste.
            </span>
            <button
              type="button"
              onClick={() => runParse(rawText)}
              disabled={!rawText.trim()}
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-50 sm:h-8"
            >
              Parse Table
            </button>
          </div>
        </div>

        {parsedOnce && rows.length === 0 && (
          <div className="rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--warn-ink)]">
            Could not find any course rows. Make sure each row includes a course
            code (e.g. CS24205), course name, and attendance counts.
          </div>
        )}

        {rows.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink)]">
                <input
                  type="checkbox"
                  checked={includeCounts}
                  onChange={(e) => setIncludeCounts(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                />
                Import current counts from ERP (uncheck to start at 0)
              </label>
              <span className="font-mono text-xs text-[var(--ink-secondary)] tabular-nums">
                {selectedRows.length} of {rows.length} selected
              </span>
            </div>

            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)]">
              {rows.map((row, idx) => (
                <div
                  key={`${row.courseCode}-${idx}`}
                  className={`space-y-2 p-3 ${
                    row.selected
                      ? "bg-[var(--surface)]"
                      : "bg-[var(--surface-subtle)]/50 opacity-75"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      aria-label={`Select ${row.courseCode}`}
                      onChange={(e) =>
                        updateRow(idx, { selected: e.target.checked })
                      }
                      className="mt-1 h-4 w-4 shrink-0 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            value={row.courseCode}
                            aria-label="Course code"
                            onChange={(e) =>
                              updateRow(idx, {
                                courseCode: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-24 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-xs font-semibold uppercase text-[var(--ink)]"
                          />
                          {row.alreadyExists && (
                            <span className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                              Already added
                            </span>
                          )}
                        </div>

                        <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)]">
                          <input
                            type="checkbox"
                            checked={row.excludeFromOverall}
                            onChange={(e) =>
                              updateRow(idx, {
                                excludeFromOverall: e.target.checked,
                              })
                            }
                            className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                          />
                          Exclude
                        </label>
                      </div>

                      <input
                        type="text"
                        value={row.courseName}
                        aria-label="Course name"
                        onChange={(e) =>
                          updateRow(idx, { courseName: e.target.value })
                        }
                        className="w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-semibold text-[var(--ink)]"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
                        <span className="min-w-0 truncate">
                          {row.facultyName || "No faculty"}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--ink)]">
                          {includeCounts
                            ? `${row.openingPresent} P · ${row.openingAbsent} A${
                                row.openingOdMl > 0
                                  ? ` · ${row.openingOdMl} OD`
                                  : ""
                              }${
                                row.openingNotEntered > 0
                                  ? ` · ${row.openingNotEntered} NE`
                                  : ""
                              }`
                            : "0 P · 0 A"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {row.warning && (
                    <div className="ml-6 flex items-center gap-1.5 text-[11px] font-medium text-[var(--warn-ink)]">
                      <AlertTriangle
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={1.75}
                      />
                      <span>{row.warning}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-ink)]">
            {error}
          </p>
        )}
      </div>
    </ResponsiveModal>
  );
}
