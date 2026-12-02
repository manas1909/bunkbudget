import { ZodError } from "zod";
import type { AttendanceStatus } from "@/lib/attendance-math";
import {
  bulkCreateSubjects,
  createOrUpsertLog,
  createSemester,
  createSubject,
  createTimetableSlot,
  deleteLog,
  deleteSemester,
  deleteSubject,
  deleteTimetableSlot,
  getSubjectById,
  getWorkspaceState,
  importJsonBackup,
  listLogs,
  markAllScheduledPresent,
  updateLog,
  updateSemester,
  updateSettings,
  updateSubject,
  updateTimetableSlot,
} from "@/lib/repository";
import {
  attendanceStatusSchema,
  backupPayloadSchema,
  bulkCreateSubjectsSchema,
  bulkMarkPresentSchema,
  createLogSchema,
  createSemesterSchema,
  createSubjectSchema,
  createTimetableSlotSchema,
  updateLogSchema,
  updateSemesterSchema,
  updateSettingsSchema,
  updateSubjectSchema,
  updateTimetableSlotSchema,
} from "@/lib/validation";

export function getLocalTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, "0");
  const nd = String(dt.getDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

export function getDayOfWeekMonSat(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  // JS getDay(): 0 = Sun, 1 = Mon .. 6 = Sat
  return dt.getDay();
}

export function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export const DAY_NAMES: Record<number, string> = {
  0: "Sunday",
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
};

export const SHORT_DAY_NAMES: Array<{ day: number; label: string; full: string }> = [
  { day: 1, label: "Mon", full: "Monday" },
  { day: 2, label: "Tue", full: "Tuesday" },
  { day: 3, label: "Wed", full: "Wednesday" },
  { day: 4, label: "Thu", full: "Thursday" },
  { day: 5, label: "Fri", full: "Friday" },
  { day: 6, label: "Sat", full: "Saturday" },
];

export const STATUS_META: Record<
  AttendanceStatus,
  {
    label: string;
    shortLabel: string;
    pillStyle: string;
    activeBtnStyle: string;
  }
> = {
  PRESENT: {
    label: "Present",
    shortLabel: "Present",
    pillStyle:
      "bg-[var(--safe-bg)] text-[var(--safe-ink)] border-[var(--safe-border)]",
    activeBtnStyle:
      "bg-[var(--safe-bg)] text-[var(--safe-ink)] border-[var(--safe-border)] font-semibold",
  },
  ABSENT: {
    label: "Absent",
    shortLabel: "Absent",
    pillStyle:
      "bg-[var(--danger-bg)] text-[var(--danger-ink)] border-[var(--danger-border)]",
    activeBtnStyle:
      "bg-[var(--danger-bg)] text-[var(--danger-ink)] border-[var(--danger-border)] font-semibold",
  },
  OD_ML: {
    label: "OD / ML",
    shortLabel: "OD/ML",
    pillStyle:
      "bg-[var(--info-bg)] text-[var(--info-ink)] border-[var(--info-border)]",
    activeBtnStyle:
      "bg-[var(--info-bg)] text-[var(--info-ink)] border-[var(--info-border)] font-semibold",
  },
  NOT_ENTERED: {
    label: "Not Entered",
    shortLabel: "Not Entered",
    pillStyle:
      "bg-[var(--neutral-bg)] text-[var(--neutral-ink)] border-[var(--neutral-border)]",
    activeBtnStyle:
      "bg-[var(--neutral-bg)] text-[var(--ink)] border-[var(--border-strong)] font-semibold",
  },
  CANCELLED: {
    label: "Cancelled",
    shortLabel: "Cancelled",
    pillStyle:
      "bg-[var(--neutral-bg)] text-[var(--ink-muted)] border-[var(--neutral-border)]",
    activeBtnStyle:
      "bg-[var(--neutral-bg)] text-[var(--ink-secondary)] border-[var(--border-strong)] font-semibold",
  },
};

export const DAILY_STATUSES: AttendanceStatus[] = [
  "PRESENT",
  "ABSENT",
  "OD_ML",
  "CANCELLED",
];

export const ALL_STATUSES: AttendanceStatus[] = [
  "PRESENT",
  "ABSENT",
  "OD_ML",
  "NOT_ENTERED",
  "CANCELLED",
];

function parsePositiveId(raw: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new Error("Invalid ID");
  }
  return num;
}

function parseJsonBody(options?: RequestInit): unknown {
  if (!options?.body) return {};
  if (typeof options.body === "string") {
    return JSON.parse(options.body);
  }
  return options.body;
}

export async function apiJson<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const method = (options?.method ?? "GET").toUpperCase();
  const parsedUrl = new URL(url, "https://bunkbudget.local");
  const pathname = parsedUrl.pathname;
  const search = parsedUrl.searchParams;

  try {
    if (pathname === "/api/state" && method === "GET") {
      const semRaw = search.get("semesterId");
      const semesterId = semRaw ? parsePositiveId(semRaw) : undefined;
      return (await getWorkspaceState(semesterId)) as T;
    }

    if (pathname === "/api/settings" && method === "PATCH") {
      const parsed = updateSettingsSchema.parse(parseJsonBody(options));
      return (await updateSettings(parsed)) as T;
    }

    if (pathname === "/api/semesters" && method === "POST") {
      const parsed = createSemesterSchema.parse(parseJsonBody(options));
      return (await createSemester(parsed)) as T;
    }

    const semMatch = pathname.match(/^\/api\/semesters\/([^/]+)$/);
    if (semMatch) {
      const id = parsePositiveId(semMatch[1]);
      if (method === "PATCH") {
        const parsed = updateSemesterSchema.parse(parseJsonBody(options));
        const updated = await updateSemester(id, parsed);
        if (!updated) throw new Error("Semester not found");
        return updated as T;
      }
      if (method === "DELETE") {
        const ok = await deleteSemester(id);
        if (!ok) throw new Error("Semester not found");
        return { ok: true } as T;
      }
    }

    if (pathname === "/api/subjects" && method === "POST") {
      const parsed = createSubjectSchema.parse(parseJsonBody(options));
      return (await createSubject(parsed)) as T;
    }

    if (pathname === "/api/subjects/bulk" && method === "POST") {
      const parsed = bulkCreateSubjectsSchema.parse(parseJsonBody(options));
      const created = await bulkCreateSubjects(
        parsed.semesterId,
        parsed.subjects
      );
      return { count: created.length, subjects: created } as T;
    }

    const subMatch = pathname.match(/^\/api\/subjects\/([^/]+)$/);
    if (subMatch) {
      const id = parsePositiveId(subMatch[1]);
      if (method === "GET") {
        const subject = await getSubjectById(id);
        if (!subject) throw new Error("Subject not found");
        return subject as T;
      }
      if (method === "PATCH") {
        const parsed = updateSubjectSchema.parse(parseJsonBody(options));
        const updated = await updateSubject(id, parsed);
        if (!updated) throw new Error("Subject not found");
        return updated as T;
      }
      if (method === "DELETE") {
        const ok = await deleteSubject(id);
        if (!ok) throw new Error("Subject not found");
        return { ok: true } as T;
      }
    }

    if (pathname === "/api/timetable" && method === "POST") {
      const parsed = createTimetableSlotSchema.parse(parseJsonBody(options));
      return (await createTimetableSlot(parsed)) as T;
    }

    const ttMatch = pathname.match(/^\/api\/timetable\/([^/]+)$/);
    if (ttMatch) {
      const id = parsePositiveId(ttMatch[1]);
      if (method === "PATCH") {
        const parsed = updateTimetableSlotSchema.parse(parseJsonBody(options));
        const updated = await updateTimetableSlot(id, parsed);
        if (!updated) throw new Error("Timetable slot not found");
        return updated as T;
      }
      if (method === "DELETE") {
        const ok = await deleteTimetableSlot(id);
        if (!ok) throw new Error("Timetable slot not found");
        return { ok: true } as T;
      }
    }

    if (pathname === "/api/logs" && method === "GET") {
      const semRaw = search.get("semesterId");
      const subRaw = search.get("subjectId");
      const dateRaw = search.get("date");
      const statusRaw = search.get("status");
      const searchRaw = search.get("search");

      const logs = await listLogs({
        semesterId: semRaw ? parsePositiveId(semRaw) : undefined,
        subjectId: subRaw ? parsePositiveId(subRaw) : undefined,
        date: dateRaw || undefined,
        status: statusRaw
          ? attendanceStatusSchema.parse(statusRaw)
          : undefined,
        search: searchRaw || undefined,
      });
      return logs as T;
    }

    if (pathname === "/api/logs" && method === "POST") {
      const parsed = createLogSchema.parse(parseJsonBody(options));
      return (await createOrUpsertLog(parsed)) as T;
    }

    if (pathname === "/api/logs/bulk" && method === "POST") {
      const parsed = bulkMarkPresentSchema.parse(parseJsonBody(options));
      const created = await markAllScheduledPresent(
        parsed.semesterId,
        parsed.logDate,
        parsed.dayOfWeek
      );
      return { count: created.length, logs: created } as T;
    }

    const logMatch = pathname.match(/^\/api\/logs\/([^/]+)$/);
    if (logMatch) {
      const id = parsePositiveId(logMatch[1]);
      if (method === "PATCH") {
        const parsed = updateLogSchema.parse(parseJsonBody(options));
        const updated = await updateLog(id, parsed);
        if (!updated) throw new Error("Log not found");
        return updated as T;
      }
      if (method === "DELETE") {
        const ok = await deleteLog(id);
        if (!ok) throw new Error("Log not found");
        return { ok: true } as T;
      }
    }

    if (pathname === "/api/backup/import" && method === "POST") {
      const parsed = backupPayloadSchema.parse(parseJsonBody(options));
      await importJsonBackup(parsed);
      return { ok: true } as T;
    }

    throw new Error(`Unsupported local operation: ${method} ${pathname}`);
  } catch (err) {
    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      throw new Error(
        firstIssue?.message ? `Validation failed: ${firstIssue.message}` : "Validation failed"
      );
    }
    throw err;
  }
}

export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export async function readAndParseBackupFile(file: File): Promise<unknown> {
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    throw new Error("Backup file exceeds the 5 MB size limit");
  }
  const text = await file.text();
  if (text.length > MAX_BACKUP_FILE_BYTES) {
    throw new Error("Backup file exceeds the 5 MB size limit");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Invalid backup JSON file");
  }
}

export function downloadBlobFile(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function shareFileOrDownload(
  content: string,
  filename: string,
  mimeType: string,
  title: string
): Promise<"shared" | "downloaded" | "cancelled"> {
  if (typeof navigator !== "undefined" && typeof File !== "undefined") {
    const file = new File([content], filename, { type: mimeType });
    const nav = navigator as Navigator & {
      canShare?: (data?: ShareData) => boolean;
      share?: (data?: ShareData) => Promise<void>;
    };

    if (
      typeof nav.share === "function" &&
      typeof nav.canShare === "function" &&
      nav.canShare({ files: [file] })
    ) {
      try {
        await nav.share({
          files: [file],
          title,
        });
        return "shared";
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return "cancelled";
        }
        // Fall through to normal file download if share sheet fails
      }
    }
  }

  downloadBlobFile(content, filename, mimeType);
  return "downloaded";
}
