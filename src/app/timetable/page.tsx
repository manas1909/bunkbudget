"use client";

import { TimetableClient } from "@/components/TimetableClient";
import {
  WorkspaceErrorShell,
  WorkspaceLoadingShell,
} from "@/components/WorkspaceLoader";
import { useWorkspaceState } from "@/lib/use-workspace";

export default function TimetablePage() {
  const { state, loading, error, refresh } = useWorkspaceState();

  if (loading) return <WorkspaceLoadingShell />;
  if (error) return <WorkspaceErrorShell message={error} onRetry={refresh} />;

  return <TimetableClient initialState={state} />;
}
