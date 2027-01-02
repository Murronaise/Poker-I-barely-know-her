"use client";

// The small pieces inside the new-game page's boxes.

import type { ReactNode } from "react";

/** A choice you can tap, on or off. On has a tick, so it isn't only a colour. */
export const CHOICE = "inline-flex min-h-11 items-center justify-center rounded-[10px] px-3.5 text-[15px] font-bold transition-colors";
export const CHOICE_ON = "bg-[#0b2411] text-[#7DFF62] shadow-[inset_0_0_0_2px_#7DFF62] before:mr-1.5 before:inline-block before:h-3 before:w-1.5 before:shrink-0 before:-translate-y-0.5 before:rotate-45 before:border-b-[2.5px] before:border-r-[2.5px] before:border-current before:content-['']";
export const CHOICE_OFF = "bg-black/50 text-white/85 shadow-[inset_0_0_0_1px_#59636b] hover:shadow-[inset_0_0_0_1px_#c9c4b8]";
export const choice = (on: boolean) => `${CHOICE} ${on ? CHOICE_ON : CHOICE_OFF}`;

export const LABEL = "mb-1.5 block text-[15px] font-semibold text-[#C9C4B8]";
export const FIELD =
  "min-h-12 w-full min-w-0 rounded-[10px] border border-[#59636B] bg-black/50 px-3.5 text-[17px] font-bold tabular-nums text-white outline-none focus:border-[#7DFF62]";
export const HINT = "mt-3 text-[15px] leading-snug text-[#C9C4B8]";

export function Switch({ title, words, on, onChange }: { title: string; words: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-16 w-full items-center justify-between gap-4 border-b border-white/[0.08] py-3 text-left">
      <span>
        <b className="block text-[17px] leading-tight">{title}</b>
        <span className="mt-1 block text-[15px] leading-snug text-[#C9C4B8]">{words}</span>
      </span>
      <span aria-hidden className={`relative h-8 w-14 shrink-0 rounded-full border-2 transition-colors ${on ? "border-[#7DFF62] bg-[#0b2411]" : "border-[#59636B] bg-black/50"}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full transition-all ${on ? "left-[1.6rem] bg-[#7DFF62]" : "left-0.5 bg-[#C9C4B8]"}`} />
      </span>
    </button>
  );
}

export function Choices<T extends number>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, ReactNode])[]; onPick: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2">
      {options.map(([v, words]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onPick(v)} className={`${choice(value === v)} px-1!`}>
          {words}
        </button>
      ))}
    </div>
  );
}
