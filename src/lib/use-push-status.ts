"use client";

// Shared "what's this browser's push status" hook, used by the Account
// page's notification card (NotificationSettings.tsx) and the Home
// dashboard's one-time "Turn on game alerts" card (GameAlertsCard.tsx), so
// both read status the same way. See web-push-client.ts for the underlying
// checks and the subscribe flow.

import { useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getPushStatus, type PushStatus } from "@/lib/web-push-client";
import { useRemembered } from "@/lib/use-remembered";

export type { PushStatus };

export function usePushStatus(): {
  status: PushStatus;
  /** The browser holds a subscription the server failed to re-save on the last check. */
  resaveFailed: boolean;
  refresh: () => Promise<void>;
  /** Set the status directly (e.g. right after a subscribe/unsubscribe action). */
  setStatus: (status: PushStatus) => void;
} {
  const supabase = createSupabaseBrowserClient();
  const [status, setStatus] = useRemembered<PushStatus>("alerts", "checking");
  const [resaveFailed, setResaveFailed] = useState(false);

  const refresh = useCallback(async () => {
    const result = await getPushStatus(supabase);
    setStatus(result.status);
    setResaveFailed(Boolean(result.resaveFailed));
  }, [supabase, setStatus]);

  useEffect(() => {
    // Browser-only checks; deferred so it never runs during SSR/hydration.
    const id = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(id);
  }, [refresh]);

  return { status, resaveFailed, refresh, setStatus };
}
