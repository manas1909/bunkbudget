"use client";

import { SettingsClient } from "@/components/SettingsClient";
import {
  WorkspaceErrorShell,
  WorkspaceLoadingShell,
} from "@/components/WorkspaceLoader";
import { useWorkspaceState } from "@/lib/use-workspace";

export default function SettingsPage() {
  const { state, loading, error, refresh } = useWorkspaceState();

  if (loading) return <WorkspaceLoadingShell />;
  if (error) return <WorkspaceErrorShell message={error} onRetry={refresh} />;

  return <SettingsClient initialState={state} />;
}
