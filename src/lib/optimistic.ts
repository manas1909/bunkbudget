import {
  calculateMargin,
  calculatePercentage,
  computeSemesterStats,
  type PolicySettings,
  type SubjectWithStats,
} from "./attendance-math";
import type { WorkspaceState } from "./repository";

export interface SubjectCountDelta {
  present?: number;
  absent?: number;
  odMl?: number;
  notEntered?: number;
  cancelled?: number;
}

export function applySubjectCountDelta(
  subject: SubjectWithStats,
  delta: SubjectCountDelta,
  policy: PolicySettings
): SubjectWithStats {
  const st = subject.stats;
  const present = Math.max(0, st.present + (delta.present ?? 0));
  const absent = Math.max(0, st.absent + (delta.absent ?? 0));
  const odMl = Math.max(0, st.odMl + (delta.odMl ?? 0));
  const notEntered = Math.max(0, st.notEntered + (delta.notEntered ?? 0));
  const cancelled = Math.max(0, st.cancelled + (delta.cancelled ?? 0));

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

  return {
    ...subject,
    stats: {
      ...st,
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
    },
  };
}

export function applyWorkspaceSubjectDelta(
  state: WorkspaceState,
  subjectId: number,
  delta: SubjectCountDelta
): WorkspaceState {
  const nextSubjects = state.subjects.map((sub) =>
    sub.id === subjectId
      ? applySubjectCountDelta(sub, delta, state.settings)
      : sub
  );
  return {
    ...state,
    subjects: nextSubjects,
    overallStats: computeSemesterStats(nextSubjects, state.settings),
  };
}
