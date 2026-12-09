"use client";

// Keep the screen awake while a page is open (Screen Wake Lock API).
// The browser drops the lock whenever the tab is hidden, so it is taken
// again on visibilitychange. Browsers without the API (older smart-TV and
// Fire TV browsers, Safari before 16.4) simply do nothing; the page still
// works, the TV's own screensaver settings apply.

import { useEffect, useState, useSyncExternalStore } from "react";

type SentinelLike = EventTarget & { release(): Promise<void> };
type WakeLockApi = { request(type: "screen"): Promise<SentinelLike> };

const noopSubscribe = () => () => {};

export type WakeLockState = "unsupported" | "active" | "inactive";

export function useWakeLock(): WakeLockState {
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => "wakeLock" in navigator,
    () => true,
  );
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!supported) return;
    const api = (navigator as unknown as { wakeLock?: WakeLockApi }).wakeLock;
    if (!api) return;
    let cancelled = false;
    let sentinel: SentinelLike | null = null;

    const onRelease = () => {
      sentinel = null;
      if (!cancelled) setHeld(false);
    };
    const acquire = async () => {
      if (cancelled || sentinel || document.visibilityState !== "visible") return;
      try {
        const s = await api.request("screen");
        if (cancelled) {
          void s.release().catch(() => {});
          return;
        }
        sentinel = s;
        s.addEventListener("release", onRelease);
        setHeld(true);
      } catch {
        // Denied (battery saver, no user activation yet): retried on the next
        // visibility change or tap.
        if (!cancelled) setHeld(false);
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };

    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pointerdown", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pointerdown", onVisible);
      void sentinel?.release().catch(() => {});
    };
  }, [supported]);

  return !supported ? "unsupported" : held ? "active" : "inactive";
}
