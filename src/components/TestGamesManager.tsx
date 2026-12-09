"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronDown, Loader2, Play, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { deleteTestGames, fetchTestGames, type TestGameRow } from "@/lib/test-games";
import { formatCurrency } from "@/lib/format";
import { formatMoney } from "@/lib/money";

type Load =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; rows: TestGameRow[] };

const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** List, inspect and delete admin test games (live_games rows with meta.test). */
export default function TestGamesManager() {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [open, setOpen] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    try {
      const rows = await fetchTestGames(createSupabaseBrowserClient());
      setLoad({ kind: "ready", rows });
    } catch (err) {
      console.error("[test-games] load failed", err);
      setLoad({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchTestGames(createSupabaseBrowserClient())
      .then((rows) => !cancelled && setLoad({ kind: "ready", rows }))
      .catch((err) => {
        console.error("[test-games] load failed", err);
        if (!cancelled) setLoad({ kind: "error" });
      });
    return () => { cancelled = true; };
  }, []);

  const remove = async (ids: string[], label: string) => {
    if (ids.length === 0) return;
    if (!window.confirm(`Delete ${label}? This can't be undone.`)) return;
    setDeleting((d) => new Set([...d, ...ids]));
    try {
      const n = await deleteTestGames(createSupabaseBrowserClient(), ids);
      toast.success(n === 1 ? "Test game deleted." : `${n} test games deleted.`);
      await refresh();
    } catch (err) {
      console.error("[test-games] delete failed", err);
      toast.error("Couldn't delete. Try again.");
    } finally {
      setDeleting((d) => {
        const next = new Set(d);
        ids.forEach((id) => next.delete(id));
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
        <p className="text-sm font-bold tracking-widest uppercase text-red-400">Couldn&rsquo;t load test games</p>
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
        <p className="text-sm font-bold tracking-widest uppercase text-white/40">No test games</p>
        <p className="text-xs text-white/30 mt-2">
          Tick &ldquo;Test game&rdquo; on the{" "}
          <Link href="/games/create" className="text-amber-400 hover:underline">create game</Link>{" "}
          screen to start one.
        </p>
      </div>
    );
  }

  const endedIds = rows.filter((r) => r.state.meta?.testEndedAt).map((r) => r.id);

  return (
    <div className="flex flex-col gap-3">
      {endedIds.length > 1 && (
        <div className="flex justify-end">
          <button
            onClick={() => void remove(endedIds, `all ${endedIds.length} ended test games`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 font-black uppercase text-xs tracking-widest transition-colors"
          >
            <Trash2 size={12} /> Delete all ended
          </button>
        </div>
      )}
      {rows.map((r, i) => {
        const s = r.state;
        const ended = !!s.meta?.testEndedAt;
        const pot = s.players.reduce((sum, p) => sum + (p.buyIn || 0), 0);
        const busy = deleting.has(r.id);
        const expanded = open === r.id;
        const ranked = [...s.players]
          .map((p) => ({ name: p.name, buyIn: p.buyIn, cashOut: p.cashOut, net: (p.cashOut ?? 0) - p.buyIn }))
          .sort((a, b) => b.net - a.net);
        return (
          <motion.div
            key={r.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: Math.min(i, 8) * 0.04 }}
            className="bg-white/5 backdrop-blur-xl border border-white/10 hover:border-amber-400/30 rounded-2xl overflow-hidden transition-colors"
          >
            <div className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <button
                onClick={() => setOpen(expanded ? null : r.id)}
                className="min-w-0 flex-1 text-left"
                aria-expanded={expanded}
              >
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span
                    className={`text-[10px] font-black tracking-widest uppercase px-2 py-0.5 rounded-full border ${
                      ended
                        ? "bg-white/5 border-white/15 text-white/50"
                        : "bg-amber-400/15 border-amber-400/50 text-amber-400"
                    }`}
                  >
                    {ended ? "Ended" : "In progress"}
                  </span>
                  <p className="text-base font-bold text-white truncate">
                    {s.meta?.venue || "Test game"}
                  </p>
                  <ChevronDown
                    size={14}
                    className={`text-white/40 transition-transform ${expanded ? "rotate-180" : ""}`}
                  />
                </div>
                <p className="text-xs text-white/40 tabular-nums flex items-center gap-1.5 flex-wrap">
                  <Users size={12} /> {s.players.length} players · {formatCurrency(pot)} in ·
                  {" "}started {fmtWhen(r.createdAt)}
                  {ended && s.meta?.testEndedAt ? ` · ended ${fmtWhen(new Date(s.meta.testEndedAt).toISOString())}` : ""}
                </p>
              </button>
              <div className="flex gap-2 shrink-0">
                {!ended && (
                  <Link
                    href={`/games/${encodeURIComponent(r.id)}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-400 font-black uppercase text-xs tracking-widest transition-colors"
                  >
                    <Play size={12} /> Open
                  </Link>
                )}
                <button
                  onClick={() => void remove([r.id], "this test game")}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 font-black uppercase text-xs tracking-widest transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {busy ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                  Delete
                </button>
              </div>
            </div>
            {expanded && (
              <div className="border-t border-white/10 bg-black/30 px-4 py-3">
                <div className="grid grid-cols-4 gap-2 text-[10px] font-bold tracking-widest uppercase text-white/40 pb-2">
                  <div>Player</div>
                  <div className="text-right">Buy-in</div>
                  <div className="text-right">Cash out</div>
                  <div className="text-right">Net</div>
                </div>
                {ranked.map((p) => (
                  <div key={p.name} className="grid grid-cols-4 gap-2 py-1 text-sm tabular-nums">
                    <div className="font-bold truncate">{p.name}</div>
                    <div className="text-right text-white/70">{formatCurrency(p.buyIn)}</div>
                    <div className="text-right text-white/70">
                      {p.cashOut === null ? "—" : formatCurrency(p.cashOut)}
                    </div>
                    <div className={`text-right font-black ${p.net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}>
                      {p.cashOut === null ? "—" : formatCurrency(p.net, true)}
                    </div>
                  </div>
                ))}
                <p className="text-[10px] text-white/30 mt-2 tracking-widest uppercase">
                  {s.events.length} events · level {s.blinds.blindLevel} · blinds {formatMoney(s.blinds.smallBlind)} / {formatMoney(s.blinds.bigBlind)}
                </p>
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
