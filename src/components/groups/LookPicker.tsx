"use client";

import { Check } from "@/components/icons";
import { COLOURS, EMBLEMS, type Colour, type Emblem } from "@/lib/groups/look";
import { EmblemPicture, inColour } from "./GroupCard";
import styles from "./groups.module.css";

export function ColourPicker({ picked, pick, labelledBy }: { picked: Colour; pick: (c: Colour) => void; labelledBy: string }) {
  return (
    <div role="group" aria-labelledby={labelledBy} className="mt-3 flex flex-wrap gap-3">
      {(Object.keys(COLOURS) as Colour[]).map((c) => (
        <button
          key={c} type="button" aria-label={COLOURS[c].name} aria-pressed={c === picked} onClick={() => pick(c)} style={inColour(c)}
          className={`${styles.swatch} grid size-[46px] place-items-center rounded-full border-2 text-white transition-shadow ${c === picked ? "border-white shadow-[0_0_0_3px_#070909,0_0_0_5px_#7DFF62]" : "border-white/20 hover:border-white/50"}`}
        >
          {c === picked && <Check size={20} strokeWidth={3} aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

export function EmblemPicker({ picked, pick, labelledBy }: { picked: Emblem; pick: (e: Emblem) => void; labelledBy: string }) {
  return (
    <div role="group" aria-labelledby={labelledBy} className="mt-2.5 grid grid-cols-6 gap-[7px]">
      {(Object.keys(EMBLEMS) as Emblem[]).map((e) => (
        <button
          key={e} type="button" aria-label={EMBLEMS[e]} aria-pressed={e === picked} onClick={() => pick(e)}
          className={`grid h-[50px] place-items-center rounded-[14px] transition-shadow ${e === picked ? "bg-[#0b2411] shadow-[inset_0_0_0_2px_#7DFF62]" : "bg-black/50 shadow-[inset_0_0_0_1px_#59636B] hover:shadow-[inset_0_0_0_1px_#C9C4B8]"}`}
        >
          <EmblemPicture emblem={e} size={34} />
        </button>
      ))}
    </div>
  );
}
