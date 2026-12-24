"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence } from "framer-motion";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  clearLiveGameId,
  clearLiveGameState,
  getLiveGameIdIfFresh,
  loadLiveGameState,
  loadLiveGameSyncBase,
  saveLiveGameState,
  type LiveGameSnapshot,
} from "@/lib/live-game-store";
import {
  LiveGameSyncController,
  getLiveGameDeviceId,
  loadLiveGameFromCloud,
  reconcileOnOpen,
  type LiveSyncConflict,
} from "@/lib/live-games-db";
import { isGameSaved } from "@/lib/games-db";
import { clearOfflineResumeGameId, getOfflineResumeGameIdIfFresh } from "@/lib/offline-resume";
import { summarizeLiveGameDiff } from "@/lib/live-game-diff";
import { joinLiveGames } from "@/lib/live-game-join";
import { stackFromParam, startPoints } from "@/lib/points-night";
import { isPointsNightSaved } from "@/lib/points-nights-db";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import LiveGameBoard from "./LiveGameBoard";
import LoadingSession from "./LoadingSession";
import { decodeTournamentParam } from "@/lib/tournament";
import type { Clash } from "./ClashSheet";
import { FinishedGameScreen } from "./ResultsScreen";

// Only fetched when two phones disagree.
const ClashSheet = dynamic(() => import("./ClashSheet"));
// Only fetched on a points or tournament night, so a cash game loads no more than before.
const PointsBoard = dynamic(() => import("./PointsBoard"), { loading: () => <LoadingSession /> });
const TournamentBoard = dynamic(() => import("./TournamentBoard"), { loading: () => <LoadingSession /> });

type Boot =
  | { phase: "loading" }
  /** Already in history: show that, never a table that could overwrite it. */
  | { phase: "finished"; points: boolean }
  | { phase: "ready"; snapshot: LiveGameSnapshot | null; key: number };

/**
 * Picks the snapshot the live board starts from and owns the cloud autosave.
 *
 *  - Local sessionStorage copy present: render it immediately, then compare
 *    with the cloud in the background. If the cloud copy is newer (edited on
 *    another device), remount the board with it.
 *  - Nothing local (closed tab, iOS relaunch, phone): show the loader while
 *    the cloud is checked (bounded by a timeout), then restore from it, or
 *    fall back to the URL params for a brand-new game.
 */
export default function LiveGameBootstrap({ gameId }: { gameId: string }) {
  const tournamentParam = useSearchParams().get("tournament");
  const [initialLocal] = useState(() => loadLiveGameState(gameId));
  const [boot, setBoot] = useState<Boot>(() =>
    initialLocal
      ? { phase: "ready", snapshot: initialLocal, key: 0 }
      : { phase: "loading" },
  );
  const [sync] = useState(
    () =>
      new LiveGameSyncController({
        client: createSupabaseBrowserClient(),
        gameId,
        deviceId: getLiveGameDeviceId(),
      }),
  );

  useEffect(() => {
    sync.start();
    return () => sync.stop();
  }, [sync]);

  // Swap the board onto a cloud snapshot (restore, or the other phone's after a
  // clash). `shared` is what the cloud holds, when the board gets more than that.
  const adoptRef = useRef<
    (row: { state: LiveGameSnapshot; updatedAtMs: number; version: number }, shared?: LiveGameSnapshot) => void
  >(() => {});
  useEffect(() => {
    adoptRef.current = (row, shared = row.state) => {
      saveLiveGameState(gameId, row.state);
      sync.setBaseline({
        known: true,
        remoteMs: row.updatedAtMs,
        remoteVersion: row.version,
        adopted: true,
        shared,
      });
      setBoot((b) => ({
        phase: "ready",
        snapshot: row.state,
        key: b.phase === "ready" ? b.key + 1 : 0,
      }));
    };
  }, [gameId, sync]);

  // Reconcile with the cloud once per open.
  useEffect(() => {
    let cancelled = false;
    const client = createSupabaseBrowserClient();
    void (async () => {
      const base = initialLocal ? loadLiveGameSyncBase(gameId) : null;
      const [res, savedForMoney, savedForPoints] = await Promise.all([
        loadLiveGameFromCloud(client, gameId, initialLocal ? 8000 : 6000),
        isGameSaved(client, gameId),
        isPointsNightSaved(client, gameId),
      ]);
      const saved = savedForMoney || savedForPoints;
      if (cancelled) return;
      // The host may have kept editing while we waited.
      const local = sync.getLocalSnapshot() ?? initialLocal;
      const localUpdatedAt = initialLocal ? (local?.updatedAt ?? 0) : null;

      if (saved) {
        const reopened =
          local?.meta?.reopened === true ||
          (res.status === "found" && res.row.state.meta?.reopened === true);
        // Edits that never reached the cloud stay on screen (End Game will
        // refuse to overwrite the saved result); anything else is a leftover.
        const unsavedHere = localUpdatedAt !== null && localUpdatedAt > (base?.updatedAtMs ?? 0);
        if (!reopened && !unsavedHere) {
          sync.stop();
          clearLiveGameState(gameId);
          if (getLiveGameIdIfFresh() === gameId) clearLiveGameId();
          if (getOfflineResumeGameIdIfFresh() === gameId) clearOfflineResumeGameId();
          setBoot({ phase: "finished", points: !!savedForPoints });
          return;
        }
      }

      const plan = reconcileOnOpen({ localUpdatedAt, base, cloud: res, deviceId: getLiveGameDeviceId() });
      if (plan.action === "adopt" && res.status === "found") {
        adoptRef.current(res.row);
        toast.success("Picked up where you left off");
        return;
      }
      if (plan.action === "keep") {
        sync.setBaseline({ ...plan.baseline, shared: res.status === "found" ? res.row.state : null });
      }
      setBoot((b) => (b.phase === "loading" ? { phase: "ready", snapshot: null, key: 0 } : b));
    })();
    return () => {
      cancelled = true;
    };
  }, [gameId, initialLocal, sync]);

  // Another phone changed or ended this game: ask, never overwrite silently.
  const [clash, setClash] = useState<Clash | null>(null);
  useEffect(() => {
    const ask = (c: LiveSyncConflict) => {
      if (c.reason === "ended-elsewhere") return setClash({ kind: "ended" });
      const mine = sync.getLocalSnapshot();
      const base = sync.getSharedSnapshot();
      setClash({
        kind: "changed",
        lines: mine && c.remoteState ? summarizeLiveGameDiff(mine, c.remoteState) : [],
        canJoin: !!(mine && base && c.remoteState && joinLiveGames(base, mine, c.remoteState)),
      });
    };
    sync.setConflictHandler((c: LiveSyncConflict) => {
      // Nothing here to lose, and nobody halfway through a pop-up: catch up.
      if (!c.idle || c.reason === "ended-elsewhere" || document.querySelector("[role=dialog]")) return ask(c);
      void loadLiveGameFromCloud(createSupabaseBrowserClient(), gameId, 8000).then((res) => {
        if (res.status !== "found" || !sync.isIdleClash()) return ask({ ...c, idle: false });
        adoptRef.current(res.row);
        toast.success("Up to date with your other phone");
      });
    });
    return () => sync.setConflictHandler(null);
  }, [gameId, sync]);

  /** The other phone's table, as it is now. Says so if it can't be had. */
  const fetchTheirs = async () => {
    const res = await loadLiveGameFromCloud(createSupabaseBrowserClient(), gameId, 8000);
    if (res.status === "found") return res.row;
    if (res.status === "none") setClash({ kind: "ended" });
    else toast.error("No signal just now. Nothing's changed, so try again in a moment.");
    return null;
  };
  const takeTheirs = async () => {
    const row = await fetchTheirs();
    if (!row) return;
    adoptRef.current(row);
    setClash(null);
    toast.success("Using the other phone's table");
  };
  const keepBoth = async () => {
    const row = await fetchTheirs();
    if (!row) return;
    // Worked out again: either phone may have moved on while this was open.
    const mine = sync.getLocalSnapshot();
    const base = sync.getSharedSnapshot();
    const state = mine && base ? joinLiveGames(base, mine, row.state) : null;
    if (!state) {
      setClash({ kind: "changed", lines: mine ? summarizeLiveGameDiff(mine, row.state) : [], canJoin: false });
      return;
    }
    adoptRef.current({ ...row, state }, row.state);
    setClash(null);
    toast.success("Both phones' changes are in");
  };

  const searchParams = useSearchParams();
  if (boot.phase === "loading") return <LoadingSession />;
  if (boot.phase === "finished") return <FinishedGameScreen gameId={gameId} points={boot.points} />;
  // Points and tournament nights have tables of their own, on the same saving and syncing.
  const stack = boot.snapshot ? null : stackFromParam(searchParams.get("points"));
  const points = boot.snapshot ? boot.snapshot.points : stack ? startPoints(stack, searchParams.getAll("players")) : null;
  const cup = boot.snapshot ? boot.snapshot.tournament : decodeTournamentParam(tournamentParam);
  return (
    <>
      {cup ? (
        <TournamentBoard key={`t${boot.key}`} gameId={gameId} setup={cup} restored={boot.snapshot} sync={sync} />
      ) : points ? (
        <PointsBoard key={`p${boot.key}`} gameId={gameId} setup={points} restored={boot.snapshot} sync={sync} />
      ) : (
        <LiveGameBoard key={boot.key} gameId={gameId} restored={boot.snapshot} sync={sync} />
      )}
      <AnimatePresence>
        {clash && (
          <ClashSheet
            key={clash.kind}
            clash={clash}
            onJoin={keepBoth}
            onKeepMine={() => {
              sync.resolveKeepLocal();
              setClash(null);
            }}
            onTakeTheirs={takeTheirs}
            onClose={() => setClash(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
