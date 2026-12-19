"use client";

import { ArrowUp, Pause, Play, UserPlus } from "lucide-react";
import SoundControl from "@/components/SoundControl";

/**
 * Phones only (< md): the host's thumb bar, sticky at the bottom of the live
 * screen. The site's BottomTabBar is already hidden on this route
 * (isLiveGameRoute), so nothing stacks under it; the bar pads itself above
 * the iPhone home indicator.
 *
 * Seats/Chips/TV/Add/Rules live in the roster header's own "More" menu
 * (`MoreMenu.tsx`) on phones — this bar only needs the timer toggle, Add
 * player and Sound, so Sound gets its own button instead of sitting behind
 * a second "..." menu that would look like, and sit right next to, that one.
 */
export default function MobileActionBar({
  isRunning,
  expired,
  lowTime,
  onBreak,
  blindLevel,
  clock,
  blinds,
  onToggle,
  onAdd,
}: {
  isRunning: boolean;
  expired: boolean;
  lowTime: boolean;
  onBreak: boolean;
  blindLevel: number;
  /** mm:ss left on the level. */
  clock: string;
  /** "£0.10 / £0.20" */
  blinds: string;
  onToggle: () => void;
  onAdd: () => void;
}) {
  const toggleStyle = isRunning
    ? "bg-red-500/20 text-red-400 border-red-500/50"
    : expired
      ? "bg-cyan-400/20 text-cyan-300 border-cyan-400/50"
      : "bg-[#39FF14]/20 text-[#39FF14] border-[#39FF14]/50";
  const clockColor = expired ? "text-red-400" : lowTime ? "text-yellow-300" : "text-white";

  return (
    <div className="border-t border-white/10">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={onToggle}
          className={`shrink-0 min-h-12 min-w-[6.25rem] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 font-black text-sm uppercase tracking-widest transition-colors ${toggleStyle}`}
        >
          {isRunning ? <Pause size={16} /> : expired ? <ArrowUp size={16} /> : <Play size={16} fill="currentColor" />}
          {isRunning ? "Pause" : expired ? "Next" : "Start"}
        </button>
        <div className="flex-1 min-w-0 text-center leading-tight" aria-live="off">
          <p className={`text-xl font-black tabular-nums ${clockColor} ${expired ? "animate-pulse" : ""}`}>
            {clock}
          </p>
          <p className="text-xs font-bold uppercase tracking-widest text-white/55 truncate">
            {onBreak ? "Break" : `L${blindLevel}`} · {blinds}
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add a player"
          className="shrink-0 w-12 min-h-12 rounded-xl bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14] inline-flex items-center justify-center hover:bg-[#39FF14]/20 transition-colors"
        >
          <UserPlus size={20} />
        </button>
        <SoundControl className="shrink-0 w-12 min-h-12 rounded-xl bg-white/5 border border-white/10 inline-flex items-center justify-center hover:bg-white/10 transition-colors" />
      </div>
    </div>
  );
}
