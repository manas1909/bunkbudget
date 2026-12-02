import { describe, expect, it } from "vitest";
import {
  calculateMargin,
  calculatePercentage,
  computeSemesterStats,
  computeSubjectStats,
  formatPercentage,
  type PolicySettings,
  type SubjectWithStats,
} from "../attendance-math";
import { applySubjectCountDelta, applyWorkspaceSubjectDelta } from "../optimistic";
import type { WorkspaceState } from "../repository";

const DEFAULT_POLICY: PolicySettings = {
  minPercentage: 75,
  targetPercentage: 80,
  includeOdMl: false,
};

describe("ERP attendance math (verified against erp-attendance.png)", () => {
  const erpRows = [
    { code: "CS24205", p: 30, a: 5, od: 0, ne: 0, expectedTotal: 35, expectedPct: "85.71%" },
    { code: "CS24201", p: 29, a: 6, od: 0, ne: 0, expectedTotal: 35, expectedPct: "82.86%" },
    { code: "CS24202", p: 8, a: 2, od: 0, ne: 0, expectedTotal: 10, expectedPct: "80.00%" },
    { code: "EC24203", p: 26, a: 4, od: 0, ne: 0, expectedTotal: 30, expectedPct: "86.67%" },
    { code: "EC24204", p: 8, a: 0, od: 0, ne: 0, expectedTotal: 8, expectedPct: "100.00%" },
    { code: "MA24205", p: 31, a: 3, od: 0, ne: 0, expectedTotal: 34, expectedPct: "91.18%" },
    { code: "CS24204", p: 25, a: 1, od: 0, ne: 0, expectedTotal: 26, expectedPct: "96.15%" },
    { code: "CS24203", p: 31, a: 3, od: 0, ne: 1, expectedTotal: 34, expectedPct: "91.18%" },
    { code: "MC24202", p: 8, a: 0, od: 0, ne: 0, expectedTotal: 8, expectedPct: "100.00%" },
    { code: "MT24131", p: 23, a: 5, od: 0, ne: 0, expectedTotal: 28, expectedPct: "82.14%" },
  ];

  it("matches all 10 ERP subject percentages and weighted semester total (219/248 = 88.31%)", () => {
    const subjects: SubjectWithStats[] = erpRows.map((row, idx) => {
      const stats = computeSubjectStats(
        {
          openingPresent: row.p,
          openingAbsent: row.a,
          openingOdMl: row.od,
          openingNotEntered: row.ne,
        },
        { present: 0, absent: 0, odMl: 0, notEntered: 0, cancelled: 0 },
        DEFAULT_POLICY
      );

      expect(stats.totalHeld).toBe(row.expectedTotal);
      expect(formatPercentage(stats.strictPercentage)).toBe(row.expectedPct);

      return {
        id: idx + 1,
        semesterId: 1,
        courseCode: row.code,
        courseName: row.code,
        facultyName: "Faculty",
        plannedSessions: 70,
        excludeFromOverall: false,
        openingPresent: row.p,
        openingAbsent: row.a,
        openingOdMl: row.od,
        openingNotEntered: row.ne,
        createdAt: "2026-01-01T00:00:00.000Z",
        stats,
      };
    });

    const sem = computeSemesterStats(subjects, DEFAULT_POLICY);
    expect(sem.present).toBe(219);
    expect(sem.absent).toBe(29);
    expect(sem.notEntered).toBe(1);
    expect(sem.totalHeld).toBe(248);
    expect(sem.countedSubjectCount).toBe(10);
    expect(sem.excludedSubjectCount).toBe(0);
    expect(sem.safeSubjectCount).toBe(9);
    expect(sem.borderlineSubjectCount).toBe(1);
    expect(sem.atRiskCount).toBe(0);
    expect(sem.heldSubjectCount).toBe(10);
    expect(formatPercentage(sem.strictPercentage)).toBe("88.31%");
  });

  it("matches erp-attendance2.png (156/167 = 93.41%) and handles excludeFromOverall", () => {
    const sem1Rows = [
      { code: "EC24101", p: 30, a: 1, ne: 0, exclude: false, pct: "96.77%" },
      { code: "EC24102", p: 11, a: 0, ne: 0, exclude: false, pct: "100.00%" },
      { code: "ME24101", p: 0, a: 0, ne: 0, exclude: true, pct: "--" },
      { code: "CH24101", p: 33, a: 2, ne: 0, exclude: false, pct: "94.29%" },
      { code: "CH24102", p: 9, a: 1, ne: 0, exclude: false, pct: "90.00%" },
      { code: "ME24102", p: 7, a: 2, ne: 0, exclude: false, pct: "77.78%" },
      { code: "CE24101", p: 14, a: 2, ne: 0, exclude: false, pct: "87.50%" },
      { code: "MA24101", p: 31, a: 3, ne: 0, exclude: false, pct: "91.18%" },
      { code: "MC24102", p: 11, a: 0, ne: 0, exclude: true, pct: "100.00%" },
      { code: "PE24102", p: 10, a: 0, ne: 0, exclude: false, pct: "100.00%" },
    ];

    const subjects: SubjectWithStats[] = sem1Rows.map((row, idx) => {
      const stats = computeSubjectStats(
        {
          openingPresent: row.p,
          openingAbsent: row.a,
          openingOdMl: 0,
          openingNotEntered: row.ne,
        },
        { present: 0, absent: 0, odMl: 0, notEntered: 0, cancelled: 0 },
        DEFAULT_POLICY
      );
      expect(formatPercentage(stats.strictPercentage)).toBe(row.pct);
      return {
        id: idx + 1,
        semesterId: 1,
        courseCode: row.code,
        courseName: row.code,
        facultyName: "Faculty",
        plannedSessions: null,
        excludeFromOverall: row.exclude,
        openingPresent: row.p,
        openingAbsent: row.a,
        openingOdMl: 0,
        openingNotEntered: row.ne,
        createdAt: "2026-01-01T00:00:00.000Z",
        stats,
      };
    });

    // Without exclusions -> 156/167 = 93.41%
    const fullSem = computeSemesterStats(
      subjects.map((s) => ({ ...s, excludeFromOverall: false })),
      DEFAULT_POLICY
    );
    expect(fullSem.present).toBe(156);
    expect(fullSem.absent).toBe(11);
    expect(fullSem.totalHeld).toBe(167);
    expect(formatPercentage(fullSem.strictPercentage)).toBe("93.41%");

    // With ME24101 & MC24102 excluded -> 145/156 = 92.95%
    const filteredSem = computeSemesterStats(subjects, DEFAULT_POLICY);
    expect(filteredSem.countedSubjectCount).toBe(8);
    expect(filteredSem.excludedSubjectCount).toBe(2);
    expect(filteredSem.present).toBe(145);
    expect(filteredSem.totalHeld).toBe(156);
    expect(formatPercentage(filteredSem.strictPercentage)).toBe("92.95%");
  });

  it("keeps clean math for erp-attendance3.png even when ERP shows Present > Total or NE = A", () => {
    // PH24102: P=12, A=0, NE=1 -> clean totalHeld = 12, 100.00%
    const phLab = computeSubjectStats(
      { openingPresent: 12, openingAbsent: 0, openingOdMl: 0, openingNotEntered: 1 },
      { present: 0, absent: 0, odMl: 0, notEntered: 0, cancelled: 0 },
      DEFAULT_POLICY
    );
    expect(phLab.totalHeld).toBe(12);
    expect(phLab.notEntered).toBe(1);
    expect(formatPercentage(phLab.strictPercentage)).toBe("100.00%");
  });

  it("excludes NOT_ENTERED and CANCELLED from totalHeld", () => {
    const stats = computeSubjectStats(
      { openingPresent: 0, openingAbsent: 0, openingOdMl: 0, openingNotEntered: 0 },
      { present: 31, absent: 3, odMl: 0, notEntered: 5, cancelled: 4 },
      DEFAULT_POLICY
    );
    expect(stats.totalHeld).toBe(34);
    expect(formatPercentage(stats.strictPercentage)).toBe("91.18%");
  });

  it("distinguishes Strict % vs OD/ML % when includeOdMl is toggled", () => {
    const strictStats = computeSubjectStats(
      { openingPresent: 0, openingAbsent: 0, openingOdMl: 0, openingNotEntered: 0 },
      { present: 7, absent: 2, odMl: 1, notEntered: 0, cancelled: 0 },
      { ...DEFAULT_POLICY, includeOdMl: false }
    );
    expect(strictStats.totalHeld).toBe(10);
    expect(formatPercentage(strictStats.strictPercentage)).toBe("70.00%");
    expect(formatPercentage(strictStats.odMlPercentage)).toBe("80.00%");
    expect(formatPercentage(strictStats.activePercentage)).toBe("70.00%");
    expect(strictStats.margin.band).toBe("danger");
    expect(strictStats.margin.mustAttendForMin).toBe(2); // (7+2)/(10+2) = 9/12 = 75%

    const odStats = computeSubjectStats(
      { openingPresent: 0, openingAbsent: 0, openingOdMl: 0, openingNotEntered: 0 },
      { present: 7, absent: 2, odMl: 1, notEntered: 0, cancelled: 0 },
      { ...DEFAULT_POLICY, includeOdMl: true }
    );
    expect(formatPercentage(odStats.activePercentage)).toBe("80.00%");
    expect(odStats.margin.band).toBe("warning"); // 8/10 -> missing 1 drops to 8/11 = 72.73% (<75%)
    expect(odStats.margin.safeToMiss).toBe(0);
  });
});

describe("Margin calculator boundary cases", () => {
  it("handles zero totalHeld cleanly", () => {
    expect(calculatePercentage(0, 0)).toBeNull();
    expect(formatPercentage(null)).toBe("--");
    const m = calculateMargin(0, 0, 75, 80);
    expect(m.state).toBe("no_data");
    expect(m.band).toBe("no_data");
  });

  it("calculates exact safeToMiss at 75% threshold", () => {
    // 3/4 = 75.00% -> cannot miss any without dropping below 75%
    const exact = calculateMargin(3, 4, 75, 80);
    expect(exact.state).toBe("above_min");
    expect(exact.safeToMiss).toBe(0);
    expect(exact.band).toBe("warning");
    expect(exact.mustAttendForTarget).toBe(1); // 4/5 = 80%

    // 4/4 = 100% -> can miss 1 (4/5 = 80%), missing 2 drops to 4/6 = 66.67%
    const safe = calculateMargin(4, 4, 75, 80);
    expect(safe.safeToMiss).toBe(1);
    expect(safe.band).toBe("safe");

    // 8/10 = 80% -> floor(800/75 - 10) = floor(10.66 - 10) = 0
    const eighty = calculateMargin(8, 10, 75, 80);
    expect(eighty.safeToMiss).toBe(0);
    expect(eighty.band).toBe("warning");

    // 9/10 = 90% -> floor(900/75 - 10) = floor(12 - 10) = 2 (9/12 = 75%)
    const ninety = calculateMargin(9, 10, 75, 80);
    expect(ninety.safeToMiss).toBe(2);
    expect(ninety.band).toBe("safe");
  });

  it("calculates exact mustAttendForMin recovery counts", () => {
    // 2/3 = 66.67% -> need 1 to reach 3/4 = 75%
    const r1 = calculateMargin(2, 3, 75, 80);
    expect(r1.state).toBe("below_min");
    expect(r1.band).toBe("danger");
    expect(r1.mustAttendForMin).toBe(1);
    expect(r1.mustAttendForTarget).toBe(2); // 4/5 = 80%

    // 5/10 = 50% -> (75*10 - 500)/25 = 10 -> 15/20 = 75%
    const r2 = calculateMargin(5, 10, 75, 80);
    expect(r2.mustAttendForMin).toBe(10);
  });

  it("handles 100% minimum threshold gracefully", () => {
    const r = calculateMargin(4, 5, 100, 100);
    expect(r.mustAttendForMin).toBe(Infinity);
  });
});

describe("Optimistic state deltas", () => {
  it("applies +P, +A, and Undo deltas cleanly while respecting excludeFromOverall", () => {
    const sub1Stats = computeSubjectStats(
      { openingPresent: 15, openingAbsent: 5, openingOdMl: 0, openingNotEntered: 0 },
      { present: 0, absent: 0, odMl: 0, notEntered: 0, cancelled: 0 },
      DEFAULT_POLICY
    );
    const sub1: SubjectWithStats = {
      id: 1,
      semesterId: 1,
      courseCode: "BE24101",
      courseName: "Biological Science",
      facultyName: "Dr. Solanki",
      plannedSessions: null,
      excludeFromOverall: false,
      openingPresent: 15,
      openingAbsent: 5,
      openingOdMl: 0,
      openingNotEntered: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      stats: sub1Stats,
    };

    const sub2Stats = computeSubjectStats(
      { openingPresent: 9, openingAbsent: 0, openingOdMl: 0, openingNotEntered: 0 },
      { present: 0, absent: 0, odMl: 0, notEntered: 0, cancelled: 0 },
      DEFAULT_POLICY
    );
    const sub2: SubjectWithStats = {
      id: 2,
      semesterId: 1,
      courseCode: "MC24107",
      courseName: "NSS",
      facultyName: "Rajni Agarwal",
      plannedSessions: null,
      excludeFromOverall: true,
      openingPresent: 9,
      openingAbsent: 0,
      openingOdMl: 0,
      openingNotEntered: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      stats: sub2Stats,
    };

    // Single subject optimistic +1 present -> 16/21 = 76.19%
    const afterPresent = applySubjectCountDelta(sub1, { present: 1 }, DEFAULT_POLICY);
    expect(afterPresent.stats.present).toBe(16);
    expect(afterPresent.stats.totalHeld).toBe(21);
    expect(formatPercentage(afterPresent.stats.activePercentage)).toBe("76.19%");

    // Workspace state optimistic +1 absent on sub1 then undo
    const baseState: WorkspaceState = {
      settings: { ...DEFAULT_POLICY, theme: "light", activeSemesterId: 1 },
      semesters: [],
      activeSemester: null,
      subjects: [sub1, sub2],
      overallStats: computeSemesterStats([sub1, sub2], DEFAULT_POLICY),
      timetableSlots: [],
      todayUnloggedCount: 0,
    };

    const afterAbsent = applyWorkspaceSubjectDelta(baseState, 1, { absent: 1 });
    expect(afterAbsent.subjects[0].stats.absent).toBe(6);
    expect(formatPercentage(afterAbsent.overallStats.activePercentage)).toBe("71.43%");
    expect(afterAbsent.overallStats.excludedSubjectCount).toBe(1);

    const afterUndo = applyWorkspaceSubjectDelta(afterAbsent, 1, { absent: -1 });
    expect(afterUndo.subjects[0].stats.absent).toBe(5);
    expect(formatPercentage(afterUndo.overallStats.activePercentage)).toBe("75.00%");
  });
});
