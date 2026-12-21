"use client";

// F7: "After the game" admin checklist, at the top of the game history page.
// Three of the four rows tick themselves from data the page already loaded
// (no new queries) — results/chip-count, payments collected, winners paid.
// The fourth (poster shared) has no tracking field anywhere in the schema
// (checked — no `shared_at`/`poster_shared`/`share_count` column exists), so
// it's a plain local `useState` checkbox, same precedent as H7's "Pre-game
// check" card: honest about what can and can't tick itself, not persisted,
// reset on every page load.
//
// Whether the card renders at all is decided by the caller (GameHistoryDetails)
// from the three data-backed rows only — the poster checkbox never keeps an
// otherwise fully-settled game's card alive, since it always starts unchecked
// on a fresh load and would otherwise make an old, long-settled game show this
// card forever.

import { Check, Circle, ClipboardCheck } from "lucide-react";

export type AfterGameChecklistProps = {
  /** From game.chipDiscrepancyPence — true once a chip/buy-in mismatch was flagged for this session. */
  hasChipDiscrepancy: boolean;
  /** How many incoming settlement rows (losers) are still unpaid. */
  unpaidCount: number;
  /** True when every outgoing payout (winner) row is marked settled — vacuously true when there are none. */
  allPayoutsSettled: boolean;
  /** Local-only "poster shared" tick — not persisted anywhere. */
  posterShared: boolean;
  onTogglePosterShared: () => void;
  /** Jumps to the Standings tab, where the chip-discrepancy note already renders. */
  onViewResults: () => void;
  /** Copies the WhatsApp chase message (same action as the Payments-tab button) and switches there. */
  onChaseUnpaid: () => void;
  /** Jumps to the Payments tab, where the outgoing/payout rows and "Pay winners" link live. */
  onViewPayouts: () => void;
};

type Row = {
  key: string;
  done: boolean;
  label: string;
  onClick?: () => void;
};

export default function AfterGameChecklist({
  hasChipDiscrepancy,
  unpaidCount,
  allPayoutsSettled,
  posterShared,
  onTogglePosterShared,
  onViewResults,
  onChaseUnpaid,
  onViewPayouts,
}: AfterGameChecklistProps) {
  const rows: Row[] = [
    {
      key: "results",
      done: !hasChipDiscrepancy,
      label: hasChipDiscrepancy
        ? "Chip count was off — check the discrepancy note"
        : "Results checked — chip count matched the buy-ins",
      onClick: hasChipDiscrepancy ? onViewResults : undefined,
    },
    {
      key: "poster",
      done: posterShared,
      label: posterShared ? "Poster shared" : "Share the results poster",
      onClick: onTogglePosterShared,
    },
    {
      key: "payments",
      done: unpaidCount === 0,
      label:
        unpaidCount === 0
          ? "Payments collected — everyone's settled up"
          : `${unpaidCount} ${unpaidCount === 1 ? "player" : "players"} still ${unpaidCount === 1 ? "owes" : "owe"} — chase them`,
      onClick: unpaidCount > 0 ? onChaseUnpaid : undefined,
    },
    {
      key: "winners",
      done: allPayoutsSettled,
      label: allPayoutsSettled ? "Winners paid" : "Pay the winners",
      onClick: allPayoutsSettled ? undefined : onViewPayouts,
    },
  ];

  const doneCount = rows.filter((r) => r.done).length;

  return (
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-5 md:p-6 mb-5 shrink-0">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/20 shrink-0">
          <ClipboardCheck className="text-[#39FF14]" size={18} aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-black uppercase tracking-widest text-white">After the game</h2>
          <p className="text-xs text-white/55 font-semibold mt-0.5">
            {doneCount === rows.length ? "All done" : `${doneCount}/${rows.length} done`}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {rows.map((row) => {
          const clickable = Boolean(row.onClick);
          return (
            <button
              key={row.key}
              type="button"
              disabled={!clickable}
              onClick={row.onClick}
              aria-pressed={row.key === "poster" ? posterShared : undefined}
              className={`flex items-center gap-3 min-h-11 px-3 rounded-xl text-left transition-colors w-full ${
                clickable
                  ? "bg-white/[0.02] hover:bg-[#39FF14]/10 border border-white/5 hover:border-[#39FF14]/30 cursor-pointer"
                  : "border border-transparent cursor-default"
              }`}
            >
              {row.done ? (
                <Check size={18} className="text-[#39FF14] shrink-0" aria-hidden="true" />
              ) : (
                <Circle size={18} className="text-white/25 shrink-0" aria-hidden="true" />
              )}
              <span
                className={`text-sm font-bold leading-snug ${
                  row.done ? "text-white/55 line-through decoration-white/20" : "text-white/80"
                }`}
              >
                {row.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
