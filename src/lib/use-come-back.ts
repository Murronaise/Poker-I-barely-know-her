"use client";

import { askSite } from "@/lib/groups/ask-site";
import { useEffect, useRef } from "react";

/** Long enough that a night could have been saved, or a vote changed, since they last looked. */
const AWAY_MS = 5 * 60_000;

/**
 * Does `again` when somebody comes back to the app after a while. A phone keeps it open in the background
 * for days, still showing what was true when they left. Makes sure the site can be reached first: refreshing
 * a page with no signal would swap it for the offline one.
 */
export function useComeBack(again: () => void): void {
  const latest = useRef(again);
  useEffect(() => {
    latest.current = again;
  });
  useEffect(() => {
    let leftAt: number | null = null;
    let gone = false;
    const onChange = async () => {
      if (document.visibilityState !== "visible") {
        leftAt = Date.now();
        return;
      }
      if (leftAt === null || Date.now() - leftAt < AWAY_MS) return;
      const path = window.location.pathname;
      try {
        const reply = await askSite("/api/server-time", { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (!reply.ok) return; // leftAt stays, so the next time they look it's tried again
      } catch {
        return;
      }
      if (gone || document.visibilityState !== "visible") return;
      leftAt = null;
      if (window.location.pathname === path) latest.current();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", onChange);
    };
  }, []);
}
