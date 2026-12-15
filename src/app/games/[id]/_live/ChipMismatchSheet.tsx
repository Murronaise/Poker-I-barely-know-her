"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Pencil, X } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { PlayerState } from "./types";
import { formatMoney } from "@/lib/money";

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

type ChipMismatchSheetProps = {
  /** The live table at the moment the mismatch was detected. `cashOut` is
   * never null here — calculateResults already checked nobody is missing
   * one before opening this sheet. */
  players: PlayerState[];
  /**
   * Called once the host has either fixed the real error by hand (every
   * edited cash-out, `chipDiscrepancyPence` is `null` — no rescale
   * happened) or fallen back to the even split (`chipDiscrepancyPence` is
   * the signed pence gap that got spread around). The caller applies the
   * cash-outs, records the discrepancy, closes this sheet and proceeds
   * straight to the End Game confirm dialog.
   */
  onResolved: (cashOuts: Record<string, number>, chipDiscrepancyPence: number | null) => void;
  /** Closes the sheet with no changes applied — same as the old toast
   * simply timing out or being dismissed. */
  onClose: () => void;
};

/**
 * B6: "who's wrong?" — replaces the old toast-based Auto-Balance action.
 * Lists every player's cash-out next to their buy-in so the host can find
 * and fix the real typo or missed rebuy, instead of silently spreading it
 * across the winners. Live-recomputes the running totals as the host edits
 * any row. The even-split rescale is kept, but only as a de-emphasized
 * last resort with the resulting changes shown before they're applied.
 */
export default function ChipMismatchSheet({ players, onResolved, onClose }: ChipMismatchSheetProps) {
  // Raw text per player, mirroring the table's own draft-input pattern —
  // undefined means "use the player's current cash-out unedited".
  const [edits, setEdits] = useState<Record<string, string>>({});
  // Set when the host taps "Split evenly": the sheet then shows a before/after
  // preview and nothing is applied until they confirm it. Computed once at tap
  // time from the same rescaleEvenlyPence the confirm applies, so what the
  // preview shows is exactly what gets saved.
  const [splitPreview, setSplitPreview] = useState<{
    amountsPence: number[];
    diffCents: number;
  } | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const parseEditPence = (raw: string | undefined, fallback: number | null): number => {
    if (raw === undefined) return Math.round((fallback ?? 0) * 100);
    const n = parseFloat(raw.trim().replace(",", "."));
    return Number.isFinite(n) ? Math.round(n * 100) : 0;
  };

  const buyInPence = players.map((p) => Math.round(p.buyIn * 100));
  const editedPence = players.map((p) => parseEditPence(edits[p.name], p.cashOut));
  const totalBuyInPence = buyInPence.reduce((s, c) => s + c, 0);
  const totalCashOutPence = editedPence.reduce((s, c) => s + c, 0);
  // Same exact-penny comparison as calculateResults — don't drift from it.
  const diffCents = totalCashOutPence - totalBuyInPence;
  const balanced = diffCents === 0;

  const buildCashOuts = (pence: number[]): Record<string, number> =>
    Object.fromEntries(players.map((p, i) => [p.name, pence[i] / 100]));

  const handleDone = () => {
    if (!balanced) return;
    onResolved(buildCashOuts(editedPence), null);
  };

  const handleSplitEvenly = () => {
    setSplitPreview(rescaleEvenlyPence(buyInPence, editedPence));
  };

  const handleConfirmSplit = () => {
    if (!splitPreview) return;
    const { amountsPence, diffCents: splitDiff } = splitPreview;
    onResolved(buildCashOuts(amountsPence), splitDiff === 0 ? null : splitDiff);
  };

  const focusRow = (name: string) => {
    const el = inputRefs.current[name];
    el?.focus();
    el?.select();
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chip-mismatch-title"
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
        className="w-full md:max-w-sm bg-[#0E1117] border border-white/10 rounded-t-3xl md:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-10px_50px_rgba(0,0,0,0.6)] relative max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 text-white/50 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-md hover:bg-white/5 transition-colors"
        >
          <X size={20} />
        </button>

        <div className="flex items-start gap-3 pr-10">
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border ${
              balanced ? "bg-[#39FF14]/10 border-[#39FF14]/30" : "bg-red-500/15 border-red-500/30"
            }`}
          >
            {balanced ? (
              <CheckCircle2 size={20} className="text-[#39FF14]" />
            ) : (
              <AlertTriangle size={20} className="text-red-400" />
            )}
          </div>
          <div>
            <h2 id="chip-mismatch-title" className="text-base font-black uppercase tracking-widest">
              {splitPreview ? "Check the split" : "Who\u2019s wrong?"}
            </h2>
            <p className="text-xs text-white/50 mt-0.5">
              Buy-ins {formatMoney(totalBuyInPence / 100)} · Cash-outs {formatMoney(totalCashOutPence / 100)}
              {balanced ? (
                <span className="text-[#39FF14] font-bold"> — balanced, ready to finish</span>
              ) : (
                <>
                  {" — "}
                  {diffCents < 0 ? "short by" : "over by"}{" "}
                  <span className="text-red-400 font-bold">{formatMoney(Math.abs(diffCents) / 100)}</span>
                </>
              )}
            </p>
          </div>
        </div>

        {splitPreview ? (
          <>
            <p className="mt-4 text-xs text-white/60 leading-relaxed">
              Splitting {formatMoney(Math.abs(splitPreview.diffCents) / 100)} evenly{" "}
              {splitPreview.diffCents > 0 ? "takes it off" : "adds it to"} everyone&apos;s cash-out. Here&apos;s
              each player&apos;s result before and after. Nothing is saved until you confirm.
            </p>
            <div className="mt-3 flex flex-col gap-1.5 max-h-[45vh] overflow-y-auto pr-1">
              {players.map((p, i) => {
                const beforeNet = editedPence[i] - buyInPence[i];
                const afterNet = splitPreview.amountsPence[i] - buyInPence[i];
                const changed = beforeNet !== afterNet;
                return (
                  <div key={p.name} className="flex items-center gap-2 px-2 py-2 rounded-lg bg-white/5">
                    <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={26} className="rounded-full shrink-0" />
                    <span className="text-sm font-bold flex-1 truncate min-w-0">{p.name}</span>
                    <span className="text-xs tabular-nums shrink-0 text-right">
                      <span className="text-white/50">{formatMoney(beforeNet / 100, { signed: true })}</span>
                      <span className="text-white/30"> → </span>
                      <span className={changed ? "font-black text-white" : "text-white/50"}>
                        {formatMoney(afterNet / 100, { signed: true })}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-white/40 leading-relaxed">
              Result = cash-out minus buy-in. Total of all results after the split:{" "}
              {formatMoney(
                splitPreview.amountsPence.reduce((sum, c, i) => sum + c - buyInPence[i], 0) / 100,
                { signed: true },
              )}
              .
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleConfirmSplit}
                className="w-full min-h-11 rounded-xl border-2 border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] font-black text-xs uppercase tracking-widest hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] transition-all"
              >
                Confirm split
              </button>
              <button
                type="button"
                onClick={() => setSplitPreview(null)}
                className="w-full min-h-11 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white/60 uppercase tracking-widest hover:bg-white/10 transition-colors"
              >
                Cancel — back to fixing
              </button>
            </div>
          </>
        ) : (
          <>
        <div className="mt-4 flex flex-col gap-1.5 max-h-[45vh] overflow-y-auto pr-1">
            {players.map((p, i) => (
              <div key={p.name} className="flex items-center gap-1.5 px-2 py-2 rounded-lg bg-white/5">
                <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={26} className="rounded-full shrink-0" />
                <span className="text-sm font-bold flex-1 truncate min-w-0">{p.name}</span>
                <span className="text-xs text-white/55 tabular-nums shrink-0">In {formatMoney(p.buyIn)}</span>
                <div className="relative w-[72px] shrink-0">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-xs pointer-events-none">
                    £
                  </span>
                  <input
                    ref={(el) => {
                      inputRefs.current[p.name] = el;
                    }}
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]*[.,]?[0-9]*"
                    aria-label={`${p.name}'s cash-out`}
                    value={edits[p.name] ?? String(editedPence[i] / 100)}
                    onChange={(e) => setEdits((s) => ({ ...s, [p.name]: e.target.value }))}
                    className="w-full bg-black/40 border border-white/10 rounded-md min-h-9 py-1 pl-5 pr-1.5 font-bold text-sm text-white focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all text-right tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => focusRow(p.name)}
                  className="h-7 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-black uppercase tracking-wide text-white/60 shrink-0 inline-flex items-center gap-1 transition-colors"
                >
                  <Pencil size={10} /> Fix
                </button>
              </div>
            ))}
          </div>

          <p className="mt-3 text-xs text-white/45 leading-relaxed">
            Fix whichever player&apos;s cash-out is wrong — check the event log and chip counter first. Split the
            gap evenly only as a last resort, if nobody can tell whose count is off.
          </p>

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              disabled={!balanced}
              onClick={handleDone}
              className={`w-full min-h-11 rounded-xl border-2 font-black text-xs uppercase tracking-widest transition-all ${
                balanced
                  ? "border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]"
                  : "border-white/10 bg-white/5 text-white/30 pointer-events-none"
              }`}
            >
              Done
            </button>

            <button
              type="button"
              disabled={balanced}
              onClick={handleSplitEvenly}
              className="w-full min-h-11 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white/50 uppercase tracking-widest hover:bg-white/10 transition-colors disabled:opacity-30 disabled:pointer-events-none"
            >
              Split {formatMoney(Math.abs(diffCents) / 100)} evenly instead (last resort)
            </button>
          </div>
        </>
        )}
      </motion.div>
    </motion.div>
  );
}
