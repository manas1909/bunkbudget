"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

interface ToastItem {
  id: number;
  message: string;
  variant: "success" | "error";
  action?: ToastAction;
}

interface ToastContextValue {
  showToast: (
    message: string,
    variant?: "success" | "error",
    action?: ToastAction
  ) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback(
    (
      message: string,
      variant: "success" | "error" = "success",
      action?: ToastAction
    ) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, message, variant, action }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, action ? 5000 : 3200);
    },
    []
  );

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    return () => setToasts([]);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-50 flex flex-col items-stretch gap-2 md:inset-x-auto md:bottom-5 md:right-5 md:w-auto md:max-w-sm md:items-end"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg ${
                t.variant === "error"
                  ? "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-ink)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]"
              }`}
            >
              {t.variant === "error" ? (
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              ) : (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[var(--safe-ink)]"
                  strokeWidth={1.75}
                />
              )}
              <span className="min-w-0 flex-1 font-medium">{t.message}</span>
              {t.action && (
                <button
                  type="button"
                  onClick={() => {
                    const act = t.action;
                    dismiss(t.id);
                    act?.onClick();
                  }}
                  className="min-h-[30px] shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--surface-hover)] active:scale-[0.97]"
                >
                  {t.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
