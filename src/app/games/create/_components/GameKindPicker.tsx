"use client";

// Cash game or tournament: the first choice on the new-game page.

import Image from "next/image";
import { Check } from "lucide-react";

export type GameKind = "cash" | "tournament";

const KINDS = [
  { id: "cash", title: "Cash game", words: "Buy in, rebuy, and cash out whenever you like.", src: "/pictures/heap.webp", w: 420, h: 288 },
  { id: "tournament", title: "Tournament", words: "Pay to enter. Last one with chips wins.", src: "/tournament/trophy.webp", w: 460, h: 616 },
] as const;

export default function GameKindPicker({ kind, onKind }: { kind: GameKind; onKind: (k: GameKind) => void }) {
  return (
    <div role="radiogroup" aria-label="What are you playing?" className="rise-in mb-3 grid shrink-0 grid-cols-2 gap-3">
      {KINDS.map((k) => {
        const on = kind === k.id;
        const gold = k.id === "tournament";
        return (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onKind(k.id)}
            className={`relative flex min-h-[11.5rem] flex-col overflow-hidden rounded-2xl border p-3.5 text-left transition-all md:min-h-[9.5rem] md:p-5 ${
              on
                ? gold
                  ? "border-[#e2b95c] bg-[radial-gradient(80%_90%_at_80%_85%,rgba(226,185,92,0.28),transparent)] shadow-[0_0_22px_rgba(226,185,92,0.25)]"
                  : "border-[#39FF14]/70 bg-[radial-gradient(80%_90%_at_80%_85%,rgba(57,255,20,0.16),transparent)] shadow-[0_0_20px_rgba(57,255,20,0.2)]"
                : "border-white/10 bg-white/5 hover:border-white/30"
            }`}
          >
            <Image
              src={k.src}
              alt=""
              width={k.w}
              height={k.h}
              sizes="180px"
              className={`pointer-events-none absolute bottom-1 right-1 h-[5.9rem] w-auto object-contain transition-opacity md:h-[8.4rem] ${on ? "" : "opacity-60"}`}
            />
            <span className="relative text-lg font-black leading-tight md:text-2xl">{k.title}</span>
            <span className="relative mt-1 text-sm leading-snug text-white/75 md:max-w-[13rem]">{k.words}</span>
            {on && (
              <span
                className={`absolute bottom-3 left-3.5 flex h-6 w-6 items-center justify-center rounded-full text-black md:bottom-4 md:left-5 ${gold ? "bg-[#f0cd7a]" : "bg-[#39FF14]"}`}
              >
                <Check size={15} strokeWidth={3.5} aria-hidden />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
