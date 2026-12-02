import { describe, expect, it } from "vitest";
import { computeSemesterStats } from "../attendance-math";
import type { WorkspaceState } from "../repository";
import {
  buildSharedTimetableFromWorkspace,
  decodeSharedTimetable,
  encodeSharedTimetable,
} from "../share-timetable";

describe("shareable class timetable encoding", () => {
  it("encodes and decodes a workspace timetable while stripping all personal attendance data", async () => {
    const policy = {
      minPercentage: 75,
      targetPercentage: 80,
      includeOdMl: false,
    };

    const subjects = [
      {
        id: 11,
        semesterId: 2,
        courseCode: "CS24205",
        courseName: "Computer Organization",
        facultyName: "Dr. Dheeraj Bhardwaj",
        plannedSessions: 60,
        excludeFromOverall: false,
        openingPresent: 22,
        openingAbsent: 7,
        openingOdMl: 1,
        openingNotEntered: 2,
        createdAt: "2026-08-01",
        stats: {
          present: 22,
          absent: 7,
          odMl: 1,
          notEntered: 2,
          cancelled: 0,
          totalHeld: 30,
          strictPercentage: 73.33,
          odMlPercentage: 76.67,
          activePercentage: 73.33,
          margin: {
            state: "below_min" as const,
            band: "danger" as const,
            safeToMiss: 0,
            mustAttendForMin: 2,
            mustAttendForTarget: 10,
          },
          hasOpeningBalance: true,
        },
      },
    ];

    const state: WorkspaceState = {
      settings: { ...policy, theme: "light", activeSemesterId: 2 },
      semesters: [
        {
          id: 2,
          name: "CSE Sem 4",
          academicYear: "2026-27",
          isArchived: false,
          createdAt: "2026-08-01",
        },
      ],
      activeSemester: {
        id: 2,
        name: "CSE Sem 4",
        academicYear: "2026-27",
        isArchived: false,
        createdAt: "2026-08-01",
      },
      subjects,
      overallStats: computeSemesterStats(subjects, policy),
      timetableSlots: [
        {
          id: 99,
          semesterId: 2,
          subjectId: 11,
          dayOfWeek: 1,
          startTime: "09:00",
          endTime: "10:00",
          slotLabel: "Lecture",
          sessionCount: 1,
          courseCode: "CS24205",
          courseName: "Computer Organization",
        },
      ],
      todayUnloggedCount: 0,
    };

    const payload = buildSharedTimetableFromWorkspace(state);
    expect(payload).not.toHaveProperty("openingPresent");
    expect(JSON.stringify(payload)).not.toContain("22");

    const token = await encodeSharedTimetable(payload);
    expect(token.startsWith("v1z.") || token.startsWith("v1.")).toBe(true);

    const decoded = await decodeSharedTimetable(token);
    expect(decoded.name).toBe("CSE Sem 4");
    expect(decoded.academicYear).toBe("2026-27");
    expect(decoded.subjects).toHaveLength(1);
    expect(decoded.subjects[0].courseCode).toBe("CS24205");
    expect(decoded.slots).toHaveLength(1);
    expect(decoded.slots[0].subjectIndex).toBe(0);
    expect(decoded.slots[0].startTime).toBe("09:00");
  });

  it("rejects invalid, malformed, or oversized tokens", async () => {
    await expect(decodeSharedTimetable("")).rejects.toThrow();
    await expect(decodeSharedTimetable("v2.abc")).rejects.toThrow();
    await expect(decodeSharedTimetable("v1.not-valid-base64!")).rejects.toThrow();
    await expect(
      decodeSharedTimetable(`v1.${"A".repeat(20_000)}`)
    ).rejects.toThrow();
  });
});
