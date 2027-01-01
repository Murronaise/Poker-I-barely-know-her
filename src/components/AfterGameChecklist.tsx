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

import { Brass, Check, ChevronRight } from "@/components/icons";
import { ROW, RowWords } from "@/components/vault/Row";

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
  /** A picture from public/icons/brass. */
  icon: string;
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
      icon: "scales",
      done: !hasChipDiscrepancy,
      label: hasChipDiscrepancy
        ? "The chips didn't add up"
        : "The chips added up",
      hint: "See the note on the results",
      onClick: hasChipDiscrepancy ? onViewResults : undefined,
    },
    {
      key: "poster",
      icon: "picture",
      done: posterShared,
      label: posterShared ? "Poster shared" : "Share the results poster",
      hint: "Tap once you've sent it",
      onClick: onTogglePosterShared,
    },
    {
      key: "payments",
      icon: "putin",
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
      icon: "trophy",
      done: allPayoutsSettled,
      label: allPayoutsSettled ? "Winners paid" : "Pay the winners",
      hint: "See who's due what",
      onClick: allPayoutsSettled ? undefined : onViewPayouts,
    },
  ];

  const left = rows.filter((r) => !r.done);
  const finished = rows.filter((r) => r.done);

  return (
    <section aria-label="After the game" className="mt-5">
      <h2 className="text-[19px] font-bold leading-tight">{left.length === 0 ? "All wrapped up" : left.length === 1 ? "One job left" : `${left.length} jobs left`}</h2>
      {left.map((row) => (
        <button key={row.key} type="button" onClick={row.onClick} aria-pressed={row.key === "poster" ? false : undefined} className={ROW}>
          <Brass name={row.icon} size={27} />
          <RowWords title={row.label} detail={row.hint} />
          {row.key === "poster" ? (
            <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-white/35" />
          ) : (
            <ChevronRight size={18} className="shrink-0 text-[#C9C4B8]" aria-hidden="true" />
          )}
        </button>
      ))}
      {finished.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap items-center gap-x-4">
          {finished.map((row) => {
            const words = (
              <>
                <Check size={16} strokeWidth={3} className="shrink-0 text-[#7DFF62]" aria-hidden="true" />
                {row.label}
              </>
            );
            return (
              <li key={row.key} className="text-[15px] font-medium text-[#C9C4B8]">
                {/* Only the poster can be un-ticked: the rest tick themselves. */}
                {row.key === "poster" ? (
                  <button type="button" aria-pressed onClick={row.onClick} className="flex min-h-11 items-center gap-1.5">
                    {words}
                  </button>
                ) : (
                  <span className="flex min-h-9 items-center gap-1.5">{words}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
