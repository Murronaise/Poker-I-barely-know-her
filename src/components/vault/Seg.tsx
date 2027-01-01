"use client";

/** A few choices side by side, one of them lit. The lit one has a ring round it, so it isn't only a colour. */
export default function Seg<T extends string>({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  /** What the choice is about, for a screen reader. */
  label: string;
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`flex overflow-x-auto rounded-[14px] [scrollbar-width:none] bg-black/40 p-[3px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)] ${className}`}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={o.key === value}
          onClick={() => onChange(o.key)}
          className={`min-h-11 shrink-0 grow whitespace-nowrap rounded-[11px] px-1.5 text-[14.5px] font-bold transition-colors ${
            o.key === value ? "bg-[#15300F] text-[#7DFF62] shadow-[inset_0_0_0_1.5px_#7DFF62]" : "text-[#C9C4B8] hover:text-white"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
