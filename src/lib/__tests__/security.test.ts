import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseErpTableText } from "../erp-parser";
import { deleteDb, resetDbConnection } from "../idb";
import {
  clearAllLocalData,
  createOrUpsertLog,
  createSemester,
  createSubject,
  exportSemesterCsv,
  getWorkspaceState,
} from "../repository";
import {
  decodeSharedTimetable,
  encodeSharedTimetable,
} from "../share-timetable";
import { backupPayloadSchema, stripUnsafeChars } from "../validation";

beforeEach(async () => {
  await deleteDb();
});

afterEach(async () => {
  resetDbConnection();
  await deleteDb();
});

function makeValidBackup() {
  return {
    version: 1 as const,
    exportedAt: "2026-11-29T10:00:00.000Z",
    settings: {
      minPercentage: 75,
      targetPercentage: 80,
      includeOdMl: false,
      theme: "light" as const,
      activeSemesterId: 1,
    },
    semesters: [
      {
        id: 1,
        name: "Sem 4",
        academicYear: "2026-27",
        isArchived: false,
        createdAt: "2026-11-01 09:00:00",
      },
    ],
    subjects: [
      {
        id: 10,
        semesterId: 1,
        courseCode: "CS24205",
        courseName: "Computer Organization",
        facultyName: "Dr. Rao",
        plannedSessions: 60,
        excludeFromOverall: false,
        openingPresent: 0,
        openingAbsent: 0,
        openingOdMl: 0,
        openingNotEntered: 0,
        createdAt: "2026-11-01 09:00:00",
      },
    ],
    timetableSlots: [
      {
        id: 100,
        semesterId: 1,
        subjectId: 10,
        dayOfWeek: 1,
        startTime: "09:00",
        endTime: "10:00",
        slotLabel: "Lecture",
        sessionCount: 1,
      },
    ],
    attendanceLogs: [
      {
        id: 1000,
        semesterId: 1,
        subjectId: 10,
        timetableSlotId: 100,
        logDate: "2026-11-23",
        slotLabel: "09:00–10:00 · Lecture",
        status: "PRESENT" as const,
        sessionCount: 1,
        note: "Clean note",
        createdAt: "2026-11-23 09:00:00",
        updatedAt: "2026-11-23 09:00:00",
      },
    ],
  };
}

describe("Security hardening & abuse cases", () => {
  it("neutralizes spreadsheet formula triggers in CSV export while keeping percentages clean", async () => {
    const sem = await createSemester({ name: "=HYPERLINK(\"http://evil\")" });
    const sub = await createSubject({
      semesterId: sem.id,
      courseCode: "+CMD",
      courseName: "-1+1",
      facultyName: "  @SUM(A1:A5)",
    });
    await createOrUpsertLog({
      subjectId: sub.id,
      logDate: "2026-11-23",
      slotLabel: "\t=1+1",
      status: "PRESENT",
      note: "=cmd|' /C calc'!A0",
    });

    const csv = await exportSemesterCsv(sem.id);
    expect(csv).toContain("'+CMD");
    expect(csv).toContain("'-1+1");
    expect(csv).toContain("'@SUM(A1:A5)");
    expect(csv).toContain("'=1+1");
    expect(csv).toContain("\"'=HYPERLINK(\"\"http://evil\"\")\"");
    expect(csv).toContain("'=cmd|' /C calc'!A0");
    // Unmarked/no-data percentage placeholder should remain "--" when no data, or numeric when data exists
    expect(csv).toContain("100.00%");
    expect(csv).not.toContain("'100.00%");
  });

  it("rejects tampered, orphaned, duplicate-ID, and oversized backup payloads", () => {
    expect(backupPayloadSchema.safeParse(makeValidBackup()).success).toBe(true);

    // targetPercentage < minPercentage
    const badPolicy = makeValidBackup();
    badPolicy.settings.minPercentage = 85;
    badPolicy.settings.targetPercentage = 75;
    expect(backupPayloadSchema.safeParse(badPolicy).success).toBe(false);

    // Duplicate semester IDs
    const dupSem = makeValidBackup();
    dupSem.semesters.push({ ...dupSem.semesters[0], name: "Duplicate" });
    expect(backupPayloadSchema.safeParse(dupSem).success).toBe(false);

    // Orphaned subject.semesterId
    const orphanSub = makeValidBackup();
    orphanSub.subjects[0].semesterId = 999;
    expect(backupPayloadSchema.safeParse(orphanSub).success).toBe(false);

    // Cross-semester timetable slot
    const crossSlot = makeValidBackup();
    crossSlot.semesters.push({
      id: 2,
      name: "Sem 5",
      academicYear: "",
      isArchived: false,
      createdAt: "2026-11-01 09:00:00",
    });
    crossSlot.timetableSlots[0].semesterId = 2;
    expect(backupPayloadSchema.safeParse(crossSlot).success).toBe(false);

    // Orphaned timetableSlotId in log
    const orphanLogSlot = makeValidBackup();
    orphanLogSlot.attendanceLogs[0].timetableSlotId = 888;
    expect(backupPayloadSchema.safeParse(orphanLogSlot).success).toBe(false);

    // Oversized semesters array (> 50)
    const tooManySems = makeValidBackup();
    tooManySems.semesters = Array.from({ length: 51 }, (_, idx) => ({
      id: idx + 1,
      name: `Sem ${idx + 1}`,
      academicYear: "",
      isArchived: false,
      createdAt: "2026-11-01 09:00:00",
    }));
    expect(backupPayloadSchema.safeParse(tooManySems).success).toBe(false);

    // Oversized note (> 500 chars)
    const hugeNote = makeValidBackup();
    hugeNote.attendanceLogs[0].note = "x".repeat(501);
    expect(backupPayloadSchema.safeParse(hugeNote).success).toBe(false);
  });

  it("strips control and BiDi override characters and rejects corrupted deflate payloads", async () => {
    const dirty = "CS24205\u0000\u202E\u2066";
    expect(stripUnsafeChars(dirty)).toBe("CS24205");

    const token = await encodeSharedTimetable({
      name: "Sem\u202E 4\u0007",
      academicYear: "2026-27",
      subjects: [
        {
          courseCode: "CS24205",
          courseName: "Systems\u202E Lab",
          facultyName: "Dr.\u0000 Rao",
          plannedSessions: null,
          excludeFromOverall: false,
        },
      ],
      slots: [],
    });

    const decoded = await decodeSharedTimetable(token);
    expect(decoded.name).toBe("Sem 4");
    expect(decoded.subjects[0].courseName).toBe("Systems Lab");
    expect(decoded.subjects[0].facultyName).toBe("Dr. Rao");

    await expect(decodeSharedTimetable("v1z.AAAA")).rejects.toThrow();
  });

  it("bounds ERP table paste size, row count, and opening counts", () => {
    const hugeLine = "1\tCS24205\tComputer Org\t60\tDr. Rao\t99999\t88888\t1\t2\t99999\t50\t50\n";
    const oversizedPaste = hugeLine.repeat(3000); // > 200 KB
    const parsed = parseErpTableText(oversizedPaste);
    expect(parsed.length).toBeLessThanOrEqual(50);
    expect(parsed[0].openingPresent).toBe(500);
    expect(parsed[0].openingAbsent).toBe(500);
  });

  it("erases all on-device data completely with clearAllLocalData", async () => {
    const sem = await createSemester({ name: "Sem 4" });
    await createSubject({
      semesterId: sem.id,
      courseCode: "CS24205",
      courseName: "Computer Organization",
    });

    expect((await getWorkspaceState()).semesters).toHaveLength(1);
    await clearAllLocalData();

    const wiped = await getWorkspaceState();
    expect(wiped.semesters).toHaveLength(0);
    expect(wiped.subjects).toHaveLength(0);
    expect(wiped.activeSemester).toBeNull();
  });
});
