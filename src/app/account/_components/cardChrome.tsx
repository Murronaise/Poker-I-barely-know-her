// Small shared presentational bits for the account settings cards — split
// out of page.tsx (pure relocation, no behavior change) because they're
// stateless chrome reused across the Profile/Password and Payment Handles
// cards (which still live in page.tsx) and the extracted MemberDashboard,
// SessionCard and AccountSkeleton components.

import { Lock } from "lucide-react";

// --- Shared field styles ---------------------------------------------------
export const LABEL = "block text-[11px] font-black text-white/65 uppercase mb-2 tracking-widest";
export const HINT = "text-xs text-white/65 mt-2";
export const LOCKED_INPUT =
  "w-full bg-black/50 border border-dashed border-white/15 rounded-xl pl-4 pr-24 py-3 text-white/65 cursor-not-allowed truncate";
export const CYAN_INPUT =
  "w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)] hover:border-white/20 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25 focus:shadow-[0_0_16px_rgba(34,211,238,0.18)] transition-[border-color,box-shadow]";
export const HANDLE_FIELD =
  "flex items-center gap-1 bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)] focus-within:border-[#39FF14] focus-within:ring-2 focus-within:ring-[#39FF14]/25 focus-within:shadow-[0_0_16px_rgba(57,255,20,0.18)] transition-[border-color,box-shadow]";
export const ERROR_BOX = "flex items-start gap-2 bg-red-500/10 border border-red-400/30 rounded-xl px-3.5 py-3 shadow-[0_0_14px_rgba(239,68,68,0.1)]";
export const SUCCESS_BOX = "flex items-start gap-2 bg-[#39FF14]/10 border border-[#39FF14]/30 rounded-xl px-3.5 py-3 shadow-[0_0_14px_rgba(57,255,20,0.12)]";

// --- Foil edge: the thin lit strip along a card's top (same family as the
// Polls and Games cards). Static — no animation.
const FOIL_TONES = {
  green: "via-[#39FF14]/70",
  cyan: "via-cyan-300/60",
  amber: "via-amber-300/70",
} as const;

export function FoilEdge({ tone = "green" }: { tone?: keyof typeof FOIL_TONES }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-0 inset-x-6 h-px bg-gradient-to-r from-transparent ${FOIL_TONES[tone]} to-transparent`}
    />
  );
}

export function IconTile({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden="true" className="inline-flex w-8 h-8 rounded-lg bg-gradient-to-br from-[#39FF14]/15 to-cyan-400/10 border border-[#39FF14]/25 items-center justify-center shrink-0">
      {children}
    </span>
  );
}

export function PanelHeading({
  icon,
  tone,
  children,
}: {
  icon: React.ReactNode;
  tone: "green" | "cyan";
  children: React.ReactNode;
}) {
  const tile =
    tone === "green"
      ? "bg-[#39FF14]/10 border-[#39FF14]/25"
      : "bg-cyan-400/10 border-cyan-400/25";
  return (
    <div className="flex items-center gap-2.5 mb-5">
      <span className={`inline-flex w-7 h-7 rounded-lg border items-center justify-center shrink-0 ${tile}`}>
        {icon}
      </span>
      <h3 className="text-base font-black uppercase tracking-tight">{children}</h3>
    </div>
  );
}

/** "Locked" chip inside a read-only field so it can't be mistaken for editable. */
export function LockedTag() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase text-white/60 bg-white/5 border border-white/10">
      <Lock size={9} />
      Locked
    </span>
  );
}
