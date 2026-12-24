"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { BadgeCheck, Edit2, Trash2, RotateCcw } from "lucide-react";
import { deleteGame } from "@/lib/local-store";
import { clearGameSettlementDb, notifyGameSettled } from "@/lib/settlements-db";
import { getLiveGameIdIfFresh } from "@/lib/live-game-store";
import { softDeleteGame } from "@/lib/soft-delete-db";
import { useIsMounted } from "@/lib/use-hydration";
import { useRouter } from "next/navigation";
import { HistoricalGame } from "@/lib/historical-games";
import { AnimatePresence } from "framer-motion";
import { onSettlementToggled, emitSettlementToggled } from "@/lib/settlement-events";
import { toast } from "sonner";
import { plainError } from "@/lib/plain-error";
import { askToConfirm } from "@/components/ConfirmDialog";
import { clearGameStoreCache } from "@/lib/game-store";

// Only the host opens it, so nobody else downloads it.
const EditNightSheet = dynamic(() => import("@/components/EditNightSheet"));

type Props = {
  gameId: string;
  isAdmin: boolean;
  game: HistoricalGame;
  /**
   * Names of every player whose settlement needs ticking off (owers + payout
   * recipients). The "Settled" badge lights up only when every one of them
   * has been marked paid.
   */
  requiredPayers: string[];
  /**
   * Lower-cased player names already marked paid in Supabase, server-fetched
   * so non-admins see the correct state on first paint.
   */
  initialSettledKeys: string[];
  /** Soft-deleted game: hide the settlement-reset control (a money action). */
  isDeleted: boolean;
};

export default function HistoryActions({ gameId, isAdmin, game, requiredPayers, initialSettledKeys, isDeleted }: Props) {
  const isMounted = useIsMounted();
  const router = useRouter();

  const requiredKeys = useMemo(
    () => requiredPayers.map((p) => p.toLowerCase()),
    [requiredPayers],
  );
  const [settledKeys, setSettledKeys] = useState<Set<string>>(
    () => new Set(initialSettledKeys),
  );
  const settled = requiredKeys.length > 0 && requiredKeys.every((k) => settledKeys.has(k));

  // "Results are in" push. Fires once when the admin's ticks flip this game
  // to fully settled, never on first paint of an already-settled game. The
  // ref starts at the server-rendered state so only a real transition counts.
  // The server is idempotent per game, so a reset + re-settle won't resend.
  const wasSettledRef = useRef(settled);
  useEffect(() => {
    const wasSettled = wasSettledRef.current;
    wasSettledRef.current = settled;
    if (!isAdmin || wasSettled || !settled) return;
    // Owner rule: no notifications during active play.
    if (getLiveGameIdIfFresh()) {
      toast.info("Game settled. Players weren't notified because a live game is running.");
      return;
    }
    notifyGameSettled(gameId);
  }, [settled, isAdmin, gameId]);

  const [showEditModal, setShowEditModal] = useState(false);

  // Re-derive when any per-player toggle on this game fires elsewhere on the
  // page. Empty playerName signals a game-wide reset.
  useEffect(() => {
    return onSettlementToggled((detail) => {
      if (detail.gameId !== gameId) return;
      setSettledKeys((prev) => {
        if (detail.playerName === "") return new Set();
        const next = new Set(prev);
        const key = detail.playerName.toLowerCase();
        if (detail.settled) next.add(key); else next.delete(key);
        return next;
      });
    });
  }, [gameId]);

  const handleDelete = async () => {
    const sure = await askToConfirm({
      title: "Delete this game?",
      body: "It comes out of the history, stats and leaderboards for everyone. You can bring it back from Admin Tools, under Restore Games.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!sure) return;
    // Local fallback so the UI updates instantly even if the network call
    // hiccups. The DB write is the authoritative copy that syncs across
    // devices — if it fails, we surface a toast but keep the local hide.
    deleteGame(gameId);
    try {
      await softDeleteGame(gameId);
      clearGameStoreCache();
    } catch (err) {
      console.error("[soft-delete] DB write failed", err);
      toast.error("It's hidden on this phone, but deleting it for everyone didn't work. Try again when you have signal.");
    }
    router.push("/games");
  };

  if (!isMounted) return null;

  return (
    <>
      <div className="flex items-center flex-wrap gap-2">
        {settled && (
          <div className="inline-flex items-center gap-1.5 pl-3 pr-1 py-1 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14] font-bold text-sm">
            <BadgeCheck size={14} />
            Settled
            {isAdmin && !isDeleted && (
              <button
                onClick={async () => {
                  const sure = await askToConfirm({
                    title: "Mark everyone as not paid?",
                    body: "Every tick on this game is cleared, so you’d need to tick each person again.",
                    confirmLabel: "Clear the ticks",
                    tone: "danger",
                  });
                  if (!sure) return;
                  try {
                    await clearGameSettlementDb(gameId);
                  } catch (err) {
                    console.error("[settlement] reset failed", err);
                    toast.error(plainError(err, "Couldn't clear the ticks. Everyone still shows as paid. Try again."));
                    return;
                  }
                  setSettledKeys(new Set());
                  // Empty playerName signals a game-wide clear — every per-player
                  // button on the page re-reads its state in response.
                  emitSettlementToggled({ gameId, playerName: "", settled: false });
                }}
                title="Mark everyone as not paid"
                aria-label="Mark everyone as not paid"
                className="ml-1 -my-1 inline-flex items-center justify-center w-11 h-11 rounded-md text-[#39FF14]/70 hover:text-white hover:bg-[#39FF14]/20 transition-colors"
              >
                <RotateCcw size={16} />
              </button>
            )}
          </div>
        )}

        {isAdmin && (
          <>
            <button
              onClick={() => setShowEditModal(true)}
              className="inline-flex min-h-11 items-center gap-2 px-3.5 rounded-xl bg-white/5 hover:bg-cyan-400/10 border border-white/15 hover:border-cyan-400/40 text-white/75 hover:text-cyan-400 font-bold text-sm transition-all"
              title="Edit game details"
            >
              <Edit2 size={16} aria-hidden="true" />
              Edit
            </button>
            <button
              onClick={() => void handleDelete()}
              className="inline-flex min-h-11 items-center gap-2 px-3.5 rounded-xl bg-white/5 hover:bg-red-500/10 border border-white/15 hover:border-red-500/40 text-white/75 hover:text-red-400 font-bold text-sm transition-all"
              title="Delete game"
            >
              <Trash2 size={16} aria-hidden="true" />
              Delete
            </button>
          </>
        )}
      </div>

      <AnimatePresence>
        {showEditModal && (
          <EditNightSheet
            game={game}
            paid={settledKeys}
            onClose={() => setShowEditModal(false)}
            onSaved={() => {
              setShowEditModal(false);
              router.refresh();
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}
