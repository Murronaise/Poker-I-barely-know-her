"use client";

// Money or points: the first choice on the new-game page. Choosing points
// swaps the buy-in and the blinds for a stack of chips each.

import Picture from "@/components/Picture";
import { blindsFor, chipCount, STACK_CHOICES } from "@/lib/points-night";

export type Stakes = "money" | "points";

const CHOICES = [
  { id: "money", title: "Money", words: "Buy-ins, rebuys and settling up.", picture: "heap" },
  { id: "points", title: "Points", words: "Same chips each. Nobody owes anybody.", picture: "league" },
] as const;

export default function PlayingFor({
  stakes,
  onStakes,
  stack,
  onStack,
}: {
  stakes: Stakes;
  onStakes: (s: Stakes) => void;
  stack: number;
  onStack: (chips: number) => void;
}) {
  const { sb, bb } = blindsFor(stack);
  return (
    <section className="rise-in mb-3 shrink-0">
      <h2 id="playing-for" className="mb-2 text-base font-black">
        What are you playing for?
      </h2>
      <div role="radiogroup" aria-labelledby="playing-for" className="grid grid-cols-2 gap-2.5">
        {CHOICES.map((c) => {
          const on = stakes === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onStakes(c.id)}
              className={`relative flex min-h-32 flex-col justify-start overflow-hidden rounded-2xl border p-3.5 text-left transition-all ${
                !on
                  ? "border-white/10 bg-white/5 hover:border-white/30"
                  : c.id === "points"
                    ? "border-[#a78bfa] bg-[linear-gradient(150deg,rgba(167,139,250,0.28),rgba(167,139,250,0.05))] shadow-[0_0_22px_rgba(167,139,250,0.25)]"
                    : "border-[#39FF14]/70 bg-[linear-gradient(150deg,rgba(57,255,20,0.18),rgba(57,255,20,0.03))] shadow-[0_0_22px_rgba(57,255,20,0.2)]"
              }`}
            >
              <span aria-hidden className={`pointer-events-none absolute -bottom-2 -right-2 w-20 max-[359px]:-bottom-3 max-[359px]:w-14 transition-opacity ${on ? "" : "opacity-50"}`}>
                <Picture name={c.picture} eager />
              </span>
              <span className="relative text-lg font-black leading-tight">{c.title}</span>
              <span className="relative mt-1 max-w-36 text-sm leading-snug text-white/80">{c.words}</span>
            </button>
          );
        })}
      </div>
      {stakes === "points" && (
        <div className="mt-2.5 rounded-2xl border border-[#a78bfa]/35 bg-[#a78bfa]/[0.07] p-3.5">
          <h3 id="chips-each" className="text-base font-bold">
            Chips each
          </h3>
          <div role="radiogroup" aria-labelledby="chips-each" className="mt-2 grid grid-cols-4 gap-1.5">
            {STACK_CHOICES.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={stack === n}
                onClick={() => onStack(n)}
                className={`min-h-11 rounded-xl border text-base font-bold tabular-nums transition-colors ${
                  stack === n ? "border-[#a78bfa] bg-[#a78bfa]/25 text-white" : "border-white/10 bg-black/30 text-white/75 hover:border-[#a78bfa]/50"
                }`}
              >
                {chipCount(n)}
              </button>
            ))}
          </div>
          <p className="mt-2.5 text-sm text-white/75">
            Blinds start at {chipCount(sb)} / {chipCount(bb)} and double each level. The night counts towards Top of the League, not The Rich List.
          </p>
        </div>
      )}
    </section>
  );
}
