"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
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
import { stackFromParam, startPoints } from "@/lib/points-night";
import { isPointsNightSaved } from "@/lib/points-nights-db";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import LiveGameBoard from "./LiveGameBoard";
import LoadingSession from "./LoadingSession";
import { FinishedGameScreen } from "./ResultsScreen";

// Only fetched on a points night, so a money game loads no more than before.
const PointsBoard = dynamic(() => import("./PointsBoard"), { loading: () => <LoadingSession /> });

const CONFLICT_TOAST_ID = "live-game-conflict";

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

  // Swap the board onto a cloud snapshot (restore or "Load latest").
  const adoptRef = useRef<
    (row: { state: LiveGameSnapshot; updatedAtMs: number; version: number }) => void
  >(() => {});
  useEffect(() => {
    adoptRef.current = (row) => {
      saveLiveGameState(gameId, row.state);
      sync.setBaseline({
        known: true,
        remoteMs: row.updatedAtMs,
        remoteVersion: row.version,
        adopted: true,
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
        toast.success("Restored your game from the cloud");
        return;
      }
      if (plan.action === "keep") sync.setBaseline(plan.baseline);
      setBoot((b) => (b.phase === "loading" ? { phase: "ready", snapshot: null, key: 0 } : b));
    })();
    return () => {
      cancelled = true;
    };
  }, [gameId, initialLocal, sync]);

  // Another device changed or ended this game: ask, never overwrite silently.
  useEffect(() => {
    const client = createSupabaseBrowserClient();
    const loadLatest = async () => {
      toast.dismiss(CONFLICT_TOAST_ID);
      const res = await loadLiveGameFromCloud(client, gameId, 8000);
      if (res.status === "found") {
        adoptRef.current(res.row);
        toast.success("Loaded the latest version from the cloud");
      } else if (res.status === "none") {
        toast.error("There's no cloud copy to load. It was ended on another device.");
      } else {
        toast.error("Couldn't reach the cloud. Try again in a moment.");
      }
    };
    const prompt = (c: LiveSyncConflict) => {
      if (c.reason === "changed-elsewhere") {
        // Backlog B5 part 2: say what's actually different, not just that
        // something is, so the choice isn't a guess. Best effort — a
        // snapshot that failed to fetch, or that happens to match, just
        // falls back to the plain description.
        const local = sync.getLocalSnapshot();
        const diff = local && c.remoteState ? summarizeLiveGameDiff(local, c.remoteState) : [];
        const description =
          diff.length > 0
            ? `Different here vs the other device: ${diff.map((d) => `${d.player} (${d.detail})`).join("; ")}.`
            : "Load the latest version, or keep this screen's version and overwrite the cloud copy.";
        toast.warning("This game was updated on another device", {
          id: CONFLICT_TOAST_ID,
          duration: Infinity,
          description,
          action: { label: "Load latest", onClick: () => void loadLatest() },
          cancel: { label: "Keep mine", onClick: () => sync.resolveKeepLocal() },
        });
      } else {
        toast.warning("This game was ended on another device", {
          id: CONFLICT_TOAST_ID,
          duration: Infinity,
          description:
            "Keep saving here to bring it back, or carry on with a copy on this device only.",
          action: { label: "Keep saving", onClick: () => sync.resolveKeepLocal() },
          cancel: { label: "Not now", onClick: () => {} },
        });
      }
    };
    sync.setConflictHandler(prompt);
    return () => {
      sync.setConflictHandler(null);
      toast.dismiss(CONFLICT_TOAST_ID);
    };
  }, [gameId, sync]);

  const searchParams = useSearchParams();
  if (boot.phase === "loading") return <LoadingSession />;
  if (boot.phase === "finished") return <FinishedGameScreen gameId={gameId} points={boot.points} />;
  // A points night has a table of its own, on the same saving and syncing.
  const stack = boot.snapshot ? null : stackFromParam(searchParams.get("points"));
  const points = boot.snapshot ? boot.snapshot.points : stack ? startPoints(stack, searchParams.getAll("players")) : null;
  if (points) return <PointsBoard key={boot.key} gameId={gameId} setup={points} restored={boot.snapshot} sync={sync} />;
  return (
    <LiveGameBoard
      key={boot.key}
      gameId={gameId}
      restored={boot.snapshot}
      sync={sync}
    />
  );
}
