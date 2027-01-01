"use client";

// H7: the full game-night QA checklist (docs/game-night-checklist.md) has 17
// steps for verifying newly-shipped features after a deploy — too many to
// run through before a real game. This is the trimmed-down subset that
// actually matters on game night itself: the things that would ruin the
// night if broken. Collapsed by default so it doesn't take over the Test
// Games page (same pattern as RawVisitLog), and the checkmarks are local
// `useState` only — there's no need to persist them past this one visit.

import { useState } from "react";
import Fold from "@/components/vault/Fold";

const STEPS = [
  "Create the game: Start a new game, tick Test game, confirm players/blinds/timer look right.",
  "Start the clock: levels advance on schedule, break shows when due, bell/tick sounds play.",
  "Rebuy and bust a test player, then tap Undo on each. Both should go back.",
  "Put the table on the TV, and check everyone can see it.",
  "On your phone, check the bottom bar: Start/Pause, Add player and More all work.",
  "End the test game, and check the results have the right winner and amounts.",
] as const;

export default function PreGameCheck() {
  const [checked, setChecked] = useState<boolean[]>(() => STEPS.map(() => false));

  const doneCount = checked.filter(Boolean).length;

  return (
    <Fold
      icon="ready"
      title="Before you start"
      detail={doneCount === STEPS.length ? "All checked. You're good to go" : `${STEPS.length} quick things to check before tonight${doneCount > 0 ? `, ${doneCount} done` : ""}`}
    >
      {STEPS.map((step, i) => (
        <label key={i} className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
          <input type="checkbox" checked={checked[i]} onChange={() => setChecked((prev) => prev.map((c, idx) => (idx === i ? !c : c)))} className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[#7DFF62]" />
          <span className={`text-[15px] leading-snug ${checked[i] ? "text-white/60 line-through" : "text-white"}`}>{step}</span>
        </label>
      ))}
      <p className="mt-2 text-[14.5px] text-[#C9C4B8]">The full list, one thing at a time, is in docs/game-night-checklist.md.</p>
    </Fold>
  );
}
