"use client";

import { symbolHere } from "@/lib/groups/settings";
import { ChevronLeft, ChevronRight } from "@/components/icons";

// Drag-to-pick money amount in fixed £ steps (default £5), with an arrow
// button on each side to nudge it down or up by one step. Sits under a typed
// £ input so thumbs can pick a round number quickly on a phone; the input
// stays for odd amounts.

type Props = {
  value: number;
  onChange: (value: number) => void;
  max?: number;
  step?: number;
  /** Accessible name, e.g. "Buy-in amount". */
  label: string;
  id?: string;
};

const ARROW_CLASS =
  "shrink-0 inline-flex items-center justify-center w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-black/30 border border-white/10 text-white/70 hover:border-[#7DFF62]/50 hover:text-[#7DFF62] hover:bg-[#7DFF62]/10 active:scale-95 transition-all disabled:opacity-30 disabled:pointer-events-none";

export default function MoneySlider({ value, onChange, max = 200, step = 5, label, id }: Props) {
  const safe = Number.isFinite(value) ? Math.min(Math.max(value, 0), max) : 0;
  const pct = (safe / max) * 100;
  // Snap to the step grid first, so £22 goes down to £20 and up to £25.
  const down = () => onChange(Math.max(0, Math.ceil(safe / step) * step - step));
  const up = () => onChange(Math.min(max, Math.floor(safe / step) * step + step));
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={down}
          disabled={safe <= 0}
          aria-label={`${label}: down ${symbolHere()}${step}`}
          className={ARROW_CLASS}
        >
          <ChevronLeft size={18} />
        </button>
        <input
          id={id}
          type="range"
          min={0}
          max={max}
          step={step}
          value={safe}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
          aria-valuetext={`${symbolHere()}${safe}`}
          className="flex-1 min-w-0 h-2 rounded-full appearance-none cursor-pointer accent-[#7DFF62] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7DFF62]/60"
          style={{
            background: `linear-gradient(to right, #7DFF62 0%, #E8C98F ${pct}%, rgba(255,255,255,0.1) ${pct}%, rgba(255,255,255,0.1) 100%)`,
          }}
        />
        <button
          type="button"
          onClick={up}
          disabled={safe >= max}
          aria-label={`${label}: up ${symbolHere()}${step}`}
          className={ARROW_CLASS}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="mt-1 flex justify-between text-xs font-bold text-white/60 tabular-nums px-[3.25rem] sm:px-11">
        <span>{symbolHere()}0</span>
        <span>{symbolHere()}{max / 2}</span>
        <span>{symbolHere()}{max}</span>
      </div>
    </div>
  );
}
