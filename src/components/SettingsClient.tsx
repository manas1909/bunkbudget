"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Github,
  Linkedin,
  Loader2,
  Mail,
  Plus,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
} from "lucide-react";
import {
  clearAllLocalData,
  exportJsonBackup,
  exportSemesterCsv,
  type Semester,
  type WorkspaceState,
} from "@/lib/repository";
import {
  apiJson,
  downloadBlobFile,
  readAndParseBackupFile,
  shareFileOrDownload,
} from "@/lib/client-utils";
import { AppShell } from "./AppShell";
import { HowToUseDialog } from "./HowToUseDialog";
import { NewSemesterDialog } from "./NewSemesterDialog";
import { usePwa } from "./PwaProvider";
import { ShareTimetableDialog } from "./ShareTimetableDialog";
import { useToast } from "./ToastProvider";

const LAST_BACKUP_KEY = "bunkbudget-last-backup-at";

function formatBackupAge(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "Saved";
  const diffDays = Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Today";
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

function SettingsBody({
  state,
  refreshWorkspace,
}: {
  state: WorkspaceState;
  refreshWorkspace: () => Promise<void>;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const {
    canInstall,
    isInstalling,
    isInstalled,
    installGuidance,
    promptInstall,
    storagePersisted,
  } = usePwa();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [minPct, setMinPct] = useState(String(state.settings.minPercentage));
  const [targetPct, setTargetPct] = useState(
    String(state.settings.targetPercentage)
  );
  const [includeOdMl, setIncludeOdMl] = useState(state.settings.includeOdMl);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyError, setPolicyError] = useState("");

  const [newSemOpen, setNewSemOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [editingSemId, setEditingSemId] = useState<number | null>(null);
  const [editSemName, setEditSemName] = useState("");
  const [editSemYear, setEditSemYear] = useState("");
  const [confirmDeleteSemId, setConfirmDeleteSemId] = useState<number | null>(
    null
  );
  const [restoring, setRestoring] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmEraseData, setConfirmEraseData] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);

  useEffect(() => {
    try {
      setLastBackupAt(window.localStorage.getItem(LAST_BACKUP_KEY));
    } catch {
      // Ignore storage error
    }
  }, []);

  function recordBackupNow() {
    const now = new Date().toISOString();
    setLastBackupAt(now);
    try {
      window.localStorage.setItem(LAST_BACKUP_KEY, now);
    } catch {
      // Ignore storage error
    }
  }

  useEffect(() => {
    setMinPct(String(state.settings.minPercentage));
    setTargetPct(String(state.settings.targetPercentage));
    setIncludeOdMl(state.settings.includeOdMl);
  }, [
    state.settings.minPercentage,
    state.settings.targetPercentage,
    state.settings.includeOdMl,
  ]);

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    const minVal = Number(minPct);
    const targetVal = Number(targetPct);
    if (
      !Number.isInteger(minVal) ||
      minVal < 1 ||
      minVal > 100 ||
      !Number.isInteger(targetVal) ||
      targetVal < 1 ||
      targetVal > 100
    ) {
      setPolicyError("Percentages must be whole numbers between 1 and 100.");
      return;
    }
    if (targetVal < minVal) {
      setPolicyError("Safe target % must be greater than or equal to minimum %.");
      return;
    }

    setSavingPolicy(true);
    setPolicyError("");
    try {
      await apiJson("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          minPercentage: minVal,
          targetPercentage: targetVal,
          includeOdMl,
        }),
      });
      await refreshWorkspace();
      showToast("Attendance policy saved");
    } catch (err) {
      setPolicyError(
        err instanceof Error ? err.message : "Failed to save policy"
      );
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleRenameSemester(sem: Semester) {
    if (!editSemName.trim()) return;
    try {
      await apiJson(`/api/semesters/${sem.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editSemName.trim(),
          academicYear: editSemYear.trim(),
        }),
      });
      setEditingSemId(null);
      await refreshWorkspace();
      showToast("Semester updated");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to rename semester",
        "error"
      );
    }
  }

  async function handleToggleArchive(sem: Semester) {
    try {
      await apiJson(`/api/semesters/${sem.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isArchived: !sem.isArchived }),
      });
      await refreshWorkspace();
      showToast(sem.isArchived ? "Semester unarchived" : "Semester archived");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to update semester",
        "error"
      );
    }
  }

  async function handleDeleteSemester(sem: Semester) {
    try {
      await apiJson(`/api/semesters/${sem.id}`, { method: "DELETE" });
      setConfirmDeleteSemId(null);
      await refreshWorkspace();
      showToast(`Deleted ${sem.name}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete semester",
        "error"
      );
    }
  }

  async function handleRestoreBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      const parsed = await readAndParseBackupFile(file);
      await apiJson("/api/backup/import", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
      await refreshWorkspace();
      showToast("Full backup restored");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Invalid backup JSON file",
        "error"
      );
    } finally {
      setRestoring(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleEraseAllData() {
    setErasing(true);
    try {
      await clearAllLocalData();
      try {
        window.localStorage.removeItem(LAST_BACKUP_KEY);
      } catch {
        // Ignore storage error
      }
      setLastBackupAt(null);
      setConfirmEraseData(false);
      await refreshWorkspace();
      showToast("All on-device data erased");
      router.push("/");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to erase device data",
        "error"
      );
    } finally {
      setErasing(false);
    }
  }

  async function handleDownloadJsonBackup() {
    setExporting(true);
    try {
      const backup = await exportJsonBackup();
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadBlobFile(
        JSON.stringify(backup, null, 2),
        `bunkbudget-backup-${dateStamp}.json`,
        "application/json;charset=utf-8"
      );
      recordBackupNow();
      showToast("JSON backup downloaded");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to export JSON backup",
        "error"
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleShareJsonBackup() {
    setExporting(true);
    try {
      const backup = await exportJsonBackup();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const outcome = await shareFileOrDownload(
        JSON.stringify(backup, null, 2),
        `bunkbudget-backup-${dateStamp}.json`,
        "application/json",
        "BunkBudget Attendance Backup"
      );
      if (outcome === "shared") {
        recordBackupNow();
        showToast("Backup ready to save or send");
      } else if (outcome === "downloaded") {
        recordBackupNow();
        showToast("JSON backup downloaded");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to share backup",
        "error"
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleExportCsv() {
    if (!state.activeSemester) return;
    setExporting(true);
    try {
      const csv = await exportSemesterCsv(state.activeSemester.id);
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadBlobFile(
        csv,
        `bunkbudget-semester-${state.activeSemester.id}-${dateStamp}.csv`,
        "text/csv;charset=utf-8"
      );
      showToast(`Exported ${state.activeSemester.name} CSV`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to export CSV",
        "error"
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">
          Settings &amp; Backups
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Set your attendance rules, manage semesters, read the quick guide, and
          back up your data.
        </p>
      </div>

      {/* Developer Credit */}
      <section
        aria-label="Developer"
        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] font-mono text-sm font-bold text-[var(--accent-ink)]">
              MS
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--ink)]">
                Manas Sanchetee
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Designed &amp; built BunkBudget
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:flex sm:shrink-0 sm:items-center">
            <a
              href="https://github.com/manas1909"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-hover)] active:scale-[0.98] sm:h-8"
            >
              <Github className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>GitHub</span>
              <ExternalLink
                className="hidden h-3 w-3 text-[var(--ink-muted)] sm:inline"
                strokeWidth={1.75}
              />
            </a>
            <a
              href="https://www.linkedin.com/in/manas1909/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-hover)] active:scale-[0.98] sm:h-8"
            >
              <Linkedin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>LinkedIn</span>
              <ExternalLink
                className="hidden h-3 w-3 text-[var(--ink-muted)] sm:inline"
                strokeWidth={1.75}
              />
            </a>
            <a
              href="mailto:endcode09@gmail.com"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-hover)] active:scale-[0.98] sm:h-8"
            >
              <Mail className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Email</span>
            </a>
          </div>
        </div>
      </section>

      {/* How to Use BunkBudget */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <BookOpen className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                How to Use BunkBudget
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Quick walkthrough of safe skips, 2-hour labs, ERP paste, and
                local backups.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] active:scale-[0.98] sm:h-9"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
            Open Guide
          </button>
        </div>
      </section>

      {/* Attendance Policy */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[var(--ink)]">
          Attendance Eligibility Policy
        </h2>
        <form onSubmit={handleSavePolicy} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label
                htmlFor="set-min"
                className="mb-1.5 block text-xs font-medium text-[var(--ink)]"
              >
                Minimum Required (%)
              </label>
              <input
                id="set-min"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                value={minPct}
                onChange={(e) => setMinPct(e.target.value)}
                className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-sm tabular-nums text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none sm:h-9"
              />
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Subjects below this show danger recovery alerts.
              </p>
            </div>

            <div>
              <label
                htmlFor="set-target"
                className="mb-1.5 block text-xs font-medium text-[var(--ink)]"
              >
                Safe Target (%)
              </label>
              <input
                id="set-target"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                value={targetPct}
                onChange={(e) => setTargetPct(e.target.value)}
                className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-sm tabular-nums text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none sm:h-9"
              />
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Buffer zone between minimum and target shows amber warnings.
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--ink)]">
            <input
              type="checkbox"
              checked={includeOdMl}
              onChange={(e) => setIncludeOdMl(e.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-[var(--border-strong)] accent-[var(--accent)]"
            />
            <span>Include approved OD/ML in primary percentage by default</span>
          </label>

          {policyError && (
            <p className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-ink)]">
              {policyError}
            </p>
          )}

          <button
            type="submit"
            disabled={savingPolicy}
            className="h-11 w-full rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.98] sm:h-9 sm:w-auto"
          >
            {savingPolicy ? "Saving..." : "Save Policy"}
          </button>
        </form>
      </section>

      {/* Semesters Manager */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Semesters
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Keep records across every semester of your degree.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNewSemOpen(true)}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] sm:h-8"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            New Semester
          </button>
        </div>

        {state.semesters.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--ink-muted)]">
            No semesters created yet.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
            {state.semesters.map((sem) => (
              <div
                key={sem.id}
                className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                {editingSemId === sem.id ? (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editSemName}
                      onChange={(e) => setEditSemName(e.target.value)}
                      className="h-11 min-w-[140px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--ink)] sm:h-8 sm:flex-none"
                    />
                    <input
                      type="text"
                      placeholder="Academic year"
                      value={editSemYear}
                      onChange={(e) => setEditSemYear(e.target.value)}
                      className="h-11 min-w-[110px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--ink)] sm:h-8 sm:flex-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSemester(sem)}
                      className="h-11 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white sm:h-8"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSemId(null)}
                      className="h-11 rounded-lg border border-[var(--border)] px-2.5 text-xs text-[var(--ink-secondary)] sm:h-8"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ink)]">
                        {sem.name}
                      </span>
                      {sem.academicYear && (
                        <span className="font-mono text-xs text-[var(--ink-muted)]">
                          {sem.academicYear}
                        </span>
                      )}
                      {state.activeSemester?.id === sem.id && (
                        <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)]">
                          Active
                        </span>
                      )}
                      {sem.isArchived && (
                        <span className="rounded-md bg-[var(--neutral-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--neutral-ink)]">
                          Archived
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSemId(sem.id);
                      setEditSemName(sem.name);
                      setEditSemYear(sem.academicYear);
                    }}
                    className="h-11 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] sm:h-8 sm:px-2.5"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleArchive(sem)}
                    className="inline-flex h-11 items-center gap-1 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] sm:h-8 sm:px-2.5"
                  >
                    {sem.isArchived ? (
                      <>
                        <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Unarchive
                      </>
                    ) : (
                      <>
                        <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Archive
                      </>
                    )}
                  </button>

                  {confirmDeleteSemId === sem.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteSemester(sem)}
                        className="h-11 rounded-lg bg-[var(--danger-bar)] px-3 text-xs font-semibold text-white sm:h-8 sm:px-2.5"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSemId(null)}
                        className="h-11 rounded-lg border border-[var(--border)] px-2.5 text-xs text-[var(--ink-secondary)] sm:h-8 sm:px-2"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSemId(sem.id)}
                      aria-label={`Delete ${sem.name}`}
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-ink)] sm:h-8 sm:w-8"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Install App */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <Smartphone className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                Install as App
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                {isInstalled
                  ? "BunkBudget is installed and runs offline with automatic updates."
                  : isInstalling
                  ? "Installing in the background. On Android Chrome or Edge this may take 5-20 seconds."
                  : installGuidance}
              </p>
            </div>
          </div>

          {isInstalled ? (
            <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--safe-border)] bg-[var(--safe-bg)] px-3 text-xs font-semibold text-[var(--safe-ink)]">
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              Installed as App
            </span>
          ) : isInstalling ? (
            <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-ink)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
              Installing...
            </span>
          ) : canInstall ? (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] active:scale-[0.98] sm:h-9"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              Install BunkBudget
            </button>
          ) : null}
        </div>
      </section>

      {/* Data & Backups */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[var(--safe-ink)]" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Device Storage &amp; Backups
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {lastBackupAt ? (
              <span className="inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                Last backup: {formatBackupAge(lastBackupAt)}
              </span>
            ) : state.semesters.length > 0 ? (
              <span className="inline-flex items-center rounded-md border border-[var(--warn-border)] bg-[var(--warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warn-ink)]">
                No backup yet
              </span>
            ) : null}
            {storagePersisted && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--safe-border)] bg-[var(--safe-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--safe-ink)]">
                <ShieldCheck className="h-3 w-3" strokeWidth={1.75} />
                Device storage protected
              </span>
            )}
          </div>
        </div>
        <p className="mt-1 text-xs text-[var(--ink-secondary)]">
          All attendance records stay privately in your browser&apos;s on-device
          storage (IndexedDB) with zero cloud account. Download or share a JSON
          backup to move data between your phone and laptop.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadJsonBackup}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-60 sm:h-9"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
            Download Full JSON Backup
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleShareJsonBackup}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-60 sm:h-9"
          >
            <Share2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
            Share Backup (WhatsApp / Drive)
          </button>

          {state.activeSemester && (
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportCsv}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-60 sm:h-9"
            >
              <FileSpreadsheet
                className="h-3.5 w-3.5 text-[var(--safe-ink)]"
                strokeWidth={1.75}
              />
              Export {state.activeSemester.name} CSV
            </button>
          )}

          {state.activeSemester && state.subjects.length > 0 && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] sm:h-9"
            >
              <Share2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
              Share Class Timetable
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleRestoreBackup}
          />
          <button
            type="button"
            disabled={restoring}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-60 sm:h-9"
          >
            <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
            {restoring ? "Restoring..." : "Restore from JSON Backup"}
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[var(--ink-secondary)]">
            Using a shared or lab computer? Permanently wipe all semesters,
            subjects, logs, and settings from this browser.
          </p>
          {confirmEraseData ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={erasing}
                onClick={handleEraseAllData}
                className="h-11 rounded-lg bg-[var(--danger-bar)] px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 sm:h-8"
              >
                {erasing ? "Erasing..." : "Confirm Erase"}
              </button>
              <button
                type="button"
                disabled={erasing}
                onClick={() => setConfirmEraseData(false)}
                className="h-11 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] sm:h-8"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmEraseData(true)}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 text-xs font-semibold text-[var(--danger-ink)] hover:opacity-90 active:scale-[0.98] sm:h-8"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              Erase All Device Data
            </button>
          )}
        </div>
      </section>

      <HowToUseDialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />

      <NewSemesterDialog
        open={newSemOpen}
        onClose={() => setNewSemOpen(false)}
        onCreated={refreshWorkspace}
      />

      <ShareTimetableDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        state={state}
      />
    </div>
  );
}

export function SettingsClient({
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
      <SettingsBody state={state} refreshWorkspace={refreshWorkspace} />
    </AppShell>
  );
}
