"use client";

import { OverviewClient } from "@/components/OverviewClient";
import {
  WorkspaceErrorShell,
  WorkspaceLoadingShell,
} from "@/components/WorkspaceLoader";
import { useWorkspaceState } from "@/lib/use-workspace";

export default function HomePage() {
  const { state, loading, error, refresh } = useWorkspaceState();

  if (loading) return <WorkspaceLoadingShell />;
  if (error) return <WorkspaceErrorShell message={error} onRetry={refresh} />;

  return <OverviewClient initialState={state} />;
}
