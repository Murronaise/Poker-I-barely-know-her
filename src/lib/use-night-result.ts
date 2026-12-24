"use client";

import { useEffect, useState } from "react";
import { fetchNightResult, type NightResult } from "./night-result";
import { createSupabaseBrowserClient } from "./supabase/client";

/** Who won, once `ended`. Null until it's known, and if it can't be read. */
export function useNightResult(gameId: string, ended: boolean): NightResult | null {
  const [found, setFound] = useState<{ id: string; result: NightResult | null } | null>(null);
  useEffect(() => {
    if (!ended || !gameId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async (triesLeft: number) => {
      try {
        const result = await fetchNightResult(createSupabaseBrowserClient(), gameId);
        if (!cancelled) setFound({ id: gameId, result });
      } catch {
        if (!cancelled && triesLeft > 0) timer = setTimeout(() => void read(triesLeft - 1), 4000);
      }
    };
    void read(3);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ended, gameId]);
  return ended && found?.id === gameId ? found.result : null;
}
