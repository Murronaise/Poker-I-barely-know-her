"use client";

import EmptyNote from "@/components/EmptyNote";
import { plainError } from "@/lib/plain-error";
import { useCallback, useEffect, useState } from "react";
import Link from "@/lib/groups/nav";
import { ChevronDown, Loader2 } from "@/components/icons";
import { SMALL, SMALL_GO, SMALL_STOP } from "@/components/vault/kit";
import { RowEnd, RowWords } from "@/components/vault/Row";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { deleteTestGames, fetchTestGames, type TestGameRow } from "@/lib/test-games";
import { dayAndTime, formatCurrency } from "@/lib/format";
import { blindWords } from "@/lib/live-spectator";

type Load =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; rows: TestGameRow[] };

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
      toast.error(plainError(err, "Couldn't delete. Try again."));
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
      <p className="flex items-center justify-center gap-2 py-12 text-[17px] text-[#C9C4B8]">
        <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Loading
      </p>
    );
  }
  if (load.kind === "error") {
    return (
      <div className="py-6">
        <p className="text-[17px] font-bold text-red-400">Couldn&apos;t load test games</p>
        <button type="button" onClick={() => { setLoad({ kind: "loading" }); void refresh(); }} className={`${SMALL} mt-3`}>Try again</button>
      </div>
    );
  }

  const rows = load.rows;
  if (rows.length === 0) {
    return (
      <EmptyNote picture="deck" title="No test games">
        Want a practice run? Start a{" "}
        <Link href="/games/create" className="font-bold text-[#7DFF62] underline underline-offset-4">new game</Link> and
        tick &ldquo;Test game&rdquo;.
      </EmptyNote>
    );
  }

  const endedIds = rows.filter((r) => r.state.meta?.testEndedAt).map((r) => r.id);

  return (
    <div className="pt-6">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2 className="text-[19px] font-bold leading-tight">
          {rows.length} {rows.length === 1 ? "test game" : "test games"}, {endedIds.length} ended
        </h2>
        {endedIds.length > 1 && (
          <button type="button" onClick={() => void remove(endedIds, `all ${endedIds.length} ended test games`)} className={SMALL_STOP}>
            Delete all ended
          </button>
        )}
      </div>
      <ul>
        {rows.map((r) => {
          const s = r.state;
          const ended = !!s.meta?.testEndedAt;
          const pot = s.players.reduce((sum, p) => sum + (p.buyIn || 0), 0);
          const busy = deleting.has(r.id);
          const expanded = open === r.id;
          const ranked = [...s.players]
            .map((p) => ({ name: p.name, buyIn: p.buyIn, cashOut: p.cashOut, net: (p.cashOut ?? 0) - p.buyIn }))
            .sort((a, b) => b.net - a.net);
          return (
            <li key={r.id} className="border-b border-white/[0.08] py-3">
              <button type="button" onClick={() => setOpen(expanded ? null : r.id)} className="flex min-h-11 w-full items-center gap-3 text-left" aria-expanded={expanded}>
                <RowWords
                  title={s.meta?.venue || "Test game"}
                  detail={
                    <>
                      {s.players.length} players, {formatCurrency(pot)} in. Started {dayAndTime(r.createdAt)}
                      {ended && s.meta?.testEndedAt ? `, ended ${dayAndTime(new Date(s.meta.testEndedAt).toISOString())}` : ""}
                    </>
                  }
                />
                <RowEnd tone={ended ? "plain" : "wait"}>{ended ? "Ended" : "In progress"}</RowEnd>
                <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-white/60 transition-transform ${expanded ? "rotate-180" : ""}`} />
              </button>
              {expanded && (
                <div className="py-3 text-[15px] tabular-nums">
                  <div className="grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-2 pb-1 text-[14px] text-[#E8C98F]">
                    <span>Player</span>
                    <span className="text-right">Buy-in</span>
                    <span className="text-right">Cash out</span>
                    <span className="text-right">Net</span>
                  </div>
                  {ranked.map((p) => (
                    <div key={p.name} className="grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-2 border-b border-white/[0.05] py-1.5">
                      <span className="truncate font-bold">{p.name}</span>
                      <span className="text-right">{formatCurrency(p.buyIn)}</span>
                      <span className="text-right">{p.cashOut === null ? "Not yet" : formatCurrency(p.cashOut)}</span>
                      <span className={`text-right font-bold ${p.cashOut === null ? "text-[#C9C4B8]" : p.net >= 0 ? "text-[#7DFF62]" : "text-red-400"}`}>{p.cashOut === null ? "Not yet" : formatCurrency(p.net, true)}</span>
                    </div>
                  ))}
                  <p className="pt-2.5 text-[14.5px] text-[#C9C4B8]">
                    {s.events.length} {s.events.length === 1 ? "thing" : "things"} happened, level {s.blinds.blindLevel}, blinds {blindWords(s)(s.blinds.smallBlind)} / {blindWords(s)(s.blinds.bigBlind)}
                  </p>
                </div>
              )}
              <div className="mt-2 flex gap-2.5">
                {!ended && <Link href={`/games/${encodeURIComponent(r.id)}`} className={SMALL_GO}>Open</Link>}
                <button type="button" onClick={() => void remove([r.id], "this test game")} disabled={busy} className={SMALL_STOP}>
                  {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
