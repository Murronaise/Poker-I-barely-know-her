"use client";

// H7: the full game-night QA checklist (docs/game-night-checklist.md) has 17
// steps for verifying newly-shipped features after a deploy — too many to
// run through before a real game. This is the trimmed-down subset that
// actually matters on game night itself: the things that would ruin the
// night if broken. Collapsed by default so it doesn't take over the Test
// Games page (same pattern as RawVisitLog), and the checkmarks are local
// `useState` only — there's no need to persist them past this one visit.

import { useState } from "react";
import { ChevronDown, ClipboardCheck } from "lucide-react";

const STEPS = [
  "Create the game: Start New Game, tick Test game, confirm players/blinds/timer look right.",
  "Start the clock: levels advance on schedule, break shows when due, bell/tick sounds play.",
  "Rebuy and bust a test player, then tap Undo on each — both reverse cleanly.",
  "Open the TV link and try Cast (or AirPlay) — the room can see the table.",
  "On your phone, check the bottom bar: Start/Pause, Add player and More all work.",
  "End the test game — the results screen appears with the correct winner/loser totals.",
] as const;

export default function PreGameCheck() {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState<boolean[]>(() => STEPS.map(() => false));

  const doneCount = checked.filter(Boolean).length;

  return (
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl mb-6 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 min-h-11 text-left hover:bg-white/5 transition-colors"
      >
        <span className="flex items-center gap-3">
          <ClipboardCheck className="text-[#39FF14] shrink-0" size={20} aria-hidden="true" />
          <span>
            <span className="block font-black uppercase tracking-widest text-sm">
              Pre-game check
            </span>
            <span className="block text-xs text-white/40 font-semibold mt-0.5">
              {doneCount === STEPS.length
                ? "All checked — you're good to go"
                : `${STEPS.length} quick things to confirm before tonight ${doneCount > 0 ? `(${doneCount}/${STEPS.length})` : ""}`}
            </span>
          </span>
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`text-white/40 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="px-5 pb-5 flex flex-col gap-2.5 border-t border-white/10 pt-4">
          {STEPS.map((step, i) => (
            <label
              key={i}
              className="flex items-start gap-3 min-h-11 cursor-pointer group"
            >
              <input
                type="checkbox"
                checked={checked[i]}
                onChange={() =>
                  setChecked((prev) => prev.map((c, idx) => (idx === i ? !c : c)))
                }
                className="mt-0.5 w-5 h-5 shrink-0 rounded accent-[#39FF14] cursor-pointer"
              />
              <span
                className={`text-sm font-semibold leading-snug transition-colors ${
                  checked[i] ? "text-white/40 line-through" : "text-white/80 group-hover:text-white"
                }`}
              >
                {step}
              </span>
            </label>
          ))}
          <p className="text-xs text-white/50 mt-1">
            Full feature-by-feature QA checklist:{" "}
            <code className="text-white/50">docs/game-night-checklist.md</code>
          </p>
        </div>
      )}
    </div>
  );
}
