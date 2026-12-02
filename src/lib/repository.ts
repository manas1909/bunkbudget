import {
  computeSemesterStats,
  computeSubjectStats,
  formatPercentage,
  type AttendanceStatus,
  type LogCounts,
  type PolicySettings,
  type SemesterStats,
  type SubjectWithStats,
} from "./attendance-math";
import {
  deleteDb,
  openDb,
  reqToPromise,
  STORE_ATTENDANCE_LOGS,
  STORE_META,
  STORE_SEMESTERS,
  STORE_SUBJECTS,
  STORE_TIMETABLE_SLOTS,
  txDone,
} from "./idb";
import type { SharedTimetablePayload } from "./share-timetable";

export type ThemeMode = "light" | "dark";

export interface AppSettings extends PolicySettings {
  theme: ThemeMode;
  activeSemesterId: number | null;
}

export interface Semester {
  id: number;
  name: string;
  academicYear: string;
  isArchived: boolean;
  createdAt: string;
}

export interface TimetableSlot {
  id: number;
  semesterId: number;
  subjectId: number;
  dayOfWeek: number; // 1 = Mon .. 6 = Sat
  startTime: string;
  endTime: string;
  slotLabel: string;
  sessionCount: number;
  courseCode?: string;
  courseName?: string;
  facultyName?: string;
}

export interface AttendanceLog {
  id: number;
  semesterId: number;
  subjectId: number;
  timetableSlotId: number | null;
  logDate: string; // YYYY-MM-DD
  slotLabel: string;
  status: AttendanceStatus;
  sessionCount: number;
  note: string;
  createdAt: string;
  updatedAt: string;
  courseCode?: string;
  courseName?: string;
  facultyName?: string;
}

export interface WorkspaceState {
  settings: AppSettings;
  semesters: Semester[];
  activeSemester: Semester | null;
  subjects: SubjectWithStats[];
  overallStats: SemesterStats;
  timetableSlots: TimetableSlot[];
  todayUnloggedCount: number;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  settings: Omit<AppSettings, "activeSemesterId"> & {
    activeSemesterId: number | null;
  };
  semesters: Array<{
    id: number;
    name: string;
    academicYear: string;
    isArchived: boolean;
    createdAt: string;
  }>;
  subjects: Array<{
    id: number;
    semesterId: number;
    courseCode: string;
    courseName: string;
    facultyName: string;
    plannedSessions: number | null;
    excludeFromOverall: boolean;
    openingPresent: number;
    openingAbsent: number;
    openingOdMl: number;
    openingNotEntered: number;
    createdAt: string;
  }>;
  timetableSlots: Array<{
    id: number;
    semesterId: number;
    subjectId: number;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    slotLabel: string;
    sessionCount: number;
  }>;
  attendanceLogs: Array<{
    id: number;
    semesterId: number;
    subjectId: number;
    timetableSlotId: number | null;
    logDate: string;
    slotLabel: string;
    status: AttendanceStatus;
    sessionCount: number;
    note: string;
    createdAt: string;
    updatedAt: string;
  }>;
}

export interface CreateSubjectInput {
  semesterId: number;
  courseCode: string;
  courseName: string;
  facultyName?: string;
  plannedSessions?: number | null;
  excludeFromOverall?: boolean;
  openingPresent?: number;
  openingAbsent?: number;
  openingOdMl?: number;
  openingNotEntered?: number;
}

interface StoredSubject {
  id: number;
  semesterId: number;
  courseCode: string;
  courseName: string;
  facultyName: string;
  plannedSessions: number | null;
  excludeFromOverall: boolean;
  openingPresent: number;
  openingAbsent: number;
  openingOdMl: number;
  openingNotEntered: number;
  createdAt: string;
}

interface StoredTimetableSlot {
  id: number;
  semesterId: number;
  subjectId: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotLabel: string;
  sessionCount: number;
}

interface StoredAttendanceLog {
  id: number;
  semesterId: number;
  subjectId: number;
  timetableSlotId: number | null;
  logDate: string;
  slotLabel: string;
  status: AttendanceStatus;
  sessionCount: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  minPercentage: 75,
  targetPercentage: 80,
  includeOdMl: false,
  theme: "light",
  activeSemesterId: null,
};

export const EMPTY_WORKSPACE_STATE: WorkspaceState = {
  settings: { ...DEFAULT_SETTINGS },
  semesters: [],
  activeSemester: null,
  subjects: [],
  overallStats: computeSemesterStats([], DEFAULT_SETTINGS),
  timetableSlots: [],
  todayUnloggedCount: 0,
};

const SETTINGS_KEY = "settings";
const THEME_STORAGE_KEY = "bunkbudget-theme";

function nowIso(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

function mirrorThemeToLocalStorage(theme: ThemeMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage access restrictions
  }
}

function normalizeSettings(raw?: Partial<AppSettings> | null): AppSettings {
  return {
    minPercentage: raw?.minPercentage ?? DEFAULT_SETTINGS.minPercentage,
    targetPercentage: raw?.targetPercentage ?? DEFAULT_SETTINGS.targetPercentage,
    includeOdMl: Boolean(raw?.includeOdMl ?? DEFAULT_SETTINGS.includeOdMl),
    theme: raw?.theme === "dark" ? "dark" : "light",
    activeSemesterId:
      raw?.activeSemesterId !== undefined ? raw.activeSemesterId : null,
  };
}

function emptyCounts(): LogCounts {
  return {
    present: 0,
    absent: 0,
    odMl: 0,
    notEntered: 0,
    cancelled: 0,
  };
}

function accumulateLog(counts: LogCounts, log: StoredAttendanceLog): void {
  const n = log.sessionCount ?? 1;
  if (log.status === "PRESENT") counts.present += n;
  else if (log.status === "ABSENT") counts.absent += n;
  else if (log.status === "OD_ML") counts.odMl += n;
  else if (log.status === "NOT_ENTERED") counts.notEntered += n;
  else if (log.status === "CANCELLED") counts.cancelled += n;
}

function sortSemesters(list: Semester[]): Semester[] {
  return [...list].sort((a, b) => {
    if (a.isArchived !== b.isArchived) return a.isArchived ? 1 : -1;
    return b.id - a.id;
  });
}

function formatSlotLabel(slot: Pick<StoredTimetableSlot, "startTime" | "endTime" | "slotLabel">): string {
  return slot.endTime
    ? `${slot.startTime}–${slot.endTime} · ${slot.slotLabel}`
    : `${slot.startTime} · ${slot.slotLabel}`;
}

export async function getSettings(): Promise<AppSettings> {
  const db = await openDb();
  const tx = db.transaction(STORE_META, "readonly");
  const record = (await reqToPromise(
    tx.objectStore(STORE_META).get(SETTINGS_KEY)
  )) as { key: string; value: AppSettings } | undefined;
  await txDone(tx);
  return normalizeSettings(record?.value);
}

export async function updateSettings(
  input: Partial<{
    minPercentage: number;
    targetPercentage: number;
    includeOdMl: boolean;
    theme: ThemeMode;
    activeSemesterId: number | null;
  }>
): Promise<AppSettings> {
  const db = await openDb();
  const tx = db.transaction([STORE_META, STORE_SEMESTERS], "readwrite");
  const metaStore = tx.objectStore(STORE_META);
  const semStore = tx.objectStore(STORE_SEMESTERS);

  const existingRecord = (await reqToPromise(metaStore.get(SETTINGS_KEY))) as
    | { key: string; value: AppSettings }
    | undefined;
  const current = normalizeSettings(existingRecord?.value);

  let nextActiveSem =
    input.activeSemesterId !== undefined
      ? input.activeSemesterId
      : current.activeSemesterId;

  if (nextActiveSem !== null) {
    const semExists = await reqToPromise(semStore.get(nextActiveSem));
    if (!semExists) {
      nextActiveSem = null;
    }
  }

  const nextSettings: AppSettings = {
    minPercentage: input.minPercentage ?? current.minPercentage,
    targetPercentage: input.targetPercentage ?? current.targetPercentage,
    includeOdMl: input.includeOdMl ?? current.includeOdMl,
    theme: input.theme ?? current.theme,
    activeSemesterId: nextActiveSem,
  };

  metaStore.put({ key: SETTINGS_KEY, value: nextSettings });
  await txDone(tx);
  mirrorThemeToLocalStorage(nextSettings.theme);
  return nextSettings;
}

export async function listSemesters(): Promise<Semester[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_SEMESTERS, "readonly");
  const rows = (await reqToPromise(
    tx.objectStore(STORE_SEMESTERS).getAll()
  )) as Semester[];
  await txDone(tx);
  return sortSemesters(rows);
}

export async function createSemester(input: {
  name: string;
  academicYear?: string;
}): Promise<Semester> {
  const db = await openDb();
  const tx = db.transaction([STORE_SEMESTERS, STORE_META], "readwrite");
  const semStore = tx.objectStore(STORE_SEMESTERS);
  const metaStore = tx.objectStore(STORE_META);

  const existingRecord = (await reqToPromise(metaStore.get(SETTINGS_KEY))) as
    | { key: string; value: AppSettings }
    | undefined;
  const currentSettings = normalizeSettings(existingRecord?.value);

  const recordToInsert = {
    name: input.name.trim(),
    academicYear: (input.academicYear ?? "").trim(),
    isArchived: false,
    createdAt: nowIso(),
  };

  const newId = Number(await reqToPromise(semStore.add(recordToInsert)));
  const created: Semester = { id: newId, ...recordToInsert };

  metaStore.put({
    key: SETTINGS_KEY,
    value: { ...currentSettings, activeSemesterId: newId },
  });

  await txDone(tx);
  return created;
}

export async function updateSemester(
  id: number,
  input: Partial<{ name: string; academicYear: string; isArchived: boolean }>
): Promise<Semester | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_SEMESTERS, "readwrite");
  const store = tx.objectStore(STORE_SEMESTERS);
  const existing = (await reqToPromise(store.get(id))) as Semester | undefined;
  if (!existing) {
    await txDone(tx);
    return null;
  }

  const updated: Semester = {
    ...existing,
    name: input.name !== undefined ? input.name.trim() : existing.name,
    academicYear:
      input.academicYear !== undefined
        ? input.academicYear.trim()
        : existing.academicYear,
    isArchived:
      input.isArchived !== undefined ? input.isArchived : existing.isArchived,
  };

  store.put(updated);
  await txDone(tx);
  return updated;
}

export async function deleteSemester(id: number): Promise<boolean> {
  const db = await openDb();
  const tx = db.transaction(
    [
      STORE_SEMESTERS,
      STORE_SUBJECTS,
      STORE_TIMETABLE_SLOTS,
      STORE_ATTENDANCE_LOGS,
      STORE_META,
    ],
    "readwrite"
  );

  const semStore = tx.objectStore(STORE_SEMESTERS);
  const existing = (await reqToPromise(semStore.get(id))) as
    | Semester
    | undefined;
  if (!existing) {
    await txDone(tx);
    return false;
  }

  semStore.delete(id);

  const subStore = tx.objectStore(STORE_SUBJECTS);
  const subKeys = (await reqToPromise(
    subStore.index("by_semesterId").getAllKeys(id)
  )) as IDBValidKey[];
  for (const key of subKeys) subStore.delete(key);

  const slotStore = tx.objectStore(STORE_TIMETABLE_SLOTS);
  const slotKeys = (await reqToPromise(
    slotStore.index("by_semesterId").getAllKeys(id)
  )) as IDBValidKey[];
  for (const key of slotKeys) slotStore.delete(key);

  const logStore = tx.objectStore(STORE_ATTENDANCE_LOGS);
  const logKeys = (await reqToPromise(
    logStore.index("by_semesterId").getAllKeys(id)
  )) as IDBValidKey[];
  for (const key of logKeys) logStore.delete(key);

  const metaStore = tx.objectStore(STORE_META);
  const settingsRecord = (await reqToPromise(metaStore.get(SETTINGS_KEY))) as
    | { key: string; value: AppSettings }
    | undefined;
  const settings = normalizeSettings(settingsRecord?.value);

  if (settings.activeSemesterId === id || settings.activeSemesterId === null) {
    const remaining = sortSemesters(
      (await reqToPromise(semStore.getAll())) as Semester[]
    );
    const fallbackId = remaining[0]?.id ?? null;
    metaStore.put({
      key: SETTINGS_KEY,
      value: { ...settings, activeSemesterId: fallbackId },
    });
  }

  await txDone(tx);
  return true;
}

export async function listSubjectsWithStats(
  semesterId: number,
  policy: PolicySettings
): Promise<SubjectWithStats[]> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_SUBJECTS, STORE_ATTENDANCE_LOGS],
    "readonly"
  );
  const subjects = (await reqToPromise(
    tx.objectStore(STORE_SUBJECTS).index("by_semesterId").getAll(semesterId)
  )) as StoredSubject[];
  const logs = (await reqToPromise(
    tx
      .objectStore(STORE_ATTENDANCE_LOGS)
      .index("by_semesterId")
      .getAll(semesterId)
  )) as StoredAttendanceLog[];
  await txDone(tx);

  const countsMap = new Map<number, LogCounts>();
  for (const log of logs) {
    const counts = countsMap.get(log.subjectId) ?? emptyCounts();
    accumulateLog(counts, log);
    countsMap.set(log.subjectId, counts);
  }

  return [...subjects]
    .sort((a, b) => a.id - b.id)
    .map((sub) => ({
      ...sub,
      stats: computeSubjectStats(
        sub,
        countsMap.get(sub.id) ?? emptyCounts(),
        policy
      ),
    }));
}

export async function getSubjectById(
  subjectId: number,
  policy?: PolicySettings
): Promise<SubjectWithStats | null> {
  const effectivePolicy = policy ?? (await getSettings());
  const db = await openDb();
  const tx = db.transaction(
    [STORE_SUBJECTS, STORE_ATTENDANCE_LOGS],
    "readonly"
  );
  const subject = (await reqToPromise(
    tx.objectStore(STORE_SUBJECTS).get(subjectId)
  )) as StoredSubject | undefined;
  if (!subject) {
    await txDone(tx);
    return null;
  }
  const logs = (await reqToPromise(
    tx
      .objectStore(STORE_ATTENDANCE_LOGS)
      .index("by_subjectId")
      .getAll(subjectId)
  )) as StoredAttendanceLog[];
  await txDone(tx);

  const counts = emptyCounts();
  for (const log of logs) {
    accumulateLog(counts, log);
  }

  return {
    ...subject,
    stats: computeSubjectStats(subject, counts, effectivePolicy),
  };
}

export async function createSubject(
  input: CreateSubjectInput
): Promise<SubjectWithStats> {
  const db = await openDb();
  const tx = db.transaction([STORE_SEMESTERS, STORE_SUBJECTS], "readwrite");
  const sem = await reqToPromise(
    tx.objectStore(STORE_SEMESTERS).get(input.semesterId)
  );
  if (!sem) {
    throw new Error("Semester not found");
  }

  const record = {
    semesterId: input.semesterId,
    courseCode: input.courseCode.trim().toUpperCase(),
    courseName: input.courseName.trim(),
    facultyName: (input.facultyName ?? "").trim(),
    plannedSessions: input.plannedSessions ?? null,
    excludeFromOverall: Boolean(input.excludeFromOverall),
    openingPresent: input.openingPresent ?? 0,
    openingAbsent: input.openingAbsent ?? 0,
    openingOdMl: input.openingOdMl ?? 0,
    openingNotEntered: input.openingNotEntered ?? 0,
    createdAt: nowIso(),
  };

  const newId = Number(
    await reqToPromise(tx.objectStore(STORE_SUBJECTS).add(record))
  );
  await txDone(tx);
  return (await getSubjectById(newId))!;
}

export async function bulkCreateSubjects(
  semesterId: number,
  subjects: Array<Omit<CreateSubjectInput, "semesterId">>
): Promise<SubjectWithStats[]> {
  const db = await openDb();
  const tx = db.transaction([STORE_SEMESTERS, STORE_SUBJECTS], "readwrite");
  const sem = await reqToPromise(
    tx.objectStore(STORE_SEMESTERS).get(semesterId)
  );
  if (!sem) {
    throw new Error("Semester not found");
  }

  const subStore = tx.objectStore(STORE_SUBJECTS);
  const createdIds: number[] = [];
  const timestamp = nowIso();

  for (const sub of subjects) {
    const newId = Number(
      await reqToPromise(
        subStore.add({
          semesterId,
          courseCode: sub.courseCode.trim().toUpperCase(),
          courseName: sub.courseName.trim(),
          facultyName: (sub.facultyName ?? "").trim(),
          plannedSessions: sub.plannedSessions ?? null,
          excludeFromOverall: Boolean(sub.excludeFromOverall),
          openingPresent: sub.openingPresent ?? 0,
          openingAbsent: sub.openingAbsent ?? 0,
          openingOdMl: sub.openingOdMl ?? 0,
          openingNotEntered: sub.openingNotEntered ?? 0,
          createdAt: timestamp,
        })
      )
    );
    createdIds.push(newId);
  }

  await txDone(tx);

  const settings = await getSettings();
  const results = await Promise.all(
    createdIds.map((id) => getSubjectById(id, settings))
  );
  return results.filter((s): s is SubjectWithStats => s !== null);
}

export async function updateSubject(
  id: number,
  input: Partial<{
    courseCode: string;
    courseName: string;
    facultyName: string;
    plannedSessions: number | null;
    excludeFromOverall: boolean;
    openingPresent: number;
    openingAbsent: number;
    openingOdMl: number;
    openingNotEntered: number;
  }>
): Promise<SubjectWithStats | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_SUBJECTS, "readwrite");
  const store = tx.objectStore(STORE_SUBJECTS);
  const existing = (await reqToPromise(store.get(id))) as
    | StoredSubject
    | undefined;
  if (!existing) {
    await txDone(tx);
    return null;
  }

  const updated: StoredSubject = {
    ...existing,
    courseCode:
      input.courseCode !== undefined
        ? input.courseCode.trim().toUpperCase()
        : existing.courseCode,
    courseName:
      input.courseName !== undefined
        ? input.courseName.trim()
        : existing.courseName,
    facultyName:
      input.facultyName !== undefined
        ? input.facultyName.trim()
        : existing.facultyName,
    plannedSessions:
      input.plannedSessions !== undefined
        ? input.plannedSessions
        : existing.plannedSessions,
    excludeFromOverall:
      input.excludeFromOverall !== undefined
        ? input.excludeFromOverall
        : existing.excludeFromOverall,
    openingPresent: input.openingPresent ?? existing.openingPresent,
    openingAbsent: input.openingAbsent ?? existing.openingAbsent,
    openingOdMl: input.openingOdMl ?? existing.openingOdMl,
    openingNotEntered: input.openingNotEntered ?? existing.openingNotEntered,
  };

  store.put(updated);
  await txDone(tx);
  return getSubjectById(id);
}

export async function deleteSubject(id: number): Promise<boolean> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_SUBJECTS, STORE_TIMETABLE_SLOTS, STORE_ATTENDANCE_LOGS],
    "readwrite"
  );
  const subStore = tx.objectStore(STORE_SUBJECTS);
  const existing = await reqToPromise(subStore.get(id));
  if (!existing) {
    await txDone(tx);
    return false;
  }

  subStore.delete(id);

  const slotStore = tx.objectStore(STORE_TIMETABLE_SLOTS);
  const slotKeys = (await reqToPromise(
    slotStore.index("by_subjectId").getAllKeys(id)
  )) as IDBValidKey[];
  for (const key of slotKeys) slotStore.delete(key);

  const logStore = tx.objectStore(STORE_ATTENDANCE_LOGS);
  const logKeys = (await reqToPromise(
    logStore.index("by_subjectId").getAllKeys(id)
  )) as IDBValidKey[];
  for (const key of logKeys) logStore.delete(key);

  await txDone(tx);
  return true;
}

export async function listTimetableSlots(
  semesterId: number
): Promise<TimetableSlot[]> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_TIMETABLE_SLOTS, STORE_SUBJECTS],
    "readonly"
  );
  const slots = (await reqToPromise(
    tx
      .objectStore(STORE_TIMETABLE_SLOTS)
      .index("by_semesterId")
      .getAll(semesterId)
  )) as StoredTimetableSlot[];
  const subjects = (await reqToPromise(
    tx.objectStore(STORE_SUBJECTS).index("by_semesterId").getAll(semesterId)
  )) as StoredSubject[];
  await txDone(tx);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  return [...slots]
    .sort((a, b) => {
      if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
      if (a.startTime !== b.startTime)
        return a.startTime.localeCompare(b.startTime);
      return a.id - b.id;
    })
    .map((slot) => {
      const sub = subjectMap.get(slot.subjectId);
      return {
        ...slot,
        sessionCount: slot.sessionCount ?? 1,
        courseCode: sub?.courseCode,
        courseName: sub?.courseName,
        facultyName: sub?.facultyName,
      };
    });
}

export async function createTimetableSlot(input: {
  semesterId: number;
  subjectId: number;
  dayOfWeek: number;
  startTime: string;
  endTime?: string;
  slotLabel?: string;
  sessionCount?: number;
}): Promise<TimetableSlot> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_SUBJECTS, STORE_TIMETABLE_SLOTS],
    "readwrite"
  );
  const sub = (await reqToPromise(
    tx.objectStore(STORE_SUBJECTS).get(input.subjectId)
  )) as StoredSubject | undefined;
  if (!sub || sub.semesterId !== input.semesterId) {
    throw new Error("Subject does not belong to the specified semester");
  }

  const slotData = {
    semesterId: input.semesterId,
    subjectId: input.subjectId,
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime.trim(),
    endTime: (input.endTime ?? "").trim(),
    slotLabel: (input.slotLabel ?? "Lecture").trim() || "Lecture",
    sessionCount: input.sessionCount ?? 1,
  };

  const newId = Number(
    await reqToPromise(tx.objectStore(STORE_TIMETABLE_SLOTS).add(slotData))
  );
  await txDone(tx);

  return {
    id: newId,
    ...slotData,
    courseCode: sub.courseCode,
    courseName: sub.courseName,
    facultyName: sub.facultyName,
  };
}

export async function updateTimetableSlot(
  id: number,
  input: {
    subjectId?: number;
    dayOfWeek?: number;
    startTime?: string;
    endTime?: string;
    slotLabel?: string;
    sessionCount?: number;
  }
): Promise<TimetableSlot | null> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_SUBJECTS, STORE_TIMETABLE_SLOTS],
    "readwrite"
  );
  const slotStore = tx.objectStore(STORE_TIMETABLE_SLOTS);
  const existing = (await reqToPromise(slotStore.get(id))) as
    | StoredTimetableSlot
    | undefined;
  if (!existing) {
    await txDone(tx);
    return null;
  }

  const nextSubjectId = input.subjectId ?? existing.subjectId;
  const sub = (await reqToPromise(
    tx.objectStore(STORE_SUBJECTS).get(nextSubjectId)
  )) as StoredSubject | undefined;
  if (!sub || sub.semesterId !== existing.semesterId) {
    throw new Error("Subject does not belong to the slot's semester");
  }

  const updated: StoredTimetableSlot = {
    id: existing.id,
    semesterId: existing.semesterId,
    subjectId: nextSubjectId,
    dayOfWeek: input.dayOfWeek ?? existing.dayOfWeek,
    startTime:
      input.startTime !== undefined
        ? input.startTime.trim()
        : existing.startTime,
    endTime:
      input.endTime !== undefined ? input.endTime.trim() : existing.endTime,
    slotLabel:
      input.slotLabel !== undefined
        ? input.slotLabel.trim() || "Lecture"
        : existing.slotLabel,
    sessionCount: input.sessionCount ?? existing.sessionCount,
  };

  slotStore.put(updated);
  await txDone(tx);

  return {
    ...updated,
    courseCode: sub.courseCode,
    courseName: sub.courseName,
    facultyName: sub.facultyName,
  };
}

export async function deleteTimetableSlot(id: number): Promise<boolean> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_TIMETABLE_SLOTS, STORE_ATTENDANCE_LOGS],
    "readwrite"
  );
  const slotStore = tx.objectStore(STORE_TIMETABLE_SLOTS);
  const existing = (await reqToPromise(slotStore.get(id))) as
    | StoredTimetableSlot
    | undefined;
  if (!existing) {
    await txDone(tx);
    return false;
  }

  slotStore.delete(id);

  const logStore = tx.objectStore(STORE_ATTENDANCE_LOGS);
  const semLogs = (await reqToPromise(
    logStore.index("by_semesterId").getAll(existing.semesterId)
  )) as StoredAttendanceLog[];
  for (const log of semLogs) {
    if (log.timetableSlotId === id) {
      logStore.put({ ...log, timetableSlotId: null });
    }
  }

  await txDone(tx);
  return true;
}

export async function listLogs(filters: {
  semesterId?: number;
  subjectId?: number;
  date?: string;
  status?: AttendanceStatus;
  search?: string;
}): Promise<AttendanceLog[]> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_ATTENDANCE_LOGS, STORE_SUBJECTS],
    "readonly"
  );
  const logStore = tx.objectStore(STORE_ATTENDANCE_LOGS);

  let rawLogs: StoredAttendanceLog[];
  if (filters.subjectId !== undefined) {
    rawLogs = (await reqToPromise(
      logStore.index("by_subjectId").getAll(filters.subjectId)
    )) as StoredAttendanceLog[];
  } else if (filters.semesterId !== undefined) {
    rawLogs = (await reqToPromise(
      logStore.index("by_semesterId").getAll(filters.semesterId)
    )) as StoredAttendanceLog[];
  } else {
    rawLogs = (await reqToPromise(logStore.getAll())) as StoredAttendanceLog[];
  }

  const subjects = (await reqToPromise(
    tx.objectStore(STORE_SUBJECTS).getAll()
  )) as StoredSubject[];
  await txDone(tx);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const q = filters.search?.trim().toLowerCase() ?? "";

  const filtered = rawLogs.filter((log) => {
    if (
      filters.semesterId !== undefined &&
      log.semesterId !== filters.semesterId
    ) {
      return false;
    }
    if (filters.subjectId !== undefined && log.subjectId !== filters.subjectId) {
      return false;
    }
    if (filters.date !== undefined && log.logDate !== filters.date) {
      return false;
    }
    if (filters.status !== undefined && log.status !== filters.status) {
      return false;
    }
    if (q) {
      const matched =
        log.logDate.toLowerCase().includes(q) ||
        log.note.toLowerCase().includes(q) ||
        log.slotLabel.toLowerCase().includes(q);
      if (!matched) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (a.logDate !== b.logDate) return b.logDate.localeCompare(a.logDate);
    return b.id - a.id;
  });

  return filtered.map((log) => {
    const sub = subjectMap.get(log.subjectId);
    return {
      ...log,
      sessionCount: log.sessionCount ?? 1,
      courseCode: sub?.courseCode,
      courseName: sub?.courseName,
      facultyName: sub?.facultyName,
    };
  });
}

export async function getLogById(id: number): Promise<AttendanceLog | null> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_ATTENDANCE_LOGS, STORE_SUBJECTS],
    "readonly"
  );
  const log = (await reqToPromise(
    tx.objectStore(STORE_ATTENDANCE_LOGS).get(id)
  )) as StoredAttendanceLog | undefined;
  if (!log) {
    await txDone(tx);
    return null;
  }
  const sub = (await reqToPromise(
    tx.objectStore(STORE_SUBJECTS).get(log.subjectId)
  )) as StoredSubject | undefined;
  await txDone(tx);

  return {
    ...log,
    sessionCount: log.sessionCount ?? 1,
    courseCode: sub?.courseCode,
    courseName: sub?.courseName,
    facultyName: sub?.facultyName,
  };
}

export async function createOrUpsertLog(input: {
  subjectId: number;
  timetableSlotId?: number | null;
  logDate: string;
  slotLabel?: string;
  status: AttendanceStatus;
  sessionCount?: number;
  note?: string;
}): Promise<AttendanceLog> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_SUBJECTS, STORE_TIMETABLE_SLOTS, STORE_ATTENDANCE_LOGS],
    "readwrite"
  );
  const subStore = tx.objectStore(STORE_SUBJECTS);
  const slotStore = tx.objectStore(STORE_TIMETABLE_SLOTS);
  const logStore = tx.objectStore(STORE_ATTENDANCE_LOGS);

  const subject = (await reqToPromise(subStore.get(input.subjectId))) as
    | StoredSubject
    | undefined;
  if (!subject) {
    throw new Error("Subject not found");
  }

  let resolvedSlotLabel = (input.slotLabel ?? "").trim();
  let resolvedSessionCount = input.sessionCount;
  const timestamp = nowIso();

  if (input.timetableSlotId !== undefined && input.timetableSlotId !== null) {
    const slot = (await reqToPromise(
      slotStore.get(input.timetableSlotId)
    )) as StoredTimetableSlot | undefined;
    if (!slot || slot.subjectId !== input.subjectId) {
      throw new Error("Invalid timetable slot for subject");
    }

    if (!resolvedSlotLabel) {
      resolvedSlotLabel = formatSlotLabel(slot);
    }
    if (resolvedSessionCount === undefined) {
      resolvedSessionCount = slot.sessionCount ?? 1;
    }

    const existingMatches = (await reqToPromise(
      logStore
        .index("by_slot_date")
        .getAll([input.timetableSlotId, input.logDate])
    )) as StoredAttendanceLog[];
    const existing = existingMatches[0];

    if (existing) {
      const updated: StoredAttendanceLog = {
        ...existing,
        status: input.status,
        sessionCount: resolvedSessionCount ?? existing.sessionCount ?? 1,
        note: input.note !== undefined ? input.note.trim() : existing.note,
        slotLabel: resolvedSlotLabel,
        updatedAt: timestamp,
      };
      logStore.put(updated);
      await txDone(tx);
      return {
        ...updated,
        courseCode: subject.courseCode,
        courseName: subject.courseName,
        facultyName: subject.facultyName,
      };
    }
  }

  const newRecord = {
    semesterId: subject.semesterId,
    subjectId: input.subjectId,
    timetableSlotId: input.timetableSlotId ?? null,
    logDate: input.logDate,
    slotLabel: resolvedSlotLabel,
    status: input.status,
    sessionCount: resolvedSessionCount ?? 1,
    note: (input.note ?? "").trim(),
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const newId = Number(await reqToPromise(logStore.add(newRecord)));
  await txDone(tx);

  return {
    id: newId,
    ...newRecord,
    courseCode: subject.courseCode,
    courseName: subject.courseName,
    facultyName: subject.facultyName,
  };
}

export async function updateLog(
  id: number,
  input: Partial<{
    logDate: string;
    slotLabel: string;
    status: AttendanceStatus;
    sessionCount: number;
    note: string;
  }>
): Promise<AttendanceLog | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_ATTENDANCE_LOGS, "readwrite");
  const logStore = tx.objectStore(STORE_ATTENDANCE_LOGS);
  const existing = (await reqToPromise(logStore.get(id))) as
    | StoredAttendanceLog
    | undefined;
  if (!existing) {
    await txDone(tx);
    return null;
  }

  const updated: StoredAttendanceLog = {
    ...existing,
    logDate: input.logDate ?? existing.logDate,
    slotLabel:
      input.slotLabel !== undefined ? input.slotLabel.trim() : existing.slotLabel,
    status: input.status ?? existing.status,
    sessionCount: input.sessionCount ?? existing.sessionCount ?? 1,
    note: input.note !== undefined ? input.note.trim() : existing.note,
    updatedAt: nowIso(),
  };

  logStore.put(updated);
  await txDone(tx);
  return getLogById(id);
}

export async function deleteLog(id: number): Promise<boolean> {
  const db = await openDb();
  const tx = db.transaction(STORE_ATTENDANCE_LOGS, "readwrite");
  const logStore = tx.objectStore(STORE_ATTENDANCE_LOGS);
  const existing = await reqToPromise(logStore.get(id));
  if (!existing) {
    await txDone(tx);
    return false;
  }
  logStore.delete(id);
  await txDone(tx);
  return true;
}

export async function markAllScheduledPresent(
  semesterId: number,
  logDate: string,
  dayOfWeek: number
): Promise<AttendanceLog[]> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_TIMETABLE_SLOTS, STORE_ATTENDANCE_LOGS, STORE_SUBJECTS],
    "readwrite"
  );
  const slotStore = tx.objectStore(STORE_TIMETABLE_SLOTS);
  const logStore = tx.objectStore(STORE_ATTENDANCE_LOGS);
  const subStore = tx.objectStore(STORE_SUBJECTS);

  const semSlots = (await reqToPromise(
    slotStore.index("by_semesterId").getAll(semesterId)
  )) as StoredTimetableSlot[];
  const daySlots = semSlots
    .filter((s) => s.dayOfWeek === dayOfWeek)
    .sort((a, b) => {
      if (a.startTime !== b.startTime)
        return a.startTime.localeCompare(b.startTime);
      return a.id - b.id;
    });

  const subjects = (await reqToPromise(
    subStore.index("by_semesterId").getAll(semesterId)
  )) as StoredSubject[];
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const createdLogs: AttendanceLog[] = [];
  const timestamp = nowIso();

  for (const slot of daySlots) {
    const existingMatches = (await reqToPromise(
      logStore.index("by_slot_date").getAll([slot.id, logDate])
    )) as StoredAttendanceLog[];
    if (existingMatches.length > 0) continue;

    const record = {
      semesterId,
      subjectId: slot.subjectId,
      timetableSlotId: slot.id,
      logDate,
      slotLabel: formatSlotLabel(slot),
      status: "PRESENT" as const,
      sessionCount: slot.sessionCount ?? 1,
      note: "",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const newId = Number(await reqToPromise(logStore.add(record)));
    const sub = subjectMap.get(slot.subjectId);
    createdLogs.push({
      id: newId,
      ...record,
      courseCode: sub?.courseCode,
      courseName: sub?.courseName,
      facultyName: sub?.facultyName,
    });
  }

  await txDone(tx);
  return createdLogs;
}

function getLocalTodayDateAndDay(): { todayDate: string; dayOfWeek: number } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return {
    todayDate: `${y}-${m}-${d}`,
    dayOfWeek: now.getDay(),
  };
}

export async function getWorkspaceState(
  requestedSemesterId?: number
): Promise<WorkspaceState> {
  const settings = await getSettings();
  const semesters = await listSemesters();

  let activeSemester: Semester | null = null;
  if (requestedSemesterId !== undefined) {
    activeSemester =
      semesters.find((s) => s.id === requestedSemesterId) ?? null;
  }
  if (!activeSemester && settings.activeSemesterId !== null) {
    activeSemester =
      semesters.find((s) => s.id === settings.activeSemesterId) ?? null;
  }
  if (!activeSemester && semesters.length > 0) {
    activeSemester =
      semesters.find((s) => !s.isArchived) ?? semesters[0] ?? null;
  }

  const [subjects, timetableSlots] = activeSemester
    ? await Promise.all([
        listSubjectsWithStats(activeSemester.id, settings),
        listTimetableSlots(activeSemester.id),
      ])
    : [[], []];

  let todayUnloggedCount = 0;
  if (activeSemester && timetableSlots.length > 0) {
    const { todayDate, dayOfWeek } = getLocalTodayDateAndDay();
    const todaySlots = timetableSlots.filter((s) => s.dayOfWeek === dayOfWeek);
    if (todaySlots.length > 0) {
      const todayLogs = await listLogs({
        semesterId: activeSemester.id,
        date: todayDate,
      });
      const loggedSlotIds = new Set(
        todayLogs
          .map((l) => l.timetableSlotId)
          .filter((id): id is number => id !== null)
      );
      todayUnloggedCount = todaySlots.filter(
        (s) => !loggedSlotIds.has(s.id)
      ).length;
    }
  }

  const overallStats = computeSemesterStats(subjects, settings);

  return {
    settings,
    semesters,
    activeSemester,
    subjects,
    overallStats,
    timetableSlots,
    todayUnloggedCount,
  };
}

export async function exportJsonBackup(): Promise<BackupPayload> {
  const settings = await getSettings();
  const semesters = await listSemesters();

  const db = await openDb();
  const tx = db.transaction(
    [STORE_SUBJECTS, STORE_TIMETABLE_SLOTS, STORE_ATTENDANCE_LOGS],
    "readonly"
  );
  const subjects = (await reqToPromise(
    tx.objectStore(STORE_SUBJECTS).getAll()
  )) as StoredSubject[];
  const timetableSlots = (await reqToPromise(
    tx.objectStore(STORE_TIMETABLE_SLOTS).getAll()
  )) as StoredTimetableSlot[];
  const attendanceLogs = (await reqToPromise(
    tx.objectStore(STORE_ATTENDANCE_LOGS).getAll()
  )) as StoredAttendanceLog[];
  await txDone(tx);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    semesters,
    subjects: [...subjects]
      .sort((a, b) => a.id - b.id)
      .map((r) => ({
        id: r.id,
        semesterId: r.semesterId,
        courseCode: r.courseCode,
        courseName: r.courseName,
        facultyName: r.facultyName,
        plannedSessions: r.plannedSessions,
        excludeFromOverall: Boolean(r.excludeFromOverall),
        openingPresent: r.openingPresent,
        openingAbsent: r.openingAbsent,
        openingOdMl: r.openingOdMl,
        openingNotEntered: r.openingNotEntered,
        createdAt: r.createdAt,
      })),
    timetableSlots: [...timetableSlots]
      .sort((a, b) => a.id - b.id)
      .map((r) => ({
        id: r.id,
        semesterId: r.semesterId,
        subjectId: r.subjectId,
        dayOfWeek: r.dayOfWeek,
        startTime: r.startTime,
        endTime: r.endTime,
        slotLabel: r.slotLabel,
        sessionCount: r.sessionCount ?? 1,
      })),
    attendanceLogs: [...attendanceLogs]
      .sort((a, b) => a.id - b.id)
      .map((r) => ({
        id: r.id,
        semesterId: r.semesterId,
        subjectId: r.subjectId,
        timetableSlotId: r.timetableSlotId,
        logDate: r.logDate,
        slotLabel: r.slotLabel,
        status: r.status,
        sessionCount: r.sessionCount ?? 1,
        note: r.note,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
  };
}

function escapeCsvCell(
  value: string | number | null | undefined,
  neutralizeFormula = true
): string {
  let str = value === null || value === undefined ? "" : String(value);
  if (
    neutralizeFormula &&
    typeof value === "string" &&
    /^[\s]*[=+\-@\t\r]/.test(str)
  ) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportSemesterCsv(semesterId: number): Promise<string> {
  const settings = await getSettings();
  const semesters = await listSemesters();
  const sem = semesters.find((s) => s.id === semesterId);
  if (!sem) {
    throw new Error("Semester not found");
  }

  const subjects = await listSubjectsWithStats(semesterId, settings);
  const overall = computeSemesterStats(subjects, settings);

  const lines: string[] = [];
  lines.push(
    [
      "Course Code",
      "Course Name",
      "Faculty",
      "Planned Sessions",
      "Present",
      "Absent",
      "OD/ML",
      "Not Entered",
      "Cancelled",
      "Total Held",
      "Strict %",
      "Present + OD/ML %",
    ].join(",")
  );

  for (const s of subjects) {
    lines.push(
      [
        escapeCsvCell(s.courseCode),
        escapeCsvCell(s.courseName),
        escapeCsvCell(s.facultyName),
        escapeCsvCell(s.plannedSessions ?? ""),
        s.stats.present,
        s.stats.absent,
        s.stats.odMl,
        s.stats.notEntered,
        s.stats.cancelled,
        s.stats.totalHeld,
        escapeCsvCell(formatPercentage(s.stats.strictPercentage), false),
        escapeCsvCell(formatPercentage(s.stats.odMlPercentage), false),
      ].join(",")
    );
  }

  lines.push(
    [
      "TOTAL",
      escapeCsvCell(sem.name),
      "",
      "",
      overall.present,
      overall.absent,
      overall.odMl,
      overall.notEntered,
      overall.cancelled,
      overall.totalHeld,
      escapeCsvCell(formatPercentage(overall.strictPercentage), false),
      escapeCsvCell(formatPercentage(overall.odMlPercentage), false),
    ].join(",")
  );

  const logs = await listLogs({ semesterId });
  if (logs.length > 0) {
    lines.push("");
    lines.push("Date,Course Code,Course Name,Slot,Status,Sessions,Note");
    for (const log of logs) {
      lines.push(
        [
          escapeCsvCell(log.logDate),
          escapeCsvCell(log.courseCode),
          escapeCsvCell(log.courseName),
          escapeCsvCell(log.slotLabel),
          escapeCsvCell(log.status),
          log.sessionCount,
          escapeCsvCell(log.note),
        ].join(",")
      );
    }
  }

  return lines.join("\n");
}

export async function importJsonBackup(payload: BackupPayload): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(
    [
      STORE_META,
      STORE_SEMESTERS,
      STORE_SUBJECTS,
      STORE_TIMETABLE_SLOTS,
      STORE_ATTENDANCE_LOGS,
    ],
    "readwrite"
  );

  const metaStore = tx.objectStore(STORE_META);
  const semStore = tx.objectStore(STORE_SEMESTERS);
  const subStore = tx.objectStore(STORE_SUBJECTS);
  const slotStore = tx.objectStore(STORE_TIMETABLE_SLOTS);
  const logStore = tx.objectStore(STORE_ATTENDANCE_LOGS);

  await Promise.all([
    reqToPromise(semStore.clear()),
    reqToPromise(subStore.clear()),
    reqToPromise(slotStore.clear()),
    reqToPromise(logStore.clear()),
  ]);

  for (const sem of payload.semesters) {
    semStore.put({
      id: sem.id,
      name: sem.name,
      academicYear: sem.academicYear,
      isArchived: Boolean(sem.isArchived),
      createdAt: sem.createdAt,
    });
  }

  for (const sub of payload.subjects) {
    subStore.put({
      id: sub.id,
      semesterId: sub.semesterId,
      courseCode: sub.courseCode,
      courseName: sub.courseName,
      facultyName: sub.facultyName,
      plannedSessions: sub.plannedSessions,
      excludeFromOverall: Boolean(sub.excludeFromOverall),
      openingPresent: sub.openingPresent,
      openingAbsent: sub.openingAbsent,
      openingOdMl: sub.openingOdMl,
      openingNotEntered: sub.openingNotEntered,
      createdAt: sub.createdAt,
    });
  }

  for (const slot of payload.timetableSlots) {
    slotStore.put({
      id: slot.id,
      semesterId: slot.semesterId,
      subjectId: slot.subjectId,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      slotLabel: slot.slotLabel,
      sessionCount: slot.sessionCount ?? 1,
    });
  }

  for (const log of payload.attendanceLogs) {
    logStore.put({
      id: log.id,
      semesterId: log.semesterId,
      subjectId: log.subjectId,
      timetableSlotId: log.timetableSlotId,
      logDate: log.logDate,
      slotLabel: log.slotLabel,
      status: log.status,
      sessionCount: log.sessionCount ?? 1,
      note: log.note,
      createdAt: log.createdAt,
      updatedAt: log.updatedAt,
    });
  }

  const validActiveSem = payload.semesters.some(
    (s) => s.id === payload.settings.activeSemesterId
  )
    ? payload.settings.activeSemesterId
    : payload.semesters[0]?.id ?? null;

  const restoredSettings: AppSettings = {
    minPercentage: payload.settings.minPercentage,
    targetPercentage: payload.settings.targetPercentage,
    includeOdMl: Boolean(payload.settings.includeOdMl),
    theme: payload.settings.theme === "dark" ? "dark" : "light",
    activeSemesterId: validActiveSem,
  };

  metaStore.put({ key: SETTINGS_KEY, value: restoredSettings });
  await txDone(tx);
  mirrorThemeToLocalStorage(restoredSettings.theme);
}

export async function importSharedTimetable(
  shared: SharedTimetablePayload
): Promise<{ semester: Semester; subjectCount: number; slotCount: number }> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_META, STORE_SEMESTERS, STORE_SUBJECTS, STORE_TIMETABLE_SLOTS],
    "readwrite"
  );

  const metaStore = tx.objectStore(STORE_META);
  const semStore = tx.objectStore(STORE_SEMESTERS);
  const subStore = tx.objectStore(STORE_SUBJECTS);
  const slotStore = tx.objectStore(STORE_TIMETABLE_SLOTS);

  const settingsRecord = (await reqToPromise(metaStore.get(SETTINGS_KEY))) as
    | { key: string; value: AppSettings }
    | undefined;
  const currentSettings = normalizeSettings(settingsRecord?.value);

  const timestamp = nowIso();
  const semRecord = {
    name: shared.name.trim(),
    academicYear: (shared.academicYear ?? "").trim(),
    isArchived: false,
    createdAt: timestamp,
  };

  const semesterId = Number(await reqToPromise(semStore.add(semRecord)));
  const createdSemester: Semester = { id: semesterId, ...semRecord };

  const createdSubjectIds: number[] = [];
  for (const sub of shared.subjects) {
    const subId = Number(
      await reqToPromise(
        subStore.add({
          semesterId,
          courseCode: sub.courseCode.trim().toUpperCase(),
          courseName: sub.courseName.trim(),
          facultyName: (sub.facultyName ?? "").trim(),
          plannedSessions: sub.plannedSessions ?? null,
          excludeFromOverall: Boolean(sub.excludeFromOverall),
          openingPresent: 0,
          openingAbsent: 0,
          openingOdMl: 0,
          openingNotEntered: 0,
          createdAt: timestamp,
        })
      )
    );
    createdSubjectIds.push(subId);
  }

  let slotCount = 0;
  for (const slot of shared.slots) {
    const subjectId = createdSubjectIds[slot.subjectIndex];
    if (!subjectId) continue;
    await reqToPromise(
      slotStore.add({
        semesterId,
        subjectId,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime.trim(),
        endTime: (slot.endTime ?? "").trim(),
        slotLabel: (slot.slotLabel ?? "Lecture").trim() || "Lecture",
        sessionCount: slot.sessionCount ?? 1,
      })
    );
    slotCount += 1;
  }

  metaStore.put({
    key: SETTINGS_KEY,
    value: { ...currentSettings, activeSemesterId: semesterId },
  });

  await txDone(tx);

  return {
    semester: createdSemester,
    subjectCount: createdSubjectIds.length,
    slotCount,
  };
}

export async function clearAllLocalData(): Promise<void> {
  await deleteDb();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }
  if (typeof document !== "undefined") {
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "light";
  }
}
