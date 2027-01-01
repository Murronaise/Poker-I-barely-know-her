"use client";

// Cash game, tournament or points: the first choice on the new-game page. Points swaps the buy-in and the blinds for
// a stack of chips each; a tournament has boxes of its own (TournamentStep).

import { blindsFor, chipCount, STACK_CHOICES } from "@/lib/points-night";
import { Choices, HINT } from "./parts";

export type Stakes = "money" | "points" | "tournament";

const CHOICES = [
  { id: "money", title: "Cash", words: "Buy in, rebuy and cash out for real money." },
  { id: "tournament", title: "Tournament", words: "Pay to enter. Last one with chips wins." },
  { id: "points", title: "Points", words: "Same chips each. Nobody owes anybody." },
] as const;

export default function PlayingFor({ choices, stakes, onStakes }: { /** The ones on offer. */ choices: readonly Stakes[]; stakes: Stakes; onStakes: (s: Stakes) => void }) {
  return (
    <section className="px-5">
      {choices.length > 1 && (
        <div role="radiogroup" aria-label="What are you playing?" className="flex border-b border-white/15">
          {CHOICES.filter((c) => choices.includes(c.id)).map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={stakes === c.id}
              onClick={() => onStakes(c.id)}
              className={`-mb-px min-h-12 flex-auto border-b-[3px] text-[17px] font-bold transition-colors ${stakes === c.id ? "border-[#7DFF62] text-[#7DFF62]" : "border-transparent text-[#C9C4B8] hover:text-white"}`}
            >
              {c.title}
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 text-center text-[15px] font-medium text-[#C9C4B8]">{CHOICES.find((c) => c.id === stakes)?.words}</p>
    </section>
  );
}

/** On a points night, how many chips everybody starts with. */
export function ChipsEachStep({ stack, onStack }: { stack: number; onStack: (chips: number) => void }) {
  const { sb, bb } = blindsFor(stack);
  return (
    <>
      <Choices label="Chips each" value={stack} options={STACK_CHOICES.map((n) => [n, chipCount(n)] as const)} onPick={onStack} />
      <p className={HINT}>
        Blinds start at {chipCount(sb)} / {chipCount(bb)} and double each level. The night counts towards Top of the League, not The Rich List.
      </p>
    </>
  );
}
