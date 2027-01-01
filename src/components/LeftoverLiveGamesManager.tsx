"use client";

import { plainError } from "@/lib/plain-error";
import { useCallback, useEffect, useState } from "react";
import Link from "@/lib/groups/nav";
import { Loader2 } from "@/components/icons";
import { SMALL, SMALL_GO, SMALL_STOP } from "@/components/vault/kit";
import { RowWords } from "@/components/vault/Row";
import { toast } from "sonner";
import EmptyNote from "@/components/EmptyNote";
import { askToConfirm } from "@/components/ConfirmDialog";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { discardLiveGame, notifyLiveGamesChanged } from "@/lib/live-games-db";
import { fetchLeftoverLiveGames, type LeftoverLiveGame } from "@/lib/live-games-active";
import { dayAndTime } from "@/lib/format";

type Load =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; rows: LeftoverLiveGame[] };

/** List, open and discard abandoned (non-test) `live_games` rows for /admin. */
export default function LeftoverLiveGamesManager() {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [deleting, setDeleting] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    try {
      const rows = await fetchLeftoverLiveGames(createSupabaseBrowserClient());
      setLoad({ kind: "ready", rows });
    } catch (err) {
      console.error("[leftover-live-games] load failed", err);
      setLoad({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchLeftoverLiveGames(createSupabaseBrowserClient())
      .then((rows) => !cancelled && setLoad({ kind: "ready", rows }))
      .catch((err) => {
        console.error("[leftover-live-games] load failed", err);
        if (!cancelled) setLoad({ kind: "error" });
      });
    return () => { cancelled = true; };
  }, []);

  const discard = async (row: LeftoverLiveGame) => {
    const label = row.venue ? `the live game at ${row.venue}` : "this live game";
    const sure = await askToConfirm({
      title: `Discard ${label}?`,
      body: "Its buy-ins, rebuys and chip counts are gone for good, and it won’t be saved as a result.",
      confirmLabel: "Discard",
      tone: "danger",
    });
    if (!sure) return;
    setDeleting((d) => new Set(d).add(row.id));
    try {
      await discardLiveGame(createSupabaseBrowserClient(), row.id);
      notifyLiveGamesChanged();
      toast.success("Game discarded.");
      setLoad((prev) =>
        prev.kind === "ready" ? { kind: "ready", rows: prev.rows.filter((r) => r.id !== row.id) } : prev,
      );
    } catch (err) {
      console.error("[leftover-live-games] delete failed", err);
      toast.error(plainError(err, "Couldn't discard. Try again."));
    } finally {
      setDeleting((d) => {
        const next = new Set(d);
        next.delete(row.id);
        return next;
      });
    }
  };

  if (load.kind === "loading") {
    return (
      <p className="flex items-center justify-center gap-2 py-12 text-[17px] text-[#C9C4B8]">
        <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Looking for games
      </p>
    );
  }
  if (load.kind === "error") {
    return (
      <div className="py-6">
        <p className="text-[17px] font-bold text-red-400">Couldn&apos;t load the games</p>
        <button type="button" onClick={() => { setLoad({ kind: "loading" }); void refresh(); }} className={`${SMALL} mt-3`}>Try again</button>
      </div>
    );
  }

  const rows = load.rows;
  if (rows.length === 0) {
    return (
      <EmptyNote picture="broom" title="Nothing left over">
        Every game that&apos;s been started has been ended.
      </EmptyNote>
    );
  }

  return (
    <section className="pt-4">
      <h2 className="text-[19px] font-bold leading-tight">{rows.length} never ended</h2>
      <ul>
        {rows.map((r) => {
          const busy = deleting.has(r.id);
          return (
            <li key={r.id} className="border-b border-white/[0.08] py-3">
              <RowWords title={r.venue || "Unknown place"} detail={`Last touched ${dayAndTime(r.updatedAt)}`} />
              <div className="mt-2 flex gap-2.5">
                <Link href={`/games/${encodeURIComponent(r.id)}`} className={SMALL_GO}>Open</Link>
                <button type="button" onClick={() => void discard(r)} disabled={busy} className={SMALL_STOP}>
                  {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                  Discard
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
