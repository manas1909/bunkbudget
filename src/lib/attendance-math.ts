export type AttendanceStatus =
  | "PRESENT"
  | "ABSENT"
  | "OD_ML"
  | "NOT_ENTERED"
  | "CANCELLED";

export type MarginBand = "safe" | "warning" | "danger" | "no_data";

export interface MarginResult {
  state: "no_data" | "above_min" | "below_min";
  band: MarginBand;
  safeToMiss: number;
  mustAttendForMin: number;
  mustAttendForTarget: number;
}

export interface LogCounts {
  present: number;
  absent: number;
  odMl: number;
  notEntered: number;
  cancelled: number;
}

export interface SubjectBase {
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

export interface PolicySettings {
  minPercentage: number;
  targetPercentage: number;
  includeOdMl: boolean;
}

export interface SubjectStats {
  present: number;
  absent: number;
  odMl: number;
  notEntered: number;
  cancelled: number;
  totalHeld: number;
  strictPercentage: number | null;
  odMlPercentage: number | null;
  activePercentage: number | null;
  margin: MarginResult;
  hasOpeningBalance: boolean;
}

export interface SubjectWithStats extends SubjectBase {
  stats: SubjectStats;
}

export interface SemesterStats {
  present: number;
  absent: number;
  odMl: number;
  notEntered: number;
  cancelled: number;
  totalHeld: number;
  strictPercentage: number | null;
  odMlPercentage: number | null;
  activePercentage: number | null;
  margin: MarginResult;
  atRiskCount: number;
  safeSubjectCount: number;
  borderlineSubjectCount: number;
  noDataSubjectCount: number;
  heldSubjectCount: number;
  countedSubjectCount: number;
  excludedSubjectCount: number;
}

export function calculatePercentage(
  numerator: number,
  denominator: number
): number | null {
  if (denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

export function formatPercentage(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "--";
  return `${value.toFixed(2)}%`;
}

export function calculateMargin(
  effectivePresent: number,
  totalHeld: number,
  minThreshold: number,
  targetThreshold: number
): MarginResult {
  if (totalHeld <= 0) {
    return {
      state: "no_data",
      band: "no_data",
      safeToMiss: 0,
      mustAttendForMin: 0,
      mustAttendForTarget: 0,
    };
  }

  const pct = (effectivePresent / totalHeld) * 100;
  const eps = 1e-9;

  if (pct + eps >= minThreshold) {
    const safeToMiss =
      minThreshold <= 0
        ? 0
        : Math.max(
            0,
            Math.floor((effectivePresent * 100) / minThreshold - totalHeld + eps)
          );

    let mustAttendForTarget = 0;
    if (targetThreshold > minThreshold && pct + eps < targetThreshold) {
      if (targetThreshold >= 100) {
        mustAttendForTarget = effectivePresent < totalHeld ? Infinity : 0;
      } else {
        mustAttendForTarget = Math.max(
          1,
          Math.ceil(
            (targetThreshold * totalHeld - effectivePresent * 100) /
              (100 - targetThreshold) -
              eps
          )
        );
      }
    }

    const band: MarginBand =
      pct + eps < targetThreshold || safeToMiss === 0 ? "warning" : "safe";

    return {
      state: "above_min",
      band,
      safeToMiss,
      mustAttendForMin: 0,
      mustAttendForTarget,
    };
  }

  let mustAttendForMin: number;
  if (minThreshold >= 100) {
    mustAttendForMin = effectivePresent < totalHeld ? Infinity : 0;
  } else {
    mustAttendForMin = Math.max(
      1,
      Math.ceil(
        (minThreshold * totalHeld - effectivePresent * 100) /
          (100 - minThreshold) -
          eps
      )
    );
  }

  let mustAttendForTarget = mustAttendForMin;
  if (targetThreshold > minThreshold) {
    if (targetThreshold >= 100) {
      mustAttendForTarget = Infinity;
    } else {
      mustAttendForTarget = Math.max(
        mustAttendForMin,
        Math.ceil(
          (targetThreshold * totalHeld - effectivePresent * 100) /
            (100 - targetThreshold) -
            eps
        )
      );
    }
  }

  return {
    state: "below_min",
    band: "danger",
    safeToMiss: 0,
    mustAttendForMin,
    mustAttendForTarget,
  };
}

export function computeSubjectStats(
  subject: Pick<
    SubjectBase,
    "openingPresent" | "openingAbsent" | "openingOdMl" | "openingNotEntered"
  >,
  logCounts: LogCounts,
  policy: PolicySettings
): SubjectStats {
  const present = subject.openingPresent + logCounts.present;
  const absent = subject.openingAbsent + logCounts.absent;
  const odMl = subject.openingOdMl + logCounts.odMl;
  const notEntered = subject.openingNotEntered + logCounts.notEntered;
  const cancelled = logCounts.cancelled;

  // Matches college ERP: totalHeld = Present + Absent + OD/ML.
  // NOT_ENTERED and CANCELLED are excluded from totalHeld.
  const totalHeld = present + absent + odMl;

  const strictPercentage = calculatePercentage(present, totalHeld);
  const odMlPercentage = calculatePercentage(present + odMl, totalHeld);
  const activePercentage = policy.includeOdMl
    ? odMlPercentage
    : strictPercentage;

  const effectivePresent = policy.includeOdMl ? present + odMl : present;
  const margin = calculateMargin(
    effectivePresent,
    totalHeld,
    policy.minPercentage,
    policy.targetPercentage
  );

  const hasOpeningBalance =
    subject.openingPresent > 0 ||
    subject.openingAbsent > 0 ||
    subject.openingOdMl > 0 ||
    subject.openingNotEntered > 0;

  return {
    present,
    absent,
    odMl,
    notEntered,
    cancelled,
    totalHeld,
    strictPercentage,
    odMlPercentage,
    activePercentage,
    margin,
    hasOpeningBalance,
  };
}

export function computeSemesterStats(
  subjects: SubjectWithStats[],
  policy: PolicySettings
): SemesterStats {
  let present = 0;
  let absent = 0;
  let odMl = 0;
  let notEntered = 0;
  let cancelled = 0;
  let totalHeld = 0;
  let atRiskCount = 0;
  let safeSubjectCount = 0;
  let borderlineSubjectCount = 0;
  let noDataSubjectCount = 0;
  let countedSubjectCount = 0;
  let excludedSubjectCount = 0;

  for (const s of subjects) {
    if (s.excludeFromOverall) {
      excludedSubjectCount += 1;
      continue;
    }
    countedSubjectCount += 1;
    present += s.stats.present;
    absent += s.stats.absent;
    odMl += s.stats.odMl;
    notEntered += s.stats.notEntered;
    cancelled += s.stats.cancelled;
    totalHeld += s.stats.totalHeld;
    if (s.stats.margin.band === "danger") {
      atRiskCount += 1;
    } else if (s.stats.margin.band === "warning") {
      borderlineSubjectCount += 1;
    } else if (s.stats.margin.band === "safe") {
      safeSubjectCount += 1;
    } else {
      noDataSubjectCount += 1;
    }
  }

  const heldSubjectCount =
    safeSubjectCount + borderlineSubjectCount + atRiskCount;

  const strictPercentage = calculatePercentage(present, totalHeld);
  const odMlPercentage = calculatePercentage(present + odMl, totalHeld);
  const activePercentage = policy.includeOdMl
    ? odMlPercentage
    : strictPercentage;

  const effectivePresent = policy.includeOdMl ? present + odMl : present;
  const margin = calculateMargin(
    effectivePresent,
    totalHeld,
    policy.minPercentage,
    policy.targetPercentage
  );

  return {
    present,
    absent,
    odMl,
    notEntered,
    cancelled,
    totalHeld,
    strictPercentage,
    odMlPercentage,
    activePercentage,
    margin,
    atRiskCount,
    safeSubjectCount,
    borderlineSubjectCount,
    noDataSubjectCount,
    heldSubjectCount,
    countedSubjectCount,
    excludedSubjectCount,
  };
}
