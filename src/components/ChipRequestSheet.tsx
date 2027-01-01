"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "@/components/icons";
import { toast } from "sonner";
import ToolSheet, { DO_IT } from "@/app/games/[id]/_live/ToolSheet";
import { PILL, PILL_OFF, PILL_ON } from "@/app/games/[id]/_live/cardSheet";
import ChipRows from "@/components/ChipRows";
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
  if (!yes) return "The host got a different number. Count them again, and send it again.";
  return kind === "final_count"
    ? `The host got the same. You're cashing out ${formatMoneyPence(pence)}.`
    : "Done. Your chips have been swapped.";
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
 * A player counts their own chips and sends the number to the host. The host
 * counts them too, and it only goes through once the two match. This never
 * writes the live game itself, only the request (see src/lib/chip-requests-db.ts
 * and supabase/migrations/20261214_chip_count_requests.sql).
 *
 *  - Cashing out: what they've got at the end of the night.
 *  - Swapping: small chips for bigger ones. Both sides have to be worth the same.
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

  const { balanced, givingPence, receivingPence } = exchangeBalance(chipSet, giving, receiving);
  const wasBalanced = useRef(false);
  useEffect(() => {
    if (mode === "exchange" && balanced && !wasBalanced.current) playSound("balanced");
    wasBalanced.current = balanced;
  }, [mode, balanced]);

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
    const through = await cancelChipCountRequest(client, request.id);
    if (!through) toast.error("That's still with the host. Check your signal and try again.");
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

  const linked = !!identity?.playerName;
  const counting = linked && composing && mode !== "rebuy";
  const pence = mode === "final" ? stackPence(chipSet, counts) : givingPence;

  return (
    <ToolSheet
      title={rebuyAmounts ? "Ask for a rebuy" : "Count your chips"}
      onClose={onClose}
      dock={
        linked && composing ? (
          <>
            {counting && (
              <p role="status" className="mb-2.5 flex items-baseline justify-between gap-3">
                <span className="text-sm font-bold text-white/75">
                  {mode === "final"
                    ? "Your stack"
                    : balanced
                      ? "Same on both sides"
                      : givingPence === receivingPence
                        ? "Both sides have to match"
                        : givingPence > receivingPence
                          ? `${formatMoneyPence(givingPence - receivingPence)} more to get back`
                          : `${formatMoneyPence(receivingPence - givingPence)} more to hand over`}
                </span>
                <span
                  className={`shrink-0 text-2xl font-black leading-none tabular-nums ${
                    pence > 0 && (mode === "final" || balanced) ? "text-[#7DFF62]" : "text-white/55"
                  }`}
                >
                  {formatMoneyPence(pence)}
                </span>
              </p>
            )}
            <button type="button" disabled={!canSend || sending} onClick={() => void send()} className={DO_IT}>
              {sending ? "Sending…" : mode === "rebuy" ? "Ask the host" : "Send it to the host"}
            </button>
          </>
        ) : undefined
      }
    >
      {identity === undefined && <p className="text-sm text-white/70">Just a second…</p>}
      {identity === null && <p className="text-sm text-white/70">Log in first, so the host knows who&apos;s asking.</p>}
      {identity && !linked && (
        <p className="text-sm text-white/70">Your login isn&apos;t matched to a player yet. Ask the host to sort that out.</p>
      )}

      {linked && waiting && request && (
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-base font-bold text-cyan-300">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-300 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400" />
            </span>
            {request.kind === "rebuy"
              ? "The host can see it"
              : request.kind === "final_count"
                ? "Now the host counts them too"
                : "The host's checking the swap"}
          </p>
          <div className="rounded-2xl border border-white/[0.07] bg-[#070909]/60 p-3.5 text-[15px] leading-snug text-white/75 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)]">
            {request.kind === "final_count" && "counts" in request.claimed ? (
              <>
                <b className="block text-3xl font-black leading-none tabular-nums text-[#7DFF62]">
                  {formatMoneyPence(request.claimedTotalPence)}
                </b>
                <span className="mt-2 block">{describeChipBreakdown(chipSet, request.claimed.counts)}</span>
              </>
            ) : "giving" in request.claimed ? (
              <>
                Your <b className="text-white">{describeChipBreakdown(chipSet, request.claimed.giving)}</b> for{" "}
                <b className="text-white">{describeChipBreakdown(chipSet, request.claimed.receiving)}</b>
              </>
            ) : "amount" in request.claimed ? (
              <>
                You asked for a{" "}
                <b className="text-[#7DFF62]">{formatMoneyPence(request.claimedTotalPence, { short: true })}</b> rebuy. Hand the
                money over and they&apos;ll add it.
              </>
            ) : null}
          </div>
          <button
            type="button"
            onClick={cancel}
            disabled={cancelling}
            className="min-h-11 w-full rounded-xl border border-white/10 bg-black/40 text-sm font-bold text-white/70 transition-colors hover:text-white disabled:opacity-40"
          >
            {cancelling ? "Taking it back…" : "Take it back"}
          </button>
        </div>
      )}

      {linked && showOutcome && request && (
        <div className="flex flex-col gap-3">
          <p
            className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-base font-bold leading-snug ${
              request.status === "confirmed"
                ? "border-[#7DFF62]/40 bg-[#0b2411]/90 text-[#7DFF62]"
                : "border-red-500/40 bg-[#26090d]/90 text-red-300"
            }`}
          >
            {request.status === "confirmed" ? (
              <CheckCircle2 size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
            )}
            {outcomeWords(request.kind, request.status === "confirmed", request.claimedTotalPence)}
          </p>
          <button type="button" onClick={dismissOutcome} className={DO_IT}>
            {request.status === "confirmed" || request.kind === "rebuy" ? "OK" : "Count again"}
          </button>
        </div>
      )}

      {linked && composing && mode === "rebuy" && rebuyAmounts && (
        <div className="flex flex-col gap-3">
          <p className="text-[15px] leading-snug text-white/75">
            Pick how much. It pops up on the host&apos;s phone, and goes on your buy-in once they tap yes.
          </p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Rebuy amount">
            {rebuyAmounts.map((pounds) => (
              <button
                key={pounds}
                type="button"
                onClick={() => setRebuyPounds(pounds)}
                aria-pressed={rebuyPounds === pounds}
                className={`min-h-16 rounded-xl border text-xl font-black tabular-nums transition-colors ${
                  rebuyPounds === pounds ? PILL_ON : PILL_OFF
                }`}
              >
                {formatMoney(pounds, { short: true })}
              </button>
            ))}
          </div>
        </div>
      )}

      {counting && (
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="What for">
            {(
              [
                ["final", "Cashing out"],
                ["exchange", "Swapping chips"],
              ] as const
            ).map(([id, words]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                aria-pressed={mode === id}
                className={`${PILL} min-h-11 justify-center ${mode === id ? PILL_ON : PILL_OFF}`}
              >
                {words}
              </button>
            ))}
          </div>
          <p className="text-[15px] leading-snug text-white/75">
            {mode === "final"
              ? "Count everything in front of you. The host counts it too, and it goes through when you both get the same."
              : "Trade small chips for bigger ones with the host. What you get back has to be worth what you hand over."}
          </p>
          {mode === "final" ? (
            <ChipRows label="Your chips" set={chipSet} counts={counts} onChange={setCounts} />
          ) : (
            <>
              <h3 className="mt-1 text-base font-black">You hand over</h3>
              <ChipRows label="You hand over" set={chipSet} counts={giving} onChange={setGiving} />
              <h3 className="mt-1 text-base font-black">You get back</h3>
              <ChipRows label="You get back" set={chipSet} counts={receiving} onChange={setReceiving} />
            </>
          )}
        </div>
      )}
    </ToolSheet>
  );
}
