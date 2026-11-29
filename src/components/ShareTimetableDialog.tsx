"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Lock, Share2 } from "lucide-react";
import type { WorkspaceState } from "@/lib/repository";
import {
  buildSharedTimetableFromWorkspace,
  encodeSharedTimetable,
} from "@/lib/share-timetable";
import { ResponsiveModal } from "./ResponsiveModal";
import { useToast } from "./ToastProvider";

export function ShareTimetableDialog({
  open,
  onClose,
  state,
}: {
  open: boolean;
  onClose: () => void;
  state: WorkspaceState;
}) {
  const { showToast } = useToast();
  const [shareUrl, setShareUrl] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setError("");
      return;
    }

    let cancelled = false;
    async function buildUrl() {
      try {
        const payload = buildSharedTimetableFromWorkspace(state);
        const token = await encodeSharedTimetable(payload);
        if (cancelled) return;
        const origin =
          typeof window !== "undefined" &&
          /^https?:\/\//i.test(window.location.origin)
            ? window.location.origin
            : "";
        if (!origin) {
          throw new Error("Share links require an HTTP or HTTPS origin");
        }
        setShareUrl(`${origin}/#tt=${token}`);
        setError("");
      } catch (err) {
        if (cancelled) return;
        setShareUrl("");
        setError(
          err instanceof Error ? err.message : "Could not generate share link"
        );
      }
    }

    void buildUrl();
    return () => {
      cancelled = true;
    };
  }, [open, state]);

  async function handleCopy() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast("Timetable link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Copy failed — select and copy the link manually", "error");
    }
  }

  async function handleNativeOrWhatsAppShare() {
    if (!shareUrl || !state.activeSemester) return;
    const shareText = `Here is our ${state.activeSemester.name} timetable for BunkBudget (${state.subjects.length} subjects, ${state.timetableSlots.length} weekly slots). Tap to import in 1 click:`;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${state.activeSemester.name} · BunkBudget Timetable`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(
      `${shareText}\n${shareUrl}`
    )}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  }

  const semName = state.activeSemester?.name ?? "Semester";

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title="Share Class Timetable"
      subtitle={`Let classmates set up ${semName} in 1 tap`}
      titleId="share-timetable-title"
      maxWidth="max-w-lg"
      icon={
        <Share2
          className="h-4 w-4 shrink-0 text-[var(--accent)]"
          strokeWidth={1.75}
        />
      }
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] sm:h-9"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!shareUrl}
            onClick={handleCopy}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-4 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-50 sm:h-9"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[var(--safe-ink)]" strokeWidth={2} />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" strokeWidth={1.75} />
                Copy Share Link
              </>
            )}
          </button>
          <button
            type="button"
            disabled={!shareUrl}
            onClick={handleNativeOrWhatsAppShare}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 active:scale-[0.98] sm:h-9"
          >
            <Share2 className="h-4 w-4" strokeWidth={1.75} />
            Share to WhatsApp / Apps
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
            <div className="text-[11px] text-[var(--ink-muted)]">Semester</div>
            <div className="truncate text-sm font-semibold text-[var(--ink)]">
              {semName}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
            <div className="text-[11px] text-[var(--ink-muted)]">Subjects</div>
            <div className="font-mono text-sm font-semibold tabular-nums text-[var(--ink)]">
              {state.subjects.length}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
            <div className="text-[11px] text-[var(--ink-muted)]">
              Weekly Slots
            </div>
            <div className="font-mono text-sm font-semibold tabular-nums text-[var(--ink)]">
              {state.timetableSlots.length}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--safe-border)] bg-[var(--safe-bg)] px-3.5 py-2.5 text-xs text-[var(--safe-ink)]">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span>
            Only subjects &amp; weekly timetable are shared — your attendance
            counts, logs, and notes are never included.
          </span>
        </div>

        {error ? (
          <p className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-ink)]">
            {error}
          </p>
        ) : (
          <div>
            <label
              htmlFor="share-timetable-url"
              className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]"
            >
              Shareable Link
            </label>
            <input
              id="share-timetable-url"
              type="text"
              readOnly
              value={shareUrl || "Generating link..."}
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none sm:h-9"
            />
          </div>
        )}
      </div>
    </ResponsiveModal>
  );
}
