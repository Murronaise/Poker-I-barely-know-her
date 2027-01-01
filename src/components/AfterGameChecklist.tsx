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

import { Check, ChevronRight, HandCoins, Image as PosterIcon, Scale, Trophy, type LucideIcon } from "@/components/icons";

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
  icon: LucideIcon;
  done: boolean;
  label: string;
  /** A second, quieter line: what the button does. */
  hint?: string;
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
      icon: Scale,
      done: !hasChipDiscrepancy,
      label: hasChipDiscrepancy
        ? "The chips didn't add up"
        : "The chips added up",
      hint: "See the note on the results",
      onClick: hasChipDiscrepancy ? onViewResults : undefined,
    },
    {
      key: "poster",
      icon: PosterIcon,
      done: posterShared,
      label: posterShared ? "Poster shared" : "Share the results poster",
      hint: "Tap once you've sent it",
      onClick: onTogglePosterShared,
    },
    {
      key: "payments",
      icon: HandCoins,
      done: unpaidCount === 0,
      label:
        unpaidCount === 0
          ? "Everyone's paid up"
          : `${unpaidCount} ${unpaidCount === 1 ? "player" : "players"} still ${unpaidCount === 1 ? "owes" : "owe"}`,
      hint: "Copy a reminder to send",
      onClick: unpaidCount > 0 ? onChaseUnpaid : undefined,
    },
    {
      key: "winners",
      icon: Trophy,
      done: allPayoutsSettled,
      label: allPayoutsSettled ? "Winners paid" : "Pay the winners",
      hint: "See who's due what",
      onClick: allPayoutsSettled ? undefined : onViewPayouts,
    },
  ];

  const left = rows.filter((r) => !r.done);
  const finished = rows.filter((r) => r.done);

  return (
    <section aria-label="After the game" className="mb-5 shrink-0 rounded-2xl border border-white/10 bg-white/5 p-4 md:p-5">
      <h2 className="text-lg font-black leading-tight tracking-tight">
        {left.length === 0 ? "All wrapped up" : left.length === 1 ? "One job left" : `${left.length} jobs left`}
      </h2>

      {left.length > 0 && (
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {left.map((row) => (
            <button
              key={row.key}
              type="button"
              onClick={row.onClick}
              aria-pressed={row.key === "poster" ? false : undefined}
              className="group flex min-h-14 w-full items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-left transition-all hover:border-[#7DFF62]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.2)] active:translate-y-px"
            >
              <row.icon size={20} className="shrink-0 text-[#7DFF62]" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-snug text-white">{row.label}</span>
                <span className="block text-sm leading-snug text-white/65">{row.hint}</span>
              </span>
              {row.key === "poster" ? (
                <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-white/35" />
              ) : (
                <ChevronRight size={18} className="shrink-0 text-white/55" aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      )}

      {finished.length > 0 && (
        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          {finished.map((row) => {
            const words = (
              <>
                <Check size={15} strokeWidth={3} className="shrink-0 text-[#7DFF62]" aria-hidden="true" />
                {row.label}
              </>
            );
            return (
              <li key={row.key} className="text-sm font-semibold text-white/70">
                {/* Only the poster can be un-ticked: the rest tick themselves. */}
                {row.key === "poster" ? (
                  <button type="button" aria-pressed onClick={row.onClick} className="flex min-h-11 items-center gap-1.5 hover:text-white">
                    {words}
                  </button>
                ) : (
                  <span className="flex min-h-8 items-center gap-1.5">{words}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
