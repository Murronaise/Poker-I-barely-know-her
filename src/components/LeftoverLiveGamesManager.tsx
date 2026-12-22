"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Loader2, MapPin, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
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
    const sure = await askToConfirm({
      title: `Discard ${label}?`,
      body: "Its buy-ins, rebuys and chip counts are gone for good, and it won’t be saved as a result.",
      confirmLabel: "Discard",
      tone: "danger",
    });
    if (!sure) return;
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
      <div className="flex items-center justify-center gap-2 py-12 text-cyan-300/60">
        <Loader2 size={18} className="animate-spin" aria-hidden="true" />
        <span className="font-mono text-xs font-bold tracking-[0.25em] uppercase">Scanning live tables</span>
      </div>
    );
  }
  if (load.kind === "error") {
    return (
      <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center">
        <p className="font-mono text-xs font-bold tracking-[0.2em] uppercase text-red-400">Couldn&rsquo;t load live games</p>
        <button
          onClick={() => { setLoad({ kind: "loading" }); void refresh(); }}
          className="mt-3 min-h-11 px-4 rounded-lg border border-white/15 text-xs font-bold tracking-widest uppercase text-white/60 hover:text-white hover:border-white/30 transition-colors"
        >
          Try again
        </button>
      </div>
    );
  }

  const rows = load.rows;
  if (rows.length === 0) {
    return (
      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-8 text-center">
        <p className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] uppercase text-cyan-300/80">
          <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
          All clear · nothing leftover
        </p>
        <p className="text-sm text-white/60 mt-2">Every live table is either running or already ended.</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">Abandoned tables</span>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-red-400/30 bg-red-500/10 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-red-300">
          {rows.length} found
        </span>
      </div>
      <div className="divide-y divide-white/5">
        {rows.map((r, i) => {
          const busy = deleting.has(r.id);
          return (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(i, 8) * 0.04 }}
              className="group relative p-4 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-red-500/[0.04] transition-colors"
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-red-400/40 group-hover:bg-red-400 transition-colors"
              />
              <div className="min-w-0 flex-1">
                <p className="text-base font-bold text-white truncate flex items-center gap-1.5">
                  <MapPin size={14} className="text-white/55 shrink-0" aria-hidden="true" />
                  {r.venue || "Unknown location"}
                </p>
                <p className="font-mono text-[11px] text-white/55 mt-1 tabular-nums">
                  <span className="uppercase tracking-widest text-white/50">Idle since</span> {fmtSince(r.updatedAt)}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <Link
                  href={`/games/${encodeURIComponent(r.id)}`}
                  className="inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-cyan-400/10 border border-white/10 hover:border-cyan-400/30 text-white/60 hover:text-cyan-200 font-black uppercase text-xs tracking-widest transition-colors"
                >
                  <Play size={12} aria-hidden="true" /> Open
                </Link>
                <button
                  onClick={() => void discard(r)}
                  disabled={busy}
                  className="inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 hover:shadow-[0_0_14px_rgba(239,68,68,0.3)] font-black uppercase text-xs tracking-widest transition-[background-color,box-shadow] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {busy ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <Trash2 size={12} aria-hidden="true" />}
                  Discard
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
