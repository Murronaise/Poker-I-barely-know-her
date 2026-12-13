"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Loader2, MapPin, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { deleteLiveGame, notifyLiveGamesChanged } from "@/lib/live-games-db";
import { fetchLeftoverLiveGames, type LeftoverLiveGame } from "@/lib/live-games-active";

type Load =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; rows: LeftoverLiveGame[] };

const fmtSince = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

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
    if (!window.confirm(`Discard ${label}? This can't be undone — its live state is lost for good.`)) return;
    setDeleting((d) => new Set(d).add(row.id));
    try {
      await deleteLiveGame(createSupabaseBrowserClient(), row.id);
      notifyLiveGamesChanged();
      toast.success("Live game discarded.");
      setLoad((prev) =>
        prev.kind === "ready" ? { kind: "ready", rows: prev.rows.filter((r) => r.id !== row.id) } : prev,
      );
    } catch (err) {
      console.error("[leftover-live-games] delete failed", err);
      toast.error("Couldn't discard. Try again.");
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
      <div className="flex items-center justify-center gap-2 py-12 text-white/40">
        <Loader2 size={18} className="animate-spin" />
        <span className="text-sm font-bold tracking-widest uppercase">Loading</span>
      </div>
    );
  }
  if (load.kind === "error") {
    return (
      <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center">
        <p className="text-sm font-bold tracking-widest uppercase text-red-400">Couldn&rsquo;t load live games</p>
        <button
          onClick={() => { setLoad({ kind: "loading" }); void refresh(); }}
          className="mt-3 text-xs font-bold tracking-widest uppercase text-white/60 hover:text-white underline"
        >
          Try again
        </button>
      </div>
    );
  }

  const rows = load.rows;
  if (rows.length === 0) {
    return (
      <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center">
        <p className="text-sm font-bold tracking-widest uppercase text-white/40">Nothing leftover</p>
        <p className="text-xs text-white/30 mt-2">Every live table is either running or already ended.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {rows.map((r, i) => {
        const busy = deleting.has(r.id);
        return (
          <motion.div
            key={r.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: Math.min(i, 8) * 0.04 }}
            className="bg-white/5 backdrop-blur-xl border border-white/10 hover:border-red-400/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 transition-colors"
          >
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-white truncate flex items-center gap-1.5">
                <MapPin size={14} className="text-white/40 shrink-0" />
                {r.venue || "Unknown location"}
              </p>
              <p className="text-xs text-white/40 mt-1">Untouched since {fmtSince(r.updatedAt)}</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <Link
                href={`/games/${encodeURIComponent(r.id)}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white font-black uppercase text-xs tracking-widest transition-colors"
              >
                <Play size={12} /> Open
              </Link>
              <button
                onClick={() => void discard(r)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 font-black uppercase text-xs tracking-widest transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                Discard
              </button>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
