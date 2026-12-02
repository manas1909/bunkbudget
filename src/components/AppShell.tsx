"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MotionConfig } from "motion/react";
import {
  CalendarCheck2,
  CalendarDays,
  Database,
  Download,
  LayoutGrid,
  Loader2,
  Moon,
  Plus,
  Settings,
  Sun,
} from "lucide-react";
import type { AppSettings, Semester } from "@/lib/repository";
import { apiJson } from "@/lib/client-utils";
import { SelectField } from "./SelectField";
import { ToastProvider, useToast } from "./ToastProvider";
import { NewSemesterDialog } from "./NewSemesterDialog";
import { usePwa } from "./PwaProvider";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/today", label: "Today", icon: CalendarCheck2 },
  { href: "/timetable", label: "Timetable", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings },
];

function syncThemeColorMeta(theme: "light" | "dark") {
  const color = theme === "dark" ? "#0F1115" : "#F8F7F4";
  document.documentElement.style.colorScheme = theme;
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length > 0) {
    metas.forEach((m) => m.setAttribute("content", color));
  } else {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = color;
    document.head.appendChild(meta);
  }
}

function AppShellInner({
  settings,
  semesters,
  activeSemester,
  todayUnloggedCount = 0,
  showOdMlToggle = false,
  onSettingsChange,
  onRefresh,
  children,
}: {
  settings: AppSettings;
  semesters: Semester[];
  activeSemester: Semester | null;
  todayUnloggedCount?: number;
  showOdMlToggle?: boolean;
  onSettingsChange?: (next: AppSettings) => void;
  onRefresh?: () => void;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { showToast } = useToast();
  const { canInstall, isInstalling, promptInstall } = usePwa();
  const [newSemOpen, setNewSemOpen] = useState(false);
  const [updatingTheme, setUpdatingTheme] = useState(false);
  const [updatingOd, setUpdatingOd] = useState(false);

  useEffect(() => {
    syncThemeColorMeta(settings.theme);
  }, [settings.theme]);

  async function handleThemeToggle() {
    if (updatingTheme) return;
    const nextTheme = settings.theme === "dark" ? "light" : "dark";
    setUpdatingTheme(true);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    syncThemeColorMeta(nextTheme);
    try {
      const updated = await apiJson<AppSettings>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ theme: nextTheme }),
      });
      onSettingsChange?.(updated);
    } catch {
      document.documentElement.classList.toggle("dark", settings.theme === "dark");
      syncThemeColorMeta(settings.theme);
      showToast("Could not save theme preference", "error");
    } finally {
      setUpdatingTheme(false);
    }
  }

  async function handleOdToggle(includeOdMl: boolean) {
    if (updatingOd || settings.includeOdMl === includeOdMl) return;
    setUpdatingOd(true);
    try {
      const updated = await apiJson<AppSettings>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ includeOdMl }),
      });
      onSettingsChange?.(updated);
      onRefresh?.();
    } catch {
      showToast("Failed to update OD/ML mode", "error");
    } finally {
      setUpdatingOd(false);
    }
  }

  async function handleSemesterSwitch(semesterIdRaw: string) {
    if (semesterIdRaw === "__new__") {
      setNewSemOpen(true);
      return;
    }
    const id = Number(semesterIdRaw);
    if (!id) return;
    try {
      const updated = await apiJson<AppSettings>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ activeSemesterId: id }),
      });
      onSettingsChange?.(updated);
      onRefresh?.();
    } catch {
      showToast("Failed to switch semester", "error");
    }
  }

  const isNavActive = (href: string) => {
    if (href === "/") {
      return pathname === "/" || pathname.startsWith("/subject");
    }
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--accent)] focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Desktop / Laptop Full Sidebar (1024px+) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[var(--border)] bg-[var(--surface-subtle)] lg:flex">
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-[var(--border)] px-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white">
            <CalendarCheck2 className="h-4 w-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold leading-tight tracking-tight text-[var(--ink)]">
              BunkBudget
            </div>
            <div className="truncate text-[11px] leading-tight text-[var(--ink-muted)]">
              Attendance Tracker
            </div>
          </div>
        </div>

        {/* Semester Switcher */}
        <div className="border-b border-[var(--border)] px-3 py-3">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Semester
            </span>
            <button
              type="button"
              onClick={() => setNewSemOpen(true)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Plus className="h-3 w-3" strokeWidth={2} />
              New
            </button>
          </div>
          {semesters.length > 0 ? (
            <SelectField
              aria-label="Active semester"
              value={activeSemester?.id ?? ""}
              onChange={(e) => handleSemesterSwitch(e.target.value)}
              className="h-9 text-sm font-medium"
            >
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.academicYear ? ` (${s.academicYear})` : ""}
                  {s.isArchived ? " (Archived)" : ""}
                </option>
              ))}
            </SelectField>
          ) : (
            <button
              type="button"
              onClick={() => setNewSemOpen(true)}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Create first semester
            </button>
          )}
        </div>

        {/* Primary Nav */}
        <nav aria-label="Main navigation" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  active
                    ? "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[var(--accent)]" : "text-[var(--ink-muted)]"
                  }`}
                  strokeWidth={1.75}
                />
                <span>{item.label}</span>
                {item.href === "/today" && todayUnloggedCount > 0 && (
                  <span className="ml-auto rounded-full bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                    {todayUnloggedCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* On-device storage & install footer */}
        <div className="space-y-2 border-t border-[var(--border)] px-4 py-3">
          {(canInstall || isInstalling) && (
            <button
              type="button"
              disabled={isInstalling}
              onClick={() => void promptInstall()}
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2.5 text-xs font-semibold text-[var(--accent-ink)] hover:opacity-90 disabled:opacity-75 active:scale-[0.98]"
            >
              {isInstalling ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                  Installing...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Install App
                </>
              )}
            </button>
          )}
          <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
            <Database
              className="h-3.5 w-3.5 shrink-0 text-[var(--safe-ink)]"
              strokeWidth={1.75}
            />
            <span className="truncate">Saved on this device</span>
          </div>
        </div>
      </aside>

      {/* Tablet Compact Rail (768px–1023px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-20 flex-col border-r border-[var(--border)] bg-[var(--surface-subtle)] md:flex lg:hidden">
        <div className="flex h-14 shrink-0 items-center justify-center border-b border-[var(--border)]">
          <div
            title="BunkBudget"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white"
          >
            <CalendarCheck2 className="h-4 w-4" strokeWidth={2} />
          </div>
        </div>

        <nav
          aria-label="Tablet navigation"
          className="flex flex-1 flex-col items-center gap-1.5 p-2 pt-3"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  active
                    ? "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      active ? "text-[var(--accent)]" : "text-[var(--ink-muted)]"
                    }`}
                    strokeWidth={1.75}
                  />
                  {item.href === "/today" && todayUnloggedCount > 0 && (
                    <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 font-mono text-[9px] font-bold text-white tabular-nums">
                      {todayUnloggedCount}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div
          title="Saved on this device"
          className="flex items-center justify-center border-t border-[var(--border)] py-3"
        >
          <Database
            aria-label="Saved on this device"
            className="h-4 w-4 text-[var(--safe-ink)]"
            strokeWidth={1.75}
          />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-dvh flex-col md:pl-20 lg:pl-60">
        {/* Top Utility Bar (exact h-14 = 56px total height aligned with sidebars) */}
        <header className="sticky top-0 z-20 h-[calc(3.5rem+env(safe-area-inset-top,0px))] border-b border-[var(--border)] bg-[var(--bg)]/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
          <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-2.5 px-4 sm:px-6">
            {/* Mobile (<768px): Brand + Semester Selector */}
            <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white">
                <CalendarCheck2 className="h-4 w-4" strokeWidth={2} />
              </div>
              {semesters.length > 0 ? (
                <SelectField
                  aria-label="Active semester"
                  value={activeSemester?.id ?? ""}
                  onChange={(e) => handleSemesterSwitch(e.target.value)}
                  wrapperClassName="min-w-0 flex-1 max-w-[190px] sm:max-w-[240px]"
                  className="h-9 text-sm font-semibold"
                >
                  {semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  <option value="__new__">+ New Semester</option>
                </SelectField>
              ) : (
                <span className="truncate text-sm font-bold text-[var(--ink)]">
                  BunkBudget
                </span>
              )}
            </div>

            {/* Tablet (768px–1023px): Semester Selector + New button */}
            <div className="hidden min-w-0 items-center gap-2 md:flex lg:hidden">
              {semesters.length > 0 ? (
                <>
                  <SelectField
                    aria-label="Active semester"
                    value={activeSemester?.id ?? ""}
                    onChange={(e) => handleSemesterSwitch(e.target.value)}
                    wrapperClassName="w-56"
                    className="h-9 text-sm font-semibold"
                  >
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.academicYear ? ` (${s.academicYear})` : ""}
                      </option>
                    ))}
                  </SelectField>
                  <button
                    type="button"
                    onClick={() => setNewSemOpen(true)}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
                    New
                  </button>
                </>
              ) : (
                <span className="text-sm font-semibold text-[var(--ink)]">
                  BunkBudget
                </span>
              )}
              {activeSemester?.isArchived && (
                <span className="rounded-md border border-[var(--neutral-border)] bg-[var(--neutral-bg)] px-2 py-0.5 text-xs font-medium text-[var(--neutral-ink)]">
                  Archived
                </span>
              )}
            </div>

            {/* Desktop/Laptop (1024px+): Active semester breadcrumb */}
            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <span className="truncate text-sm font-semibold text-[var(--ink)]">
                {activeSemester
                  ? `${activeSemester.name}${
                      activeSemester.academicYear
                        ? ` · ${activeSemester.academicYear}`
                        : ""
                    }`
                  : "Welcome"}
              </span>
              {activeSemester?.isArchived && (
                <span className="shrink-0 rounded-md border border-[var(--neutral-border)] bg-[var(--neutral-bg)] px-2 py-0.5 text-xs font-medium text-[var(--neutral-ink)]">
                  Archived
                </span>
              )}
            </div>

            {/* Right controls: Strict vs OD/ML (shown when OD/ML exists or enabled) + Mobile Install + Theme */}
            <div className="flex shrink-0 items-center gap-2">
              {(showOdMlToggle || settings.includeOdMl) && (
                <div
                  role="group"
                  aria-label="Attendance calculation mode"
                  className="inline-flex h-9 items-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => handleOdToggle(false)}
                    aria-pressed={!settings.includeOdMl}
                    className={`h-full rounded-md px-2 text-xs font-medium transition-all duration-150 sm:px-2.5 ${
                      !settings.includeOdMl
                        ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span className="sm:hidden">Strict</span>
                    <span className="hidden sm:inline">Strict %</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOdToggle(true)}
                    aria-pressed={settings.includeOdMl}
                    className={`h-full rounded-md px-2 text-xs font-medium transition-all duration-150 sm:px-2.5 ${
                      settings.includeOdMl
                        ? "bg-[var(--surface)] text-[var(--accent)] shadow-xs"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span className="sm:hidden">+OD</span>
                    <span className="hidden sm:inline">+ OD/ML</span>
                  </button>
                </div>
              )}

              {(canInstall || isInstalling) && (
                <button
                  type="button"
                  disabled={isInstalling}
                  onClick={() => void promptInstall()}
                  aria-label="Install BunkBudget app"
                  title="Install BunkBudget app"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:opacity-90 disabled:opacity-75 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:h-9 sm:w-auto sm:px-2.5 lg:hidden"
                >
                  {isInstalling ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={2} />
                  ) : (
                    <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  )}
                  <span className="hidden sm:inline">
                    {isInstalling ? "Installing..." : "Install"}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleThemeToggle}
                aria-label={
                  settings.theme === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
                }
                title={
                  settings.theme === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
                }
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:h-9 sm:w-9"
              >
                {settings.theme === "dark" ? (
                  <Sun className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Moon className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-5xl flex-1 px-4 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] pt-5 focus:outline-none sm:px-6 sm:pt-6 md:pb-10 lg:pb-12"
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (<768px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "text-[var(--accent)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                <span
                  className={`relative flex items-center justify-center rounded-full px-3 py-0.5 transition-colors ${
                    active ? "bg-[var(--accent-soft)]" : ""
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={active ? 2 : 1.75} />
                  {item.href === "/today" && todayUnloggedCount > 0 && (
                    <span className="absolute right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 font-mono text-[9px] font-bold text-white tabular-nums">
                      {todayUnloggedCount}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <NewSemesterDialog
        open={newSemOpen}
        onClose={() => setNewSemOpen(false)}
        onCreated={() => {
          onRefresh?.();
        }}
      />
    </div>
  );
}

export function AppShell(props: {
  settings: AppSettings;
  semesters: Semester[];
  activeSemester: Semester | null;
  todayUnloggedCount?: number;
  showOdMlToggle?: boolean;
  onSettingsChange?: (next: AppSettings) => void;
  onRefresh?: () => void;
  children: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppShellInner {...props} />
      </ToastProvider>
    </MotionConfig>
  );
}
