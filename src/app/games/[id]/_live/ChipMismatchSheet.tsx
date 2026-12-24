"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Scale, X } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { PlayerState } from "./types";
import { formatMoney } from "@/lib/money";
import { rescaleByWinningsPence } from "@/lib/table-tools";
import { PILL, PILL_OFF, PILL_ON } from "./cardSheet";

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
  /** Open straight at the even split's before-and-after, from End Game's
   * count-up. Cancelling then closes the sheet, back to the count-up. */
  startWithSplit?: boolean;
};

/**
 * B6: "who's wrong?" — replaces the old toast-based Auto-Balance action.
 * Lists every player's cash-out next to their buy-in so the host can find
 * and fix the real typo or missed rebuy, instead of silently spreading it
 * across the winners. Live-recomputes the running totals as the host edits
 * any row. The even-split rescale is kept, but only as a de-emphasized
 * last resort with the resulting changes shown before they're applied.
 */
export default function ChipMismatchSheet({
  players,
  onResolved,
  onClose,
  startWithSplit = false,
}: ChipMismatchSheetProps) {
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
  } | null>(() =>
    startWithSplit
      ? rescaleEvenlyPence(
          players.map((p) => Math.round(p.buyIn * 100)),
          players.map((p) => Math.round((p.cashOut ?? 0) * 100)),
        )
      : null,
  );

  const parseEditPence = (raw: string | undefined, fallback: number | null): number => {
    if (raw === undefined) return Math.round((fallback ?? 0) * 100);
    const n = parseFloat(raw.trim().replace(",", "."));
    // Never negative: the save refuses it, so "Done" must not accept it either.
    return Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : 0;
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

  // The other way to share it. Not offered when nobody's up.
  const byWinnings = splitPreview ? rescaleByWinningsPence(buyInPence, editedPence) : null;
  const [byWho, setByWho] = useState(false);
  const split = byWho && byWinnings ? byWinnings : splitPreview;

  const handleConfirmSplit = () => {
    if (!split) return;
    const { amountsPence, diffCents: splitDiff } = split;
    onResolved(buildCashOuts(amountsPence), splitDiff === 0 ? null : splitDiff);
  };

  // Look: an audit slip on the table — the same dark padded rail round a
  // felt face as the Table Audit card and the chip-requests review, with
  // the two totals and the gap read out of sunk chip-tray wells. Real money
  // changes hands here, so it stays sober: red/green status stripes, no
  // flourishes, and the even split kept visibly secondary.
  const well = "rounded-lg border border-white/[0.07] bg-black/45 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)]";
  const rowBase =
    "relative overflow-hidden flex items-center gap-2 pl-3.5 pr-2 py-2 rounded-xl border border-white/[0.07] bg-black/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full";

  // On <body>, so it opens above the count-up (CountUpSheet does the same).
  return createPortal(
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
        className="w-full md:max-w-md isolate table-cloth [--dim:0.5] border-[5px] border-b-0 md:border-b-[5px] table-rail rounded-t-[1.75rem] md:rounded-[1.75rem] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] [--rail-shadow:0_-10px_50px] relative max-h-[90vh] overflow-y-auto"
      >
        <div aria-hidden className="md:hidden mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-white/15" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 text-white/60 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-full hover:bg-black/30 transition-colors"
        >
          <X size={20} />
        </button>

        <div className="flex items-start gap-3 pr-10">
          <div
            className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 border-2 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] ${
              balanced ? "bg-[#39FF14]/10 border-[#39FF14]/40" : "bg-red-500/15 border-red-500/45"
            }`}
          >
            {balanced ? (
              <CheckCircle2 size={18} className="text-[#39FF14]" />
            ) : (
              <AlertTriangle size={18} className="text-red-400" />
            )}
          </div>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-white/60">
              <Scale size={11} className="text-cyan-400/80" /> Chip count audit
            </p>
            <h2 id="chip-mismatch-title" className="text-base font-black uppercase tracking-widest">
              {splitPreview ? "Check the split" : "Who\u2019s wrong?"}
            </h2>
          </div>
        </div>

        {/* The ledger: buy-ins vs cash-outs, and the gap between them. */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className={`${well} px-2.5 py-1.5 flex flex-col leading-none min-w-0`}>
            <span className="text-xs font-bold uppercase tracking-wide text-white/55 mb-1">Buy-ins</span>
            <span className="text-sm font-black tabular-nums text-white/90 truncate">
              {formatMoney(totalBuyInPence / 100)}
            </span>
          </div>
          <div className={`${well} px-2.5 py-1.5 flex flex-col leading-none min-w-0`}>
            <span className="text-xs font-bold uppercase tracking-wide text-white/55 mb-1">Cash-outs</span>
            <span className="text-sm font-black tabular-nums text-white/90 truncate">
              {formatMoney(totalCashOutPence / 100)}
            </span>
          </div>
        </div>
        <div
          role="status"
          className={`mt-2 rounded-xl border-2 px-3 py-2 flex items-center justify-between gap-2 shadow-[inset_0_2px_6px_rgba(0,0,0,0.5)] ${
            balanced ? "border-[#39FF14]/45 bg-[#39FF14]/10" : "border-red-500/55 bg-red-500/10"
          }`}
        >
          <span
            className={`text-xs font-black uppercase tracking-widest ${balanced ? "text-[#39FF14]" : "text-red-400"}`}
          >
            {balanced ? "Balanced — ready to finish" : diffCents < 0 ? "Short by" : "Over by"}
          </span>
          {!balanced && (
            <span className="text-lg font-black tabular-nums text-red-400">
              {formatMoney(Math.abs(diffCents) / 100)}
            </span>
          )}
        </div>

        {split ? (
          <>
            {byWinnings && (
              <div role="group" aria-label="How to share it" className="mt-4 grid grid-cols-2 gap-2">
                {[false, true].map((won) => (
                  <button
                    key={String(won)}
                    type="button"
                    aria-pressed={byWho === won}
                    onClick={() => setByWho(won)}
                    className={`${PILL} min-h-11 justify-center ${byWho === won ? PILL_ON : PILL_OFF}`}
                  >
                    {won ? "By who won most" : "Evenly"}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-3 pt-3 border-t border-dashed border-white/10 text-sm text-white/70 leading-relaxed">
              {split === byWinnings
                ? `The ${formatMoney(Math.abs(split.diffCents) / 100)} ${split.diffCents > 0 ? "comes off" : "goes to"} the winners, the biggest win most of all. Nobody who's down is touched.`
                : `The ${formatMoney(Math.abs(split.diffCents) / 100)} ${split.diffCents > 0 ? "comes off" : "goes on"} everyone's cash-out, the same for each.`}{" "}
              Here&apos;s each result before and after. Nothing is saved until you confirm.
            </p>
            <div className="mt-3 flex flex-col gap-1.5 max-h-[45vh] overflow-y-auto pr-1">
              {players.map((p, i) => {
                const beforeNet = editedPence[i] - buyInPence[i];
                const afterNet = split.amountsPence[i] - buyInPence[i];
                const changed = beforeNet !== afterNet;
                return (
                  <div
                    key={p.name}
                    className={`${rowBase} ${changed ? "before:bg-amber-300/80" : "before:bg-white/15"}`}
                  >
                    <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={26} className="rounded-full shrink-0" />
                    <span className="text-sm font-bold flex-1 truncate min-w-0">{p.name}</span>
                    <span className="text-xs tabular-nums shrink-0 text-right">
                      <span className="text-white/60">{formatMoney(beforeNet / 100, { signed: true })}</span>
                      <span className="text-white/50"> → </span>
                      <span className={changed ? "font-black text-white" : "text-white/60"}>
                        {formatMoney(afterNet / 100, { signed: true })}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-white/55 leading-relaxed">
              Result = cash-out minus buy-in. Total of all results after the split:{" "}
              <span className="font-bold tabular-nums text-white/70">
                {formatMoney(
                  split.amountsPence.reduce((sum, c, i) => sum + c - buyInPence[i], 0) / 100,
                  { signed: true },
                )}
              </span>
              .
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleConfirmSplit}
                className="w-full min-h-12 rounded-xl border-2 border-[#39FF14]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#39FF14] font-black text-xs uppercase tracking-widest shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_4px_0_rgba(0,0,0,0.5)] hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] active:translate-y-px transition-all"
              >
                Confirm split
              </button>
              <button
                type="button"
                onClick={() => (startWithSplit ? onClose() : setSplitPreview(null))}
                className="w-full min-h-11 rounded-xl border border-white/10 bg-black/40 text-xs font-bold text-white/60 uppercase tracking-widest shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_0_rgba(0,0,0,0.45)] hover:text-white hover:border-white/25 active:translate-y-px transition-colors"
              >
                Cancel — back to fixing
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 pt-3 border-t border-dashed border-white/10 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-white/55">
              <span>Player</span>
              <span>In · Cash-out</span>
            </p>
            <div className="mt-2 flex flex-col gap-1.5 max-h-[45vh] overflow-y-auto pr-1">
              {players.map((p, i) => (
                <div
                  key={p.name}
                  className={`${rowBase} ${edits[p.name] !== undefined ? "before:bg-cyan-400 before:shadow-[0_0_8px_rgba(34,211,238,0.6)]" : "before:bg-white/15"}`}
                >
                  <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={26} className="rounded-full shrink-0" />
                  <span className="text-sm font-bold flex-1 truncate min-w-0">{p.name}</span>
                  <span className="text-xs text-white/65 tabular-nums shrink-0">In {formatMoney(p.buyIn)}</span>
                  <div className="relative w-[76px] shrink-0">
                    <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/55 text-xs pointer-events-none">
                      £
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      pattern="[0-9]*[.,]?[0-9]*"
                      aria-label={`${p.name}'s cash-out`}
                      value={edits[p.name] ?? String(editedPence[i] / 100)}
                      onChange={(e) => setEdits((s) => ({ ...s, [p.name]: e.target.value }))}
                      className="w-full bg-black/55 border border-white/10 rounded-lg min-h-9 py-1 pl-5 pr-1.5 font-bold text-sm text-white shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)] focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all text-right tabular-nums"
                    />
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-3 text-xs text-white/60 leading-relaxed">
              Edit whichever player&apos;s cash-out is wrong (tap its box) — check the event log and chip counter first. Split the
              gap evenly only as a last resort, if nobody can tell whose count is off.
            </p>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={!balanced}
                onClick={handleDone}
                className={`w-full min-h-12 rounded-xl border-2 font-black text-xs uppercase tracking-widest transition-all ${
                  balanced
                    ? "border-[#39FF14]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#39FF14] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_4px_0_rgba(0,0,0,0.5)] hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] active:translate-y-px"
                    : "border-white/10 bg-black/40 text-white/50 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] pointer-events-none"
                }`}
              >
                Done
              </button>

              <button
                type="button"
                disabled={balanced}
                onClick={handleSplitEvenly}
                className="w-full min-h-11 rounded-xl border border-dashed border-white/15 bg-black/30 text-xs font-bold text-white/60 uppercase tracking-widest hover:text-white/75 hover:border-white/30 active:translate-y-px transition-colors disabled:opacity-30 disabled:pointer-events-none"
              >
                Split {formatMoney(Math.abs(diffCents) / 100)} evenly instead (last resort)
              </button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
