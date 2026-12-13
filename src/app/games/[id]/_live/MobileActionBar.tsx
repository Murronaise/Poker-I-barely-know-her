"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Armchair, ArrowUp, Coins, MonitorPlay, MoreHorizontal, Pause, Play, UserPlus, X } from "lucide-react";
import SoundControl from "@/components/SoundControl";

/**
 * Phones only (< md): the host's thumb bar, sticky at the bottom of the live
 * screen. The site's BottomTabBar is already hidden on this route
 * (isLiveGameRoute), so nothing stacks under it; the bar pads itself above
 * the iPhone home indicator.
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
  onSeats,
  onChips,
  onTv,
  bare = false,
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
  onSeats: () => void;
  onChips: () => void;
  onTv: () => void;
  /**
   * E9: render just the row (a top divider, no sticky positioning, no edge
   * margins) so a caller can stack it inside its own sticky bottom bar
   * alongside other rows, instead of this component owning the page's one
   * sticky footer. Default behaviour (own sticky wrapper) is unchanged.
   */
  bare?: boolean;
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  const pick = (fn: () => void) => () => {
    setMoreOpen(false);
    fn();
  };

  const toggleStyle = isRunning
    ? "bg-red-500/20 text-red-400 border-red-500/50"
    : expired
      ? "bg-cyan-400/20 text-cyan-300 border-cyan-400/50"
      : "bg-[#39FF14]/20 text-[#39FF14] border-[#39FF14]/50";
  const clockColor = expired ? "text-red-400" : lowTime ? "text-yellow-300" : "text-white";
  const tile =
    "w-full min-h-14 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 active:bg-white/10 flex items-center justify-center transition-colors";

  const wrapperClass = bare
    ? "border-t border-white/10"
    : "md:hidden sticky bottom-0 z-40 -mx-3 -mb-3 mt-1 border-t border-white/10 bg-[#0E1117]/90 backdrop-blur-xl shadow-[0_-12px_40px_rgba(0,0,0,0.55)] pb-[env(safe-area-inset-bottom)]";

  return (
    <>
      <div className={wrapperClass}>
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
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/45 truncate">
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
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            // E9: Seats/Chips/TV moved into the roster header's own "More"
            // menu (which also has Next Level and Add Player), so this
            // sheet only needs to offer Sound once this bar is `bare`.
            aria-label={bare ? "Sound settings" : "More: seats, chips, TV, sound"}
            aria-haspopup="dialog"
            className="shrink-0 w-12 min-h-12 rounded-xl bg-white/5 border border-white/10 text-white/80 inline-flex items-center justify-center hover:bg-white/10 transition-colors"
          >
            <MoreHorizontal size={20} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {moreOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="More table tools"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="md:hidden fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm flex items-end"
            onClick={() => setMoreOpen(false)}
          >
            <motion.div
              initial={{ y: 60 }}
              animate={{ y: 0 }}
              exit={{ y: 60 }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-[#0E1117] border-t border-white/10 rounded-t-3xl px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-10px_50px_rgba(0,0,0,0.6)]"
            >
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-black tracking-widest uppercase text-white/50">
                  {bare ? "Sound" : "Table tools"}
                </p>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close"
                  className="w-11 h-11 -mr-2 inline-flex items-center justify-center rounded-md text-white/50 hover:text-white hover:bg-white/5"
                >
                  <X size={20} />
                </button>
              </div>
              <div className={`grid gap-2 ${bare ? "grid-cols-1 max-w-[7rem]" : "grid-cols-4"}`}>
                {/* E9: Seats/Chips/TV live in the roster header's own "More"
                    menu now — only show them here in the non-`bare`
                    (pre-E9) rendering, so `bare` keeps just Sound. */}
                {!bare && (
                  <>
                    <div className="flex flex-col items-stretch gap-1.5 text-center">
                      <button type="button" onClick={pick(onSeats)} aria-label="Seats" className={tile}>
                        <Armchair size={20} className="text-white/80" />
                      </button>
                      <span className="text-[10px] font-bold tracking-widest uppercase text-white/50">Seats</span>
                    </div>
                    <div className="flex flex-col items-stretch gap-1.5 text-center">
                      <button type="button" onClick={pick(onChips)} aria-label="Chips" className={tile}>
                        <Coins size={20} className="text-white/80" />
                      </button>
                      <span className="text-[10px] font-bold tracking-widest uppercase text-white/50">Chips</span>
                    </div>
                    <div className="flex flex-col items-stretch gap-1.5 text-center">
                      <button type="button" onClick={pick(onTv)} aria-label="TV" className={tile}>
                        <MonitorPlay size={20} className="text-white/80" />
                      </button>
                      <span className="text-[10px] font-bold tracking-widest uppercase text-white/50">TV</span>
                    </div>
                  </>
                )}
                <div className="flex flex-col items-stretch gap-1.5 text-center">
                  <SoundControl className={tile} align="right" side="top" />
                  <span className="text-[10px] font-bold tracking-widest uppercase text-white/50">Sound</span>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
