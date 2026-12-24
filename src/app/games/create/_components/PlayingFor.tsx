"use client";

// Cash game, points or tournament: the first choice on the new-game page.
// Points swaps the buy-in and the blinds for a stack of chips each; a
// tournament has a step of its own (TournamentStep).

import Image from "next/image";
import Picture from "@/components/Picture";
import { blindsFor, chipCount, STACK_CHOICES } from "@/lib/points-night";

export type Stakes = "money" | "points" | "tournament";

const CHOICES = [
  { id: "money", title: "Cash game", words: "Buy in, rebuy and cash out for real money.", picture: "heap" },
  { id: "points", title: "Points", words: "Same chips each. Nobody owes anybody.", picture: "league" },
  { id: "tournament", title: "Tournament", words: "Everyone pays the same to enter. Last one with chips wins.", picture: null },
] as const;

export default function PlayingFor({
  choices,
  stakes,
  onStakes,
  stack,
  onStack,
}: {
  /** The ones on offer. A tournament takes the whole width under the other two. */
  choices: readonly Stakes[];
  stakes: Stakes;
  onStakes: (s: Stakes) => void;
  stack: number;
  onStack: (chips: number) => void;
}) {
  const { sb, bb } = blindsFor(stack);
  return (
    <section className="rise-in mb-3 shrink-0">
      <h2 id="playing-for" className="mb-2 text-base font-black">
        What are you playing?
      </h2>
      <div role="radiogroup" aria-labelledby="playing-for" className="grid grid-cols-2 gap-2.5">
        {CHOICES.filter((c) => choices.includes(c.id)).map((c) => {
          const on = stakes === c.id;
          const wide = c.id === "tournament" && choices.length === 3;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onStakes(c.id)}
              className={`relative flex flex-col justify-start overflow-hidden rounded-2xl border p-3.5 text-left transition-all ${wide ? "col-span-2 min-h-28" : "min-h-32"} ${
                !on
                  ? "border-white/10 bg-white/5 hover:border-white/30"
                  : c.id === "points"
                    ? "border-[#a78bfa] bg-[linear-gradient(150deg,rgba(167,139,250,0.28),rgba(167,139,250,0.05))] shadow-[0_0_22px_rgba(167,139,250,0.25)]"
                    : c.id === "tournament"
                      ? "border-[#e2b95c] bg-[linear-gradient(150deg,rgba(226,185,92,0.28),rgba(226,185,92,0.05))] shadow-[0_0_22px_rgba(226,185,92,0.25)]"
                      : "border-[#39FF14]/70 bg-[linear-gradient(150deg,rgba(57,255,20,0.18),rgba(57,255,20,0.03))] shadow-[0_0_22px_rgba(57,255,20,0.2)]"
              }`}
            >
              <span aria-hidden className={`pointer-events-none absolute -bottom-2 -right-2 w-20 max-[359px]:-bottom-3 max-[359px]:w-14 transition-opacity ${on ? "" : "opacity-50"}`}>
                {c.picture ? <Picture name={c.picture} eager /> : <Image src="/tournament/trophy.webp" alt="" width={460} height={616} sizes="80px" className="mx-auto h-24 w-auto" />}
              </span>
              <span className="relative text-lg font-black leading-tight">{c.title}</span>
              <span className={`relative mt-1 ${wide ? "max-w-56" : "max-w-36"} text-sm leading-snug text-white/80`}>{c.words}</span>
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
