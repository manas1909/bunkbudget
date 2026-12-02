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
  installGuidance: string;
  promptInstall: () => Promise<boolean>;
  updateAvailable: boolean;
  applyUpdate: () => void;
  storagePersisted: boolean;
}

const DEFAULT_INSTALL_GUIDANCE =
  "Use your browser menu (Install app / Add to Home Screen) to run BunkBudget offline as a standalone app.";

const INSTALL_NOTIFIED_KEY = "bunkbudget-install-notified";

function detectInstallGuidance(ua: string, isIosDevice: boolean, isBrave: boolean): string {
  if (isIosDevice) {
    return "On iPhone or iPad (Safari): tap the Share button, then choose Add to Home Screen. Other iOS browsers also support Share -> Add to Home Screen.";
  }

  const isAndroid = /android/i.test(ua);
  const isFirefox = /firefox|fxios/i.test(ua);
  const isSafari =
    /safari/i.test(ua) &&
    !/chrome|chromium|crios|edg|opr|opera|firefox|fxios|samsungbrowser/i.test(ua);

  if (isSafari) {
    return "On macOS Safari: open File -> Add to Dock (or click Share -> Add to Dock) to install BunkBudget as a standalone Mac app.";
  }

  if (isAndroid) {
    if (isFirefox) {
      return "On Firefox for Android: tap the menu (⋮) -> Install to add BunkBudget to your home screen.";
    }
    if (isBrave) {
      return "On Brave for Android: tap Install or menu (⋮) -> Add to Home screen. Note: Brave adds a Home Screen shortcut only; Chrome, Edge, and Samsung Internet install to both Home Screen and App Drawer.";
    }
    return "Tap Install BunkBudget (or browser menu ⋮ -> Install app). Android builds the app in the background (5-20s) and adds it to both your Home Screen and App Drawer.";
  }

  if (isFirefox) {
    return "Firefox on desktop does not support native web app install. Open BunkBudget in Chrome, Edge, or Brave to install it as a standalone desktop app.";
  }

  if (/chrome|chromium|edg|opr|opera/i.test(ua) || isBrave) {
    return "Click Install BunkBudget (or the install icon in your address bar) to launch BunkBudget in its own window with offline access.";
  }

  return DEFAULT_INSTALL_GUIDANCE;
}

function isRunningStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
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
      installGuidance: DEFAULT_INSTALL_GUIDANCE,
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
  const [installGuidance, setInstallGuidance] = useState(DEFAULT_INSTALL_GUIDANCE);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [storagePersisted, setStoragePersisted] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const installTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const showInstalledNotification = () => {
      if (installTimerRef.current !== null) {
        window.clearTimeout(installTimerRef.current);
        installTimerRef.current = null;
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      try {
        window.localStorage.setItem(INSTALL_NOTIFIED_KEY, "1");
      } catch {
        // Ignore storage error
      }
      setIsInstalling(false);
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallNotice("installed");
      noticeTimerRef.current = window.setTimeout(() => {
        setInstallNotice(null);
        noticeTimerRef.current = null;
      }, 5000);
    };

    const standalone = isRunningStandalone();
    setIsInstalled(standalone);

    const ua = navigator.userAgent || "";
    const iosDevice =
      /iphone|ipad|ipod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIsIos(iosDevice);

    const isBraveSync = Boolean(
      (navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } })
        .brave
    );
    setInstallGuidance(detectInstallGuidance(ua, iosDevice, isBraveSync));

    const braveApi = (
      navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } }
    ).brave;
    if (braveApi?.isBrave) {
      void braveApi
        .isBrave()
        .then((confirmed) => {
          if (confirmed) {
            setInstallGuidance(detectInstallGuidance(ua, iosDevice, true));
          }
        })
        .catch(() => {});
    }

    if (standalone) {
      try {
        if (window.localStorage.getItem(INSTALL_NOTIFIED_KEY) !== "1") {
          showInstalledNotification();
        }
      } catch {
        // Ignore storage error
      }
    }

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
      showInstalledNotification();
    }

    const displayModeQuery = window.matchMedia("(display-mode: standalone)");
    function handleDisplayModeChange(e: MediaQueryListEvent) {
      if (!e.matches) return;
      setIsInstalled(true);
      setIsInstalling(false);
      try {
        if (window.localStorage.getItem(INSTALL_NOTIFIED_KEY) !== "1") {
          showInstalledNotification();
        }
      } catch {
        showInstalledNotification();
      }
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    displayModeQuery.addEventListener("change", handleDisplayModeChange);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      displayModeQuery.removeEventListener("change", handleDisplayModeChange);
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
        installGuidance,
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
                  ? "BunkBudget is installed"
                  : "Install started"}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {installNotice === "installing"
                  ? "Your browser is setting up the app (Android Chrome/Edge takes 5-20s)."
                  : installNotice === "installed"
                  ? "Open it anytime from your home screen, dock, or app drawer."
                  : "Check your home screen, dock, or app drawer in a moment."}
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
