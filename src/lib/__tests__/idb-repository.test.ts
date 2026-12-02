import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteDb, resetDbConnection } from "../idb";
import {
  bulkCreateSubjects,
  createOrUpsertLog,
  createSemester,
  createSubject,
  createTimetableSlot,
  deleteSemester,
  deleteTimetableSlot,
  exportJsonBackup,
  exportSemesterCsv,
  getWorkspaceState,
  importJsonBackup,
  importSharedTimetable,
  listLogs,
  markAllScheduledPresent,
  updateLog,
  updateSettings,
  updateSubject,
  updateTimetableSlot,
} from "../repository";

beforeEach(async () => {
  await deleteDb();
});

afterEach(async () => {
  resetDbConnection();
  await deleteDb();
});

describe("IndexedDB repository persistence & CRUD", () => {
  it("starts completely empty on first launch", async () => {
    const state = await getWorkspaceState();
    expect(state.semesters).toHaveLength(0);
    expect(state.activeSemester).toBeNull();
    expect(state.subjects).toHaveLength(0);
    expect(state.settings.minPercentage).toBe(75);
    expect(state.settings.targetPercentage).toBe(80);
    expect(state.settings.theme).toBe("light");
  });

  it("persists semesters, subjects with opening balances, timetable slots, and multi-slot same-day logs", async () => {
    const sem = await createSemester({
      name: "Semester 4",
      academicYear: "2026-27",
    });
    const sub = await createSubject({
      semesterId: sem.id,
      courseCode: "cs24205",
      courseName: "Computer Organization",
      facultyName: "Dr. Dheeraj Bhardwaj",
      plannedSessions: 70,
      openingPresent: 10,
      openingAbsent: 2,
    });

    expect(sub.courseCode).toBe("CS24205");
    expect(sub.stats.present).toBe(10);
    expect(sub.stats.absent).toBe(2);
    expect(sub.stats.totalHeld).toBe(12);

    const slot1 = await createTimetableSlot({
      semesterId: sem.id,
      subjectId: sub.id,
      dayOfWeek: 1,
      startTime: "09:00",
      endTime: "10:00",
      slotLabel: "Lecture",
    });

    const slot2 = await createTimetableSlot({
      semesterId: sem.id,
      subjectId: sub.id,
      dayOfWeek: 1,
      startTime: "14:00",
      endTime: "16:00",
      slotLabel: "Lab",
    });

    const log1 = await createOrUpsertLog({
      subjectId: sub.id,
      timetableSlotId: slot1.id,
      logDate: "2026-11-23",
      status: "PRESENT",
      note: "Sat in front row, pipelining lecture",
    });

    const log1Updated = await createOrUpsertLog({
      subjectId: sub.id,
      timetableSlotId: slot1.id,
      logDate: "2026-11-23",
      status: "ABSENT",
      note: "Marked absent by mistake - confirmed with friend",
    });
    expect(log1Updated.id).toBe(log1.id);

    await createOrUpsertLog({
      subjectId: sub.id,
      timetableSlotId: slot2.id,
      logDate: "2026-11-23",
      status: "PRESENT",
    });

    const bulk = await markAllScheduledPresent(sem.id, "2026-11-30", 1);
    expect(bulk).toHaveLength(2);

    await updateLog(log1.id, {
      status: "PRESENT",
      note: "Corrected after showing notes",
    });

    const logs = await listLogs({ subjectId: sub.id, status: "PRESENT" });
    expect(logs).toHaveLength(4);

    const state = await getWorkspaceState();
    expect(state.subjects[0].stats.present).toBe(14);
    expect(state.subjects[0].stats.absent).toBe(2);
    expect(state.subjects[0].stats.totalHeld).toBe(16);

    const csv = await exportSemesterCsv(sem.id);
    expect(csv).toContain("CS24205");
    expect(csv).toContain("Corrected after showing notes");

    // Deleting a slot sets timetableSlotId = null without deleting existing logs
    expect(await deleteTimetableSlot(slot1.id)).toBe(true);
    const logsAfterSlotDelete = await listLogs({ subjectId: sub.id });
    expect(logsAfterSlotDelete).toHaveLength(4);
    expect(
      logsAfterSlotDelete.find((l) => l.id === log1.id)?.timetableSlotId
    ).toBeNull();
  });

  it("exports and restores JSON backup cleanly across wiped state", async () => {
    const sem = await createSemester({ name: "Sem 3", academicYear: "2025-26" });
    const sub = await createSubject({
      semesterId: sem.id,
      courseCode: "MA24205",
      courseName: "Discrete Mathematics",
      facultyName: "Dr. Bhawna Agarwal",
    });
    await createOrUpsertLog({
      subjectId: sub.id,
      logDate: "2026-10-12",
      status: "PRESENT",
      note: "Graph theory quiz",
    });
    await updateSettings({
      minPercentage: 80,
      targetPercentage: 85,
      theme: "dark",
    });

    const backup = await exportJsonBackup();
    expect(backup.semesters).toHaveLength(1);
    expect(backup.attendanceLogs).toHaveLength(1);

    expect(await deleteSemester(sem.id)).toBe(true);
    expect((await getWorkspaceState()).semesters).toHaveLength(0);

    await importJsonBackup(backup);
    const restored = await getWorkspaceState();
    expect(restored.settings.minPercentage).toBe(80);
    expect(restored.settings.theme).toBe("dark");
    expect(restored.semesters).toHaveLength(1);
    expect(restored.subjects).toHaveLength(1);
    expect(restored.subjects[0].stats.present).toBe(1);
    expect((await listLogs({ subjectId: sub.id }))[0].note).toBe(
      "Graph theory quiz"
    );
  });

  it("supports sessionCount weighting on timetable slots, bulk mark, and manual logs", async () => {
    const sem = await createSemester({ name: "Sem 4" });
    const lab = await createSubject({
      semesterId: sem.id,
      courseCode: "CS24202",
      courseName: "DSA Lab",
    });

    const labSlot = await createTimetableSlot({
      semesterId: sem.id,
      subjectId: lab.id,
      dayOfWeek: 2,
      startTime: "14:00",
      endTime: "16:00",
      slotLabel: "Lab",
      sessionCount: 2,
    });
    expect(labSlot.sessionCount).toBe(2);

    const log1 = await createOrUpsertLog({
      subjectId: lab.id,
      timetableSlotId: labSlot.id,
      logDate: "2026-11-24",
      status: "PRESENT",
    });
    expect(log1.sessionCount).toBe(2);

    const bulk = await markAllScheduledPresent(sem.id, "2026-12-01", 2);
    expect(bulk).toHaveLength(1);
    expect(bulk[0].sessionCount).toBe(2);

    await createOrUpsertLog({
      subjectId: lab.id,
      logDate: "2026-12-02",
      status: "ABSENT",
      sessionCount: 3,
    });

    const state = await getWorkspaceState();
    expect(state.subjects[0].stats.present).toBe(4);
    expect(state.subjects[0].stats.absent).toBe(3);
    expect(state.subjects[0].stats.totalHeld).toBe(7);
  });

  it("bulk creates subjects and excludes audit courses from overall stats", async () => {
    const sem = await createSemester({ name: "Sem 1" });
    const created = await bulkCreateSubjects(sem.id, [
      {
        courseCode: "EC24101",
        courseName: "Basic Electronics",
        facultyName: "Mr. Ankur Agarwal",
        openingPresent: 30,
        openingAbsent: 1,
        excludeFromOverall: false,
      },
      {
        courseCode: "MC24102",
        courseName: "NSS",
        facultyName: "Dr. Ravindra Kumar",
        openingPresent: 11,
        openingAbsent: 0,
        excludeFromOverall: true,
      },
    ]);
    expect(created).toHaveLength(2);

    const state = await getWorkspaceState();
    expect(state.overallStats.countedSubjectCount).toBe(1);
    expect(state.overallStats.excludedSubjectCount).toBe(1);
    expect(state.overallStats.present).toBe(30);
    expect(state.overallStats.absent).toBe(1);

    await updateSubject(created[1].id, { excludeFromOverall: false });
    const nextState = await getWorkspaceState();
    expect(nextState.overallStats.countedSubjectCount).toBe(2);
    expect(nextState.overallStats.present).toBe(41);
  });

  it("imports a shared class timetable as a brand-new semester without touching existing semesters", async () => {
    const existingSem = await createSemester({ name: "Existing Sem 3" });
    await createSubject({
      semesterId: existingSem.id,
      courseCode: "CS23101",
      courseName: "Old Subject",
      openingPresent: 20,
      openingAbsent: 5,
    });

    const imported = await importSharedTimetable({
      name: "CSE Sem 4 Section A",
      academicYear: "2026-27",
      subjects: [
        {
          courseCode: "CS24201",
          courseName: "Operating Systems",
          facultyName: "Dr. Rao",
          plannedSessions: 45,
          excludeFromOverall: false,
        },
        {
          courseCode: "MC24200",
          courseName: "NSS Activity",
          facultyName: "",
          plannedSessions: null,
          excludeFromOverall: true,
        },
      ],
      slots: [
        {
          subjectIndex: 0,
          dayOfWeek: 1,
          startTime: "09:00",
          endTime: "10:00",
          slotLabel: "Lecture",
          sessionCount: 1,
        },
        {
          subjectIndex: 0,
          dayOfWeek: 3,
          startTime: "14:00",
          endTime: "16:00",
          slotLabel: "Lab",
          sessionCount: 2,
        },
      ],
    });

    expect(imported.subjectCount).toBe(2);
    expect(imported.slotCount).toBe(2);

    const state = await getWorkspaceState();
    expect(state.semesters).toHaveLength(2);
    expect(state.activeSemester?.id).toBe(imported.semester.id);
    expect(state.subjects).toHaveLength(2);
    expect(state.subjects[0].stats.present).toBe(0);
    expect(state.subjects[0].stats.absent).toBe(0);
    expect(state.subjects[0].stats.totalHeld).toBe(0);
    expect(state.subjects[1].excludeFromOverall).toBe(true);
    expect(state.timetableSlots).toHaveLength(2);

    // Confirm existing semester remained untouched
    const oldState = await getWorkspaceState(existingSem.id);
    expect(oldState.subjects).toHaveLength(1);
    expect(oldState.subjects[0].stats.present).toBe(20);
  });

  it("updates timetable slots inline while preserving linked attendance logs", async () => {
    const sem = await createSemester({ name: "Sem 5" });
    const sub1 = await createSubject({
      semesterId: sem.id,
      courseCode: "CS301",
      courseName: "Operating Systems",
    });
    const sub2 = await createSubject({
      semesterId: sem.id,
      courseCode: "CS302",
      courseName: "OS Lab",
    });

    const slot = await createTimetableSlot({
      semesterId: sem.id,
      subjectId: sub1.id,
      dayOfWeek: 2,
      startTime: "10:00",
      endTime: "11:00",
      slotLabel: "Lecture",
      sessionCount: 1,
    });

    await createOrUpsertLog({
      subjectId: sub1.id,
      timetableSlotId: slot.id,
      logDate: "2026-12-01",
      status: "PRESENT",
    });

    const updated = await updateTimetableSlot(slot.id, {
      subjectId: sub2.id,
      startTime: "14:00",
      endTime: "16:00",
      slotLabel: "Lab",
      sessionCount: 2,
    });

    expect(updated).not.toBeNull();
    expect(updated?.courseCode).toBe("CS302");
    expect(updated?.startTime).toBe("14:00");
    expect(updated?.endTime).toBe("16:00");
    expect(updated?.slotLabel).toBe("Lab");
    expect(updated?.sessionCount).toBe(2);

    const logs = await listLogs({ subjectId: sub1.id });
    expect(logs).toHaveLength(1);
    expect(logs[0].timetableSlotId).toBe(slot.id);
  });
});
