"use client";

import { useCallback, useEffect, useState } from "react";
import {
  EMPTY_WORKSPACE_STATE,
  getWorkspaceState,
  type WorkspaceState,
} from "@/lib/repository";
import { WORKSPACE_UPDATED_EVENT } from "@/components/ImportTimetableDialog";

export function useWorkspaceState(requestedSemesterId?: number) {
  const [state, setState] = useState<WorkspaceState>(EMPTY_WORKSPACE_STATE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const fresh = await getWorkspaceState(requestedSemesterId);
      setState(fresh);
      setError(null);
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle(
          "dark",
          fresh.settings.theme === "dark"
        );
        try {
          window.localStorage.setItem("bunkbudget-theme", fresh.settings.theme);
        } catch {
          // Ignore storage error
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load attendance data"
      );
    } finally {
      setLoading(false);
    }
  }, [requestedSemesterId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onUpdated = () => {
      void load();
    };
    window.addEventListener(WORKSPACE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(WORKSPACE_UPDATED_EVENT, onUpdated);
  }, [load]);

  return { state, setState, loading, error, refresh: load };
}
