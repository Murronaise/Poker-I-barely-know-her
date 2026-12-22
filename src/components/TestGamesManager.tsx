"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronDown, Loader2, Play, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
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
    const sure = await askToConfirm({
      title: `Delete ${label}?`,
      body: "This can’t be undone. Real games aren’t affected.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!sure) return;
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
      <div className="flex items-center justify-center gap-2 py-12 text-cyan-300/60">
        <Loader2 size={18} className="animate-spin" aria-hidden="true" />
        <span className="font-mono text-xs font-bold tracking-[0.25em] uppercase">Loading sandbox</span>
      </div>
    );
  }
  if (load.kind === "error") {
    return (
      <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center">
        <p className="font-mono text-xs font-bold tracking-[0.2em] uppercase text-red-400">Couldn&rsquo;t load test games</p>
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
        <p className="font-mono text-xs font-bold tracking-[0.2em] uppercase text-white/55">Sandbox empty · no test games</p>
        <p className="text-sm text-white/60 mt-2">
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/55 tabular-nums">
          {rows.length} {rows.length === 1 ? "test game" : "test games"} · {endedIds.length} ended
        </span>
        {endedIds.length > 1 && (
          <button
            onClick={() => void remove(endedIds, `all ${endedIds.length} ended test games`)}
            className="inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 hover:shadow-[0_0_14px_rgba(239,68,68,0.3)] font-black uppercase text-xs tracking-widest transition-[background-color,box-shadow]"
          >
            <Trash2 size={12} aria-hidden="true" /> Delete all ended
          </button>
        )}
      </div>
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
            className={`relative bg-white/5 backdrop-blur-xl border rounded-2xl overflow-hidden transition-colors ${
              expanded ? "border-cyan-400/30" : "border-white/10 hover:border-amber-400/30"
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute inset-y-3 left-0 w-0.5 rounded-full ${
                ended ? "bg-white/15" : "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]"
              }`}
            />
            <div className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <button
                onClick={() => setOpen(expanded ? null : r.id)}
                className="min-w-0 flex-1 text-left"
                aria-expanded={expanded}
              >
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-black tracking-[0.15em] uppercase px-2 py-0.5 rounded-md border ${
                      ended
                        ? "bg-white/5 border-white/15 text-white/60"
                        : "bg-amber-400/15 border-amber-400/50 text-amber-400"
                    }`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${ended ? "bg-white/30" : "bg-amber-400 animate-pulse"}`}
                      aria-hidden="true"
                    />
                    {ended ? "Ended" : "In progress"}
                  </span>
                  <p className="text-base font-bold text-white truncate">
                    {s.meta?.venue || "Test game"}
                  </p>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`text-white/55 transition-transform ${expanded ? "rotate-180" : ""}`}
                  />
                </div>
                <p className="font-mono text-[11px] text-white/55 tabular-nums flex items-center gap-1.5 flex-wrap">
                  <Users size={12} aria-hidden="true" /> {s.players.length} players · {formatCurrency(pot)} in ·
                  {" "}started {fmtWhen(r.createdAt)}
                  {ended && s.meta?.testEndedAt ? ` · ended ${fmtWhen(new Date(s.meta.testEndedAt).toISOString())}` : ""}
                </p>
              </button>
              <div className="flex gap-2 shrink-0">
                {!ended && (
                  <Link
                    href={`/games/${encodeURIComponent(r.id)}`}
                    className="inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-400 font-black uppercase text-xs tracking-widest transition-colors"
                  >
                    <Play size={12} aria-hidden="true" /> Open
                  </Link>
                )}
                <button
                  onClick={() => void remove([r.id], "this test game")}
                  disabled={busy}
                  className="inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 hover:shadow-[0_0_14px_rgba(239,68,68,0.3)] font-black uppercase text-xs tracking-widest transition-[background-color,box-shadow] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {busy ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <Trash2 size={12} aria-hidden="true" />}
                  Delete
                </button>
              </div>
            </div>
            {expanded && (
              <div className="border-t border-white/10 bg-black/40 px-4 py-3">
                <div className="grid grid-cols-4 gap-2 border-b border-white/10 font-mono text-[11px] font-bold tracking-[0.15em] uppercase text-cyan-300/60 pb-2 mb-1">
                  <div>Player</div>
                  <div className="text-right">Buy-in</div>
                  <div className="text-right">Cash out</div>
                  <div className="text-right">Net</div>
                </div>
                {ranked.map((p) => (
                  <div key={p.name} className="grid grid-cols-4 gap-2 py-1.5 text-sm tabular-nums border-b border-white/[0.04] last:border-b-0">
                    <div className="font-bold truncate">{p.name}</div>
                    <div className="text-right font-mono text-white/70">{formatCurrency(p.buyIn)}</div>
                    <div className="text-right font-mono text-white/70">
                      {p.cashOut === null ? "—" : formatCurrency(p.cashOut)}
                    </div>
                    <div className={`text-right font-mono font-black ${p.net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}>
                      {p.cashOut === null ? "—" : formatCurrency(p.net, true)}
                    </div>
                  </div>
                ))}
                <p className="font-mono text-[11px] text-white/55 mt-3 tracking-widest uppercase tabular-nums">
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
