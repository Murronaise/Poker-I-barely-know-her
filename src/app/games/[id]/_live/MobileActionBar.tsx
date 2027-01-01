"use client";

import { ArrowUp, Pause, Play, UserPlus } from "@/components/icons";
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
 *
 * Look: part of the table's front rail (the sticky footer it sits in). The
 * clock reads out of a sunk well like the In/Out chip trays above it, and
 * the buttons are tactile — a hard bottom shadow they press down into.
 */

/** Tactile button base: inner top highlight + a hard bottom edge it presses into. */
const TACTILE =
  "shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_3px_0_rgba(0,0,0,0.55)] active:translate-y-px active:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_2px_0_rgba(0,0,0,0.55)]";

export default function MobileActionBar({
  gameId,
  isRunning,
  expired,
  lowTime,
  onBreak,
  blindLevel,
  clock,
  blinds,
  onToggle,
  onClock,
  onAdd,
}: {
  gameId: string;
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
  /** Tapping the clock: the big one, with the blinds and reset. */
  onClock: () => void;
  onAdd: () => void;
}) {
  const toggleStyle = isRunning
    ? "bg-[linear-gradient(180deg,rgba(255,111,97,0.24),rgba(255,111,97,0.1))] text-red-400 border-red-500/50"
    : expired
      ? "bg-[linear-gradient(180deg,rgba(232,201,143,0.24),rgba(232,201,143,0.1))] text-cyan-300 border-cyan-400/50"
      : "bg-[linear-gradient(180deg,rgba(57,255,20,0.22),rgba(57,255,20,0.08))] text-[#7DFF62] border-[#7DFF62]/50";
  const clockColor = expired
    ? "text-red-400"
    : lowTime
      ? "text-yellow-300"
      : "text-white";
  const wellEdge = expired
    ? "border-red-500/30"
    : lowTime
      ? "border-yellow-400/25"
      : "border-white/[0.07]";

  return (
    <div className="border-t border-dashed border-white/[0.08]">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={onToggle}
          className={`shrink-0 min-h-12 min-w-[6.25rem] px-3 max-[359px]:min-w-0 max-[359px]:px-2 max-[359px]:tracking-normal rounded-xl border inline-flex items-center justify-center gap-1.5 font-black text-sm transition-[background-color,transform,box-shadow] ${TACTILE} ${toggleStyle}`}
        >
          {isRunning ? <Pause size={16} /> : expired ? <ArrowUp size={16} /> : <Play size={16} fill="currentColor" />}
          {isRunning ? "Pause" : expired ? "Next" : "Start"}
        </button>
        <button
          type="button"
          onClick={onClock}
          aria-label={`${clock} left, ${onBreak ? "on a break" : `level ${blindLevel}, ${blinds}`}. Open the clock and blinds`}
          className={`flex-1 min-w-0 min-h-12 text-center leading-tight rounded-xl border bg-black/45 px-1.5 py-1 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] active:bg-black/70 transition-colors ${wellEdge}`}
        >
          <span className={`block text-xl font-black tabular-nums ${clockColor} ${expired ? "animate-pulse" : ""}`}>
            {clock}
          </span>
          {/* The blinds matter most, so the level goes first when it's tight. */}
          <span className="block text-xs font-bold whitespace-nowrap">
            {onBreak ? (
              <span className="text-amber-300/80">Break</span>
            ) : (
              <>
                <span className="max-[389px]:hidden text-white/65">L{blindLevel} · </span>
                <span className="text-cyan-300/80">{blinds}</span>
              </>
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add a player"
          className={`shrink-0 w-12 min-h-12 rounded-xl bg-[linear-gradient(180deg,rgba(57,255,20,0.16),rgba(57,255,20,0.05))] border border-[#7DFF62]/35 text-[#7DFF62] inline-flex items-center justify-center hover:border-[#7DFF62]/60 transition-[border-color,transform,box-shadow] ${TACTILE}`}
        >
          <UserPlus size={20} />
        </button>
        <SoundControl
          alertsFor={gameId}
          className={`shrink-0 w-12 min-h-12 rounded-xl bg-black/40 border border-white/10 inline-flex items-center justify-center hover:bg-white/10 hover:border-white/25 transition-[background-color,border-color,transform,box-shadow] ${TACTILE}`}
        />
      </div>
    </div>
  );
}
