"use client";

import { Minus, Plus } from "@/components/icons";
import type { ChipDenom } from "@/lib/chip-count";
import { formatMoneyPence } from "@/lib/money";
import { playSound } from "@/lib/sound-pack";

/** denom id -> how many. A colour that's been left alone isn't in it. */
type Counts = Record<string, number>;

export function ChipSwatch({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-block rounded-full shrink-0 border-2 border-dashed border-white/60 shadow-[0_0_0_2px_rgba(0,0,0,0.5)]"
      style={{ width: size, height: size, backgroundColor: color }}
    />
  );
}

const STEP =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center bg-white/[0.07] text-white/75 transition-colors hover:bg-white/15 hover:text-white active:bg-[#7DFF62]/20 disabled:text-white/25 disabled:hover:bg-white/[0.07]";

/** How many of each chip: tap up and down, or type it. Used wherever chips get counted. */
export default function ChipRows({
  set,
  counts,
  onChange,
  label,
}: {
  set: ChipDenom[];
  counts: Counts;
  onChange: (next: Counts) => void;
  /** Whose chips, for a screen reader. */
  label: string;
}) {
  const put = (id: string, n: number | undefined) => {
    const next = { ...counts };
    if (n === undefined) delete next[id];
    else next[id] = n;
    onChange(next);
  };
  return (
    <ul
      aria-label={label}
      className="flex flex-col divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#070909]/60 pl-3 pr-2 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)]"
    >
      {set.map((d) => {
        const n = counts[d.id];
        return (
          <li key={d.id} className="flex items-center gap-2.5 py-1.5">
            <ChipSwatch color={d.color} size={30} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[15px] font-bold">{d.label}</span>
              <span className={`block truncate text-[13px] tabular-nums ${n ? "font-bold text-[#7DFF62]" : "text-white/65"}`}>
                {n ? formatMoneyPence(n * d.pence) : `${formatMoneyPence(d.pence)} each`}
              </span>
            </span>
            <span className="flex shrink-0 items-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
              <button
                type="button"
                disabled={!n}
                onClick={() => {
                  playSound("count", { gain: 0.7 });
                  put(d.id, n && n > 1 ? n - 1 : undefined);
                }}
                aria-label={`One fewer ${d.label}`}
                className={STEP}
              >
                <Minus size={16} aria-hidden="true" />
              </button>
              <input
                aria-label={`${d.label} chips`}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                value={n === undefined ? "" : String(n)}
                placeholder="0"
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "");
                  put(d.id, digits === "" ? undefined : Math.min(99_999, parseInt(digits, 10)));
                }}
                onFocus={(e) => e.target.select()}
                className="h-11 w-12 bg-transparent text-center text-xl font-black tabular-nums placeholder:text-white/30 focus:bg-black/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  playSound("count");
                  put(d.id, Math.min(99_999, (n ?? 0) + 1));
                }}
                aria-label={`One more ${d.label}`}
                className={STEP}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
