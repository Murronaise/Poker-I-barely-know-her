"use client";

import { askSite } from "@/lib/groups/ask-site";
import { useEffect, useRef, useState } from "react";

/**
 * Estimates how far off this device's clock is from the server's, using the
 * midpoint-of-round-trip technique: assuming the request and response legs
 * took about the same time, the server's clock read `serverNowMs` at roughly
 * the local instant halfway between sending the request (`requestSentAtMs`)
 * and receiving the response (`responseReceivedAtMs`). Add the returned
 * offset to a local `Date.now()` to get an estimate of the server's current
 * time: `Date.now() + offset`.
 *
 * Pure and independent of React/fetch so it's trivially unit-testable; see
 * use-server-synced-now.test.ts.
 */
export function computeClockOffset(
  serverNowMs: number,
  requestSentAtMs: number,
  responseReceivedAtMs: number,
): number {
  const midpoint = (requestSentAtMs + responseReceivedAtMs) / 2;
  return serverNowMs - midpoint;
}

/**
 * Like a `useNow()` that ticks once a second off `Date.now()`, but corrected
 * once (on mount) for this device's own clock being wrong.
 *
 * Why this exists: the live blind-clock views (TV mode, the `/watch`
 * spectator board) compute time-left as `timer.endsAt - now`, where
 * `endsAt` is an absolute epoch-ms value set by the HOST's device. That math
 * is only as good as this device's own `Date.now()`. A phone reliably syncs
 * its clock from the OS/cellular network, but the devices TV mode actually
 * targets — cheap Fire TV sticks, Chromecast-via-browser, smart-TV built-in
 * browsers — sometimes don't (no completed NTP sync, a dead RTC battery
 * after a power cut, a captive/locked-down network that blocks NTP's UDP
 * but allows the HTTPS this page already needs). When that happens the
 * countdown shown here is off by exactly that amount, even though nothing
 * about the actual game state is wrong — this is a read-only display, and
 * the host's own device remains the source of truth for the real timer.
 *
 * The correction: one round trip to /api/server-time on mount, offset
 * computed via `computeClockOffset`, then applied for the rest of that
 * page's lifetime. Not continuous re-syncing — for a single poker night
 * that's enough, and it keeps this simple; if the fetch fails, the offset
 * just stays 0, i.e. this degrades to plain `Date.now()` (no worse than
 * before).
 */
export function useServerSyncedNow(): number {
  const offsetRef = useRef(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    const requestSentAtMs = Date.now();
    askSite("/api/server-time", { cache: "no-store" })
      .then((res) => res.json())
      .then((body: { now?: unknown }) => {
        if (cancelled) return;
        const responseReceivedAtMs = Date.now();
        const serverNowMs = Number(body?.now);
        if (Number.isFinite(serverNowMs)) {
          offsetRef.current = computeClockOffset(serverNowMs, requestSentAtMs, responseReceivedAtMs);
        }
      })
      .catch(() => {
        // Keep using the raw local clock — same behaviour as before this hook existed.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offsetRef.current), 1000);
    return () => clearInterval(t);
  }, []);

  return now;
}
