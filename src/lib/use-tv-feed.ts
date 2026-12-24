"use client";

// Feed for the TV page when it's opened with a signed key (?k=) and no login:
// polls /api/tv/<id> (service-role read, server-side) every couple of
// seconds while the game is live, then once a minute after it has ended.
// Without a key the page uses the normal signed-in feed
// (useLiveGameFeed) instead.

import { settingsAre, THE_USUAL, type CurrencyCode } from "@/lib/groups/settings";
import { askSite } from "@/lib/groups/ask-site";
import { useEffect, useState } from "react";
import { isLiveGameSnapshot, migrateLiveGameSnapshot } from "./live-game-store";
import type { SpectatorFeed } from "./live-spectator";

export type TvFeed = SpectatorFeed | { status: "bad-link" };

const POLL_MS = 2000;
// Once the game has ended (or is missing) nothing changes quickly: check rarely.
const IDLE_POLL_MS = 60_000;

type ApiBody = {
  currency?: CurrencyCode;
  status?: string;
  row?: { id?: string; updatedAtMs?: number; state?: unknown };
};

export function useKeyedTvFeed(gameId: string, key: string): TvFeed {
  const [feed, setFeed] = useState<TvFeed>({ status: "loading" });

  useEffect(() => {
    if (!gameId || !key) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ctl: AbortController | null = null;
    let haveRow = false;
    let nextPollMs = POLL_MS;

    const tick = async () => {
      ctl = new AbortController();
      // Don't let one hung request stall the loop (TV browsers can be flaky).
      const abortTimer = setTimeout(() => ctl?.abort(), 8000);
      try {
        const res = await askSite(`/api/tv/${encodeURIComponent(gameId)}?k=${encodeURIComponent(key)}`, {
          cache: "no-store",
          signal: ctl.signal,
        });
        if (cancelled) return;
        if (res.status === 401 || res.status === 400) {
          setFeed({ status: "bad-link" });
          return; // no point polling a bad key
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as ApiBody;
        if (cancelled) return;
        if (body.status === "live" && body.row && isLiveGameSnapshot(body.row.state)) {
          const updatedAtMs = Number(body.row.updatedAtMs) || 0;
          haveRow = true;
          if (body.currency) settingsAre("this page", { ...THE_USUAL, currency: body.currency });
          nextPollMs = POLL_MS;
          setFeed({
            status: "live",
            realtime: false,
            checkedAt: Date.now(),
            row: {
              id: body.row.id ?? gameId,
              deviceId: null,
              updatedAtMs,
              // The /api/tv response never carries `version` (it's a
              // trimmed, read-only summary) and this feed never saves, so
              // the value is never used for anything; a constant just
              // satisfies LiveGameRemoteRow's shape.
              version: 1,
              state: { ...migrateLiveGameSnapshot(body.row.state), updatedAt: updatedAtMs },
            },
          });
        } else if (body.status === "ended" || body.status === "missing") {
          haveRow = false;
          nextPollMs = IDLE_POLL_MS;
          setFeed({ status: body.status });
        } else {
          throw new Error("unexpected response");
        }
      } catch {
        // Keep showing the last good board; only error out if there never was one.
        if (!cancelled && !haveRow) setFeed({ status: "error" });
      } finally {
        clearTimeout(abortTimer);
      }
      if (!cancelled) timer = setTimeout(() => void tick(), nextPollMs);
    };

    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      ctl?.abort();
    };
  }, [gameId, key]);

  return feed;
}
