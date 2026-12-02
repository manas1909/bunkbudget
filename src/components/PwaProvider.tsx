"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { CheckCircle2, Loader2, RefreshCw, X } from "lucide-react";
import { isStoragePersisted, requestPersistentStorage } from "@/lib/idb";
import { ImportTimetableDialog } from "./ImportTimetableDialog";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaContextValue {
  canInstall: boolean;
  isInstalling: boolean;
  isInstalled: boolean;
  isIos: boolean;
  promptInstall: () => Promise<boolean>;
  updateAvailable: boolean;
  applyUpdate: () => void;
  storagePersisted: boolean;
}

const PwaContext = createContext<PwaContextValue | null>(null);

export function usePwa(): PwaContextValue {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    return {
      canInstall: false,
      isInstalling: false,
      isInstalled: false,
      isIos: false,
      promptInstall: async () => false,
      updateAvailable: false,
      applyUpdate: () => {},
      storagePersisted: false,
    };
  }
  return ctx;
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installNotice, setInstallNotice] = useState<
    "installing" | "installed" | "pending" | null
  >(null);
  const [isIos, setIsIos] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [storagePersisted, setStoragePersisted] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const installTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean(
        (navigator as Navigator & { standalone?: boolean }).standalone
      );
    setIsInstalled(standalone);

    const ua = navigator.userAgent || "";
    const iosDevice =
      /iphone|ipad|ipod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIsIos(iosDevice);

    void (async () => {
      const granted = await requestPersistentStorage();
      const persisted = granted || (await isStoragePersisted());
      setStoragePersisted(persisted);
    })();

    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      if (installTimerRef.current !== null) {
        window.clearTimeout(installTimerRef.current);
        installTimerRef.current = null;
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      setIsInstalling(false);
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallNotice("installed");
      noticeTimerRef.current = window.setTimeout(() => {
        setInstallNotice(null);
        noticeTimerRef.current = null;
      }, 5000);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      if (installTimerRef.current !== null) {
        window.clearTimeout(installTimerRef.current);
        installTimerRef.current = null;
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      typeof window === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    let registration: ServiceWorkerRegistration | undefined;
    let refreshing = false;

    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange
    );

    const markWaiting = (worker: ServiceWorker | null) => {
      if (!worker) return;
      waitingWorkerRef.current = worker;
      setUpdateAvailable(true);
      setUpdateDismissed(false);
    };

    void navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        registration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          markWaiting(reg.waiting);
        }

        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              markWaiting(installing);
            }
          });
        });
      })
      .catch(() => {
        // Ignore registration error in unsupported contexts
      });

    const checkForUpdates = () => {
      if (document.visibilityState === "visible") {
        void registration?.update();
      }
    };

    document.addEventListener("visibilitychange", checkForUpdates);
    const intervalId = window.setInterval(
      () => void registration?.update(),
      30 * 60 * 1000
    );

    return () => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange
      );
      document.removeEventListener("visibilitychange", checkForUpdates);
      window.clearInterval(intervalId);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt || isInstalling) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
      setIsInstalling(true);
      setInstallNotice("installing");
      if (installTimerRef.current !== null) {
        window.clearTimeout(installTimerRef.current);
      }
      installTimerRef.current = window.setTimeout(() => {
        installTimerRef.current = null;
        setIsInstalling(false);
        setInstallNotice("pending");
        if (noticeTimerRef.current !== null) {
          window.clearTimeout(noticeTimerRef.current);
        }
        noticeTimerRef.current = window.setTimeout(() => {
          setInstallNotice(null);
          noticeTimerRef.current = null;
        }, 6000);
      }, 25000);
      return true;
    }
    return false;
  }, [deferredPrompt, isInstalling]);

  const applyUpdate = useCallback(() => {
    const worker = waitingWorkerRef.current;
    if (worker) {
      worker.postMessage({ type: "SKIP_WAITING" });
    } else {
      window.location.reload();
    }
  }, []);

  const showUpdateBanner = updateAvailable && !updateDismissed;

  return (
    <PwaContext.Provider
      value={{
        canInstall: Boolean(deferredPrompt) && !isInstalled && !isInstalling,
        isInstalling,
        isInstalled,
        isIos,
        promptInstall,
        updateAvailable,
        applyUpdate,
        storagePersisted,
      }}
    >
      {children}
      <ImportTimetableDialog />

      {installNotice && !showUpdateBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 shadow-lg md:bottom-6"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {installNotice === "installing" ? (
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin text-[var(--accent)]"
                strokeWidth={2}
              />
            ) : installNotice === "installed" ? (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-[var(--safe-ink)]"
                strokeWidth={2}
              />
            ) : (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-[var(--accent)]"
                strokeWidth={2}
              />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--ink)]">
                {installNotice === "installing"
                  ? "Installing BunkBudget..."
                  : installNotice === "installed"
                  ? "BunkBudget installed"
                  : "Install started"}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {installNotice === "installing"
                  ? "Chrome builds the app in the background (5-20s)."
                  : installNotice === "installed"
                  ? "Open it anytime from your home screen or app drawer."
                  : "Check your home screen or app drawer in a moment."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setInstallNotice(null)}
            aria-label="Dismiss install notification"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {showUpdateBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 shadow-lg md:bottom-6"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--ink)]">
              New version available
            </p>
            <p className="text-[11px] text-[var(--ink-secondary)]">
              Reload to get the latest BunkBudget update.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={applyUpdate}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] active:scale-[0.98]"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
              Reload
            </button>
            <button
              type="button"
              onClick={() => setUpdateDismissed(true)}
              aria-label="Dismiss update notification"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}
