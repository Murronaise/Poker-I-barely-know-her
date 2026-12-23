"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Coins, Repeat, X } from "lucide-react";
import { toast } from "sonner";
import { CountInput } from "@/components/host-tools/ChipCounter";
import { stackPence, type ChipDenom } from "@/lib/chip-count";
import {
  canSubmitExchange,
  canSubmitFinalCount,
  describeChipBreakdown,
  exchangeBalance,
  type ChipCountMap,
  type ChipCountRequestKind,
} from "@/lib/chip-requests";
import {
  cancelChipCountRequest,
  submitExchangeRequest,
  submitFinalCountRequest,
  submitRebuyRequest,
  useMyChipRequest,
} from "@/lib/chip-requests-db";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useMyIdentity } from "@/lib/my-identity";
import { formatMoney, formatMoneyPence } from "@/lib/money";
import { playSound } from "@/lib/sound-pack";

type Mode = "final" | "exchange" | "rebuy";

function outcomeWords(kind: ChipCountRequestKind, yes: boolean, pence: number): string {
  if (kind === "rebuy") {
    return yes
      ? `You're back in. ${formatMoneyPence(pence, { short: true })} has gone on your buy-in.`
      : "The host said not now. Have a word with them.";
  }
  if (!yes) return "Declined — please recount and resend.";
  return kind === "final_count" ? "Confirmed — your cash-out is set." : "Confirmed — your chips have been swapped.";
}

function dismissedKey(gameId: string): string {
  return `poker-tracker:chipRequestDismissed:${gameId}`;
}

/** Last outcome this device already acknowledged for this game, so
 * reopening the sheet later (for an unrelated new request) doesn't
 * resurface an old "confirmed"/"declined" banner the player already saw. */
function loadDismissedId(gameId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(dismissedKey(gameId));
  } catch {
    return null;
  }
}

/**
 * Player-side "Count your chips": send a claimed chip count to the host as a
 * request, instead of the host doing all the counting by hand. The host
 * independently re-counts and confirms or declines — this sheet never
 * writes the live game itself, only this request (see
 * src/lib/chip-requests-db.ts / supabase/migrations/20261214_chip_count_requests.sql).
 *
 * Two modes:
 *  - Final count: one set of counts — your claimed end-of-night cash-out.
 *  - Exchange: trade small chips in for bigger ones through the host/bank.
 *    The two sides must balance in £ before Send is enabled.
 *
 * "Ask for a rebuy" opens the same sheet with a third mode of its own.
 */
export default function ChipRequestSheet({
  gameId,
  chipSet,
  rebuyAmounts,
  onClose,
}: {
  gameId: string;
  chipSet: ChipDenom[];
  /** Given when it was opened to ask for a rebuy: half, usual and double, in pounds. */
  rebuyAmounts?: number[];
  onClose: () => void;
}) {
  const identity = useMyIdentity();
  const { request, refresh } = useMyChipRequest(gameId, identity?.userId ?? null);

  const [mode, setMode] = useState<Mode>(rebuyAmounts ? "rebuy" : "final");
  const [rebuyPounds, setRebuyPounds] = useState(rebuyAmounts?.[1] ?? 0);
  const [counts, setCounts] = useState<ChipCountMap>({});
  const [giving, setGiving] = useState<ChipCountMap>({});
  const [receiving, setReceiving] = useState<ChipCountMap>({});
  const [sending, setSending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  // A resolved (confirmed/rejected) request keeps showing its outcome until
  // the player acknowledges it — after that, the same row (no new one yet)
  // shouldn't keep popping the banner back up, even across reopening the
  // sheet (see loadDismissedId).
  const [dismissedId, setDismissedId] = useState<string | null>(() => loadDismissedId(gameId));

  const [openedAt] = useState(() => Date.now());

  const waiting = request?.status === "pending";
  // A self-cancelled request needs no banner — cancelling was already the
  // player's own explicit action. Only confirmed/rejected (the HOST's
  // resolution) are worth a one-time outcome screen.
  // A rebuy's answer is only news for a couple of minutes. After that, opening
  // this means they want another one.
  const oldRebuy = request?.kind === "rebuy" && Date.parse(request.resolvedAt ?? "") < openedAt - 120_000;
  const showOutcome =
    !!request &&
    (request.status === "confirmed" || request.status === "rejected") &&
    request.id !== dismissedId &&
    !oldRebuy;
  const composing = !waiting && !showOutcome;

  const { balanced } = exchangeBalance(chipSet, giving, receiving);
  const wasBalanced = useRef(false);
  useEffect(() => {
    if (mode === "exchange" && balanced && !wasBalanced.current) playSound("balanced");
    wasBalanced.current = balanced;
  }, [mode, balanced]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const setCount = (map: ChipCountMap, setMap: (m: ChipCountMap) => void, id: string, n: number | undefined) => {
    const next = { ...map };
    if (n === undefined) delete next[id];
    else next[id] = n;
    setMap(next);
  };

  const resetDrafts = () => {
    setCounts({});
    setGiving({});
    setReceiving({});
  };

  const send = async () => {
    if (!identity?.playerName || sending) return;
    setSending(true);
    const client = createSupabaseBrowserClient();
    const result =
      mode === "rebuy"
        ? await submitRebuyRequest(client, {
            gameId,
            playerName: identity.playerName,
            amountPence: Math.round(rebuyPounds * 100),
          })
        : mode === "final"
        ? await submitFinalCountRequest(client, {
            gameId,
            playerName: identity.playerName,
            chipSet,
            counts,
            totalPence: stackPence(chipSet, counts),
          })
        : await submitExchangeRequest(client, {
            gameId,
            playerName: identity.playerName,
            chipSet,
            giving,
            receiving,
            totalPence: stackPence(chipSet, giving),
          });
    // Straight to "waiting", rather than whenever the next update comes in.
    if (result.ok) await refresh();
    setSending(false);
    if (result.ok) {
      playSound("count");
      resetDrafts();
    } else {
      toast.error("That didn't send. Check your signal and try again, or just ask the host.");
    }
  };

  const cancel = async () => {
    if (!request || cancelling) return;
    setCancelling(true);
    const client = createSupabaseBrowserClient();
    await cancelChipCountRequest(client, request.id);
    await refresh();
    setCancelling(false);
  };

  const dismissOutcome = () => {
    if (request) {
      setDismissedId(request.id);
      try {
        sessionStorage.setItem(dismissedKey(gameId), request.id);
      } catch {
        // Private mode / quota — the in-memory dismissal for this mount still works.
      }
    }
    resetDrafts();
  };

  const canSend = mode === "rebuy" ? rebuyPounds > 0 : mode === "final" ? canSubmitFinalCount(counts) : canSubmitExchange(chipSet, giving, receiving);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chip-request-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg bg-[#0E1117] border border-white/10 rounded-t-3xl md:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-10px_50px_rgba(0,0,0,0.6)] relative max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 text-white/60 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-md hover:bg-white/5 transition-colors"
        >
          <X size={20} />
        </button>

        <div className="flex items-center gap-3 pr-10">
          <div className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border bg-[#39FF14]/10 border-[#39FF14]/30">
            <Coins size={20} className="text-[#39FF14]" />
          </div>
          <h2 id="chip-request-title" className="text-base font-black uppercase tracking-widest">
            {rebuyAmounts ? "Ask for a rebuy" : "Count your chips"}
          </h2>
        </div>

        {identity === undefined && <p className="mt-4 text-sm text-white/60">Loading…</p>}

        {identity === null && <p className="mt-4 text-sm text-white/60">Log in to ask the host.</p>}

        {identity && !identity.playerName && (
          <p className="mt-4 text-sm text-white/60">
            Your account isn&apos;t linked to a player name yet — ask the host to sort that out first.
          </p>
        )}

        {identity?.playerName && waiting && request && (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-cyan-300">
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-300 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400" />
              </span>
              <p className="text-sm font-bold">{request.kind === "rebuy" ? "The host can see it…" : "Waiting for the host to confirm…"}</p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-sm text-white/70">
              {request.kind === "final_count" && "counts" in request.claimed ? (
                <>
                  You claimed{" "}
                  <span className="font-bold text-white">{describeChipBreakdown(chipSet, request.claimed.counts)}</span>{" "}
                  = <span className="font-bold text-[#39FF14]">{formatMoneyPence(request.claimedTotalPence)}</span>
                </>
              ) : "giving" in request.claimed ? (
                <>
                  You offered{" "}
                  <span className="font-bold text-white">{describeChipBreakdown(chipSet, request.claimed.giving)}</span>{" "}
                  for <span className="font-bold text-white">{describeChipBreakdown(chipSet, request.claimed.receiving)}</span>
                </>
              ) : "amount" in request.claimed ? (
                <>
                  You asked for a{" "}
                  <span className="font-bold text-[#39FF14]">
                    {formatMoneyPence(request.claimedTotalPence, { short: true })}
                  </span>{" "}
                  rebuy. Hand the money over and they&apos;ll add it.
                </>
              ) : null}
            </div>
            <button
              type="button"
              onClick={cancel}
              disabled={cancelling}
              className="w-full min-h-11 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white/60 uppercase tracking-widest hover:bg-white/10 transition-colors disabled:opacity-40"
            >
              {cancelling ? "Cancelling…" : "Cancel request"}
            </button>
          </div>
        )}

        {identity?.playerName && showOutcome && request && (
          <div className="mt-4 flex flex-col gap-3">
            <div
              className={`rounded-xl border p-3 flex items-start gap-2 ${
                request.status === "confirmed"
                  ? "bg-[#39FF14]/10 border-[#39FF14]/30 text-[#39FF14]"
                  : "bg-red-500/10 border-red-500/30 text-red-400"
              }`}
            >
              {request.status === "confirmed" ? (
                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              )}
              <p className="text-sm font-bold">
                {outcomeWords(request.kind, request.status === "confirmed", request.claimedTotalPence)}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissOutcome}
              className="w-full min-h-11 rounded-xl border-2 border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] font-black text-xs uppercase tracking-widest hover:bg-[#39FF14]/20 transition-all"
            >
              {request.status === "confirmed" || request.kind === "rebuy" ? "OK" : "Recount"}
            </button>
          </div>
        )}

        {identity?.playerName && composing && (
          <div className="mt-4 flex flex-col gap-4">
            {rebuyAmounts && (
              <>
                <p className="text-sm text-white/70">
                  Pick how much. It pops up on the host&apos;s phone, and goes on your buy-in once they tap yes.
                </p>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Rebuy amount">
                  {rebuyAmounts.map((pounds) => (
                    <button
                      key={pounds}
                      type="button"
                      onClick={() => setRebuyPounds(pounds)}
                      aria-pressed={rebuyPounds === pounds}
                      className={`min-h-14 rounded-xl border text-lg font-black tabular-nums transition-colors ${
                        rebuyPounds === pounds
                          ? "bg-[#39FF14]/15 border-[#39FF14]/60 text-[#39FF14]"
                          : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
                      }`}
                    >
                      {formatMoney(pounds, { short: true })}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className={rebuyAmounts ? "hidden" : "flex gap-2"}>
              <button
                type="button"
                onClick={() => setMode("final")}
                aria-pressed={mode === "final"}
                className={`flex-1 min-h-10 rounded-xl border font-bold text-xs uppercase tracking-widest transition-colors ${
                  mode === "final"
                    ? "bg-[#39FF14]/15 border-[#39FF14]/50 text-[#39FF14]"
                    : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"
                }`}
              >
                Final count
              </button>
              <button
                type="button"
                onClick={() => setMode("exchange")}
                aria-pressed={mode === "exchange"}
                className={`flex-1 min-h-10 rounded-xl border font-bold text-xs uppercase tracking-widest transition-colors inline-flex items-center justify-center gap-1.5 ${
                  mode === "exchange"
                    ? "bg-cyan-400/15 border-cyan-400/50 text-cyan-300"
                    : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"
                }`}
              >
                <Repeat size={12} /> Exchange
              </button>
            </div>

            {mode === "rebuy" ? null : mode === "final" ? (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-white/60">
                  Count every chip you&apos;re cashing out. The host will independently re-count before it&apos;s applied.
                </p>
                <div className="flex flex-wrap gap-2">
                  {chipSet.map((d) => (
                    <CountInput key={d.id} denom={d} value={counts[d.id]} onChange={(n) => setCount(counts, setCounts, d.id, n)} />
                  ))}
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between">
                  <span className="text-xs font-bold tracking-widest uppercase text-white/55">Total</span>
                  <span className="text-xl font-black tabular-nums text-[#39FF14]">
                    {formatMoneyPence(stackPence(chipSet, counts))}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <p className="text-sm text-white/60">
                  Count what you&apos;re giving and what you want back. Both sides must balance in £ before you can send —
                  consolidation only happens through the host now, never player-to-player.
                </p>
                {(
                  [
                    { label: "Giving", map: giving, setMap: setGiving, color: "text-red-400" },
                    { label: "Receiving", map: receiving, setMap: setReceiving, color: "text-[#39FF14]" },
                  ] as const
                ).map((side) => (
                  <div key={side.label} className="flex flex-col gap-2">
                    <p className={`text-xs font-bold tracking-widest uppercase ${side.color}`}>{side.label}</p>
                    <div className="flex flex-wrap gap-2">
                      {chipSet.map((d) => (
                        <CountInput
                          key={d.id}
                          denom={d}
                          value={side.map[d.id]}
                          onChange={(n) => setCount(side.map, side.setMap, d.id, n)}
                        />
                      ))}
                    </div>
                    <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 flex items-center justify-between">
                      <span className="text-xs font-bold tracking-widest uppercase text-white/55">Worth</span>
                      <span className={`text-lg font-black tabular-nums ${side.color}`}>
                        {formatMoneyPence(stackPence(chipSet, side.map))}
                      </span>
                    </div>
                  </div>
                ))}
                <div
                  className={`rounded-xl border p-2.5 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest ${
                    balanced
                      ? "border-[#39FF14]/40 bg-[#39FF14]/10 text-[#39FF14]"
                      : "border-white/10 bg-white/5 text-white/55"
                  }`}
                >
                  {balanced ? (
                    <>
                      <CheckCircle2 size={14} /> Balanced
                    </>
                  ) : (
                    "Both sides must match to send"
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!canSend || sending}
              onClick={() => void send()}
              className={`w-full min-h-11 rounded-xl border-2 font-black text-xs uppercase tracking-widest transition-all ${
                canSend && !sending
                  ? "border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]"
                  : "border-white/10 bg-white/5 text-white/50 pointer-events-none"
              }`}
            >
              {sending ? "Sending…" : mode === "rebuy" ? "Ask the host" : "Send to host"}
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
