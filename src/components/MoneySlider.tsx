"use client";

// Drag-to-pick money amount in fixed £ steps (default £5). Sits under a
// typed £ input so thumbs can pick a round number quickly on a phone; the
// input stays for odd amounts.

type Props = {
  value: number;
  onChange: (value: number) => void;
  max?: number;
  step?: number;
  /** Accessible name, e.g. "Buy-in amount". */
  label: string;
  id?: string;
};

export default function MoneySlider({ value, onChange, max = 200, step = 5, label, id }: Props) {
  const safe = Number.isFinite(value) ? Math.min(Math.max(value, 0), max) : 0;
  const pct = (safe / max) * 100;
  return (
    <div className="mt-3">
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        step={step}
        value={safe}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        aria-valuetext={`£${safe}`}
        className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#39FF14] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
        style={{
          background: `linear-gradient(to right, #39FF14 0%, #22d3ee ${pct}%, rgba(255,255,255,0.1) ${pct}%, rgba(255,255,255,0.1) 100%)`,
        }}
      />
      <div className="mt-1 flex justify-between text-[10px] font-bold tracking-widest uppercase text-white/30 tabular-nums">
        <span>£0</span>
        <span>£{max / 2}</span>
        <span>£{max}</span>
      </div>
    </div>
  );
}
