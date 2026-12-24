"use client";

import { useState } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { PlayerState } from "./types";
import { formatMoney } from "@/lib/money";
import { rescaleByWinningsPence } from "@/lib/table-tools";
import { PILL, PILL_OFF, PILL_ON } from "./cardSheet";
import ToolSheet, { DO_IT } from "./ToolSheet";

/**
 * The exact rescale algorithm that used to live inline in calculateResults's
 * "Auto-Balance" toast action (see git history on LiveGameBoard.tsx) — moved
 * here unchanged, not rewritten, so the math stays provably identical. A
 * chip-counting error isn't any one player's fault, so the gap is split as
 * an equal £ amount across everyone at the table (not scaled by stack
 * size — that used to make the biggest winner absorb the biggest share).
 * Works entirely in integer pence to avoid float drift; both arguments must
 * already be whole pence.
 *
 * Returns the rescaled cash-out (in pence, same order as the input) for
 * every player, plus the signed pence gap that was split (positive = chips
 * counted OVER the pot, negative = SHORT; 0 means nothing to split).
 */
export function rescaleEvenlyPence(
  buyInPence: number[],
  cashOutPence: number[],
): { amountsPence: number[]; diffCents: number } {
  const buyCents = buyInPence.reduce((s, c) => s + c, 0);
  const amounts = [...cashOutPence];
  const outCentsTotal = amounts.reduce((s, c) => s + c, 0);
  const diffCents = outCentsTotal - buyCents; // >0 chips counted OVER the pot, <0 SHORT
  const n = amounts.length;

  if (diffCents > 0) {
    // Over: remove diffCents total, split evenly, clamping anyone at 0 (a
    // cash-out can't go negative) and redistributing the leftover among
    // players not yet at the floor, until it settles.
    let pool = diffCents;
    let active = amounts.map((_, i) => i);
    while (pool > 0 && active.length > 0) {
      const m = active.length;
      const share = Math.floor(pool / m);
      const extra = pool - share * m; // 0..m-1 players get one extra penny
      const nextActive: number[] = [];
      let anyClamped = false;
      active.forEach((idx, k) => {
        const take = share + (k < extra ? 1 : 0);
        if (amounts[idx] <= take) {
          pool -= amounts[idx];
          amounts[idx] = 0;
          anyClamped = true;
        } else {
          amounts[idx] -= take;
          pool -= take;
          nextActive.push(idx);
        }
      });
      active = nextActive;
      if (!anyClamped) break;
    }
  } else if (diffCents < 0) {
    // Short: add -diffCents total, split evenly. No floor to worry about.
    const addTotal = -diffCents;
    const share = Math.floor(addTotal / n);
    const extra = addTotal - share * n;
    amounts.forEach((_, idx) => {
      amounts[idx] += share + (idx < extra ? 1 : 0);
    });
  }

  return { amountsPence: amounts, diffCents };
}

/**
 * The chips don't match the buy-ins and nobody can find why: share the gap out.
 * Opened from End Game's count-up, where the real mistake would be put right,
 * so closing this goes back there. It shows every result before and after, and
 * applies nothing until the host says so.
 */
export default function ChipMismatchSheet({
  players,
  onResolved,
  onClose,
}: {
  /** Everyone at the table, each with a cash-out already. */
  players: PlayerState[];
  /** The new cash-outs, and the signed pence gap that was shared out (null when there wasn't one). */
  onResolved: (cashOuts: Record<string, number>, chipDiscrepancyPence: number | null) => void;
  onClose: () => void;
}) {
  const [byWho, setByWho] = useState(false);
  const buyIns = players.map((p) => Math.round(p.buyIn * 100));
  const cashOuts = players.map((p) => Math.round((p.cashOut ?? 0) * 100));
  // Not offered when nobody's up.
  const byWinnings = rescaleByWinningsPence(buyIns, cashOuts);
  const split = byWho && byWinnings ? byWinnings : rescaleEvenlyPence(buyIns, cashOuts);
  const over = split.diffCents > 0;
  const gap = formatMoney(Math.abs(split.diffCents) / 100);

  return (
    <ToolSheet
      title={`${gap} too ${over ? "many" : "few"} chips`}
      onClose={onClose}
      dock={
        <button
          type="button"
          className={DO_IT}
          onClick={() =>
            onResolved(
              Object.fromEntries(players.map((p, i) => [p.name, split.amountsPence[i] / 100])),
              split.diffCents === 0 ? null : split.diffCents,
            )
          }
        >
          Share it out
        </button>
      }
    >
      <p className="text-[15px] leading-snug text-white/75">
        Can&apos;t find the mistake? {over ? "Take" : "Give"} the {gap} {over ? "off" : "to"} everyone, or just the winners.
      </p>
      {byWinnings && (
        <div role="group" aria-label="Who shares it" className="mt-3 grid grid-cols-2 gap-2">
          {[false, true].map((won) => (
            <button
              key={String(won)}
              type="button"
              aria-pressed={byWho === won}
              onClick={() => setByWho(won)}
              className={`${PILL} min-h-12 justify-center text-[15px] ${byWho === won ? PILL_ON : PILL_OFF}`}
            >
              {won ? "Just the winners" : "Everyone"}
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 text-sm text-white/70">
        {split === byWinnings ? "The biggest win takes the biggest share." : over ? "The same for everyone who still has chips." : "The same for each player."}
      </p>
      <ul className="mt-2 divide-y divide-white/[0.07] rounded-2xl border border-white/[0.07] bg-black/40 px-3">
        {players.map((p, i) => {
          const before = cashOuts[i] - buyIns[i];
          const after = split.amountsPence[i] - buyIns[i];
          return (
            <li key={p.name} className="flex min-h-12 items-center gap-2.5 py-1.5">
              <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={32} className="shrink-0 rounded-full" />
              <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{p.name}</span>
              <span className="shrink-0 text-right tabular-nums">
                {before !== after && (
                  <>
                    <span className="sr-only">was </span>
                    <span className="mr-2 text-sm text-white/60 line-through decoration-white/40">{formatMoney(before / 100, { signed: true })}</span>
                    <span className="sr-only">, now </span>
                  </>
                )}
                <span className={`text-[15px] font-black ${after > 0 ? "text-[#39FF14]" : after < 0 ? "text-red-400" : "text-white/75"}`}>
                  {formatMoney(after / 100, { signed: true })}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </ToolSheet>
  );
}
