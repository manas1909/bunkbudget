"use client";

import { TodayClient } from "@/components/TodayClient";
import {
  WorkspaceErrorShell,
  WorkspaceLoadingShell,
} from "@/components/WorkspaceLoader";
import { useWorkspaceState } from "@/lib/use-workspace";

export default function TodayPage() {
  const { state, loading, error, refresh } = useWorkspaceState();

  if (loading) return <WorkspaceLoadingShell />;
  if (error) return <WorkspaceErrorShell message={error} onRetry={refresh} />;

  return <TodayClient initialState={state} />;
}
