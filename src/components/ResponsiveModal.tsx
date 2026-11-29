"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";

export function ResponsiveModal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  titleId,
  maxWidth = "max-w-lg",
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  titleId: string;
  maxWidth?: "max-w-md" | "max-w-lg" | "max-w-2xl";
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <motion.div
            key="modal-panel"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border-x border-t border-[var(--border)] bg-[var(--surface)] shadow-2xl sm:max-h-[88dvh] sm:rounded-xl sm:border ${maxWidth}`}
          >
            {/* Mobile bottom-sheet grab handle */}
            <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[var(--border-strong)] sm:hidden" />

            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {icon}
                  <h2
                    id={titleId}
                    className="truncate text-lg font-semibold text-[var(--ink)]"
                  >
                    {title}
                  </h2>
                </div>
                {subtitle && (
                  <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] active:scale-[0.96]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div
              className={`flex-1 overflow-y-auto overscroll-contain px-5 py-4 ${
                footer ? "" : "pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-5"
              }`}
            >
              {children}
            </div>

            {footer && (
              <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
