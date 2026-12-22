"use client";

// Phone-only overflow menu for the roster header bar (E9). Tablet/desktop
// already show Seats / Chips / TV / Add as always-visible inline buttons
// (`hidden md:inline-flex` at the call site); below `md` those buttons are
// hidden entirely, so this menu is where they — plus "Next Level" — live on
// a phone instead of nowhere. A simple anchored dropdown, not a full sheet:
// the mockup (E9) shows a short vertical list, not a bottom sheet.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Armchair, ArrowUp, BookOpen, Coins, Crown, MonitorPlay, MoreHorizontal, Spade, UserPlus } from "lucide-react";

export default function MoreMenu({
  expired,
  onNextLevel,
  onSeats,
  onChips,
  onAddPlayer,
  onTv,
  onHandHelper,
  onWhoWins,
}: {
  /** Next Level only makes sense once the current level has run out. */
  expired: boolean;
  onNextLevel: () => void;
  onSeats: () => void;
  onChips: () => void;
  onAddPlayer: () => void;
  onTv: () => void;
  onHandHelper: () => void;
  onWhoWins: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Close the menu before running the action so a slow handler (e.g. a
  // dialog opening) never leaves a stale open menu behind it.
  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  // Look: a small corner of the table — the same dark padded rail around a
  // felt face as the timer card and roster, with each tool's icon sat in a
  // sunk chip-tray well.
  const item =
    "w-full text-left px-2 py-2 rounded-xl text-xs font-bold uppercase tracking-widest text-white/80 hover:bg-[#39FF14]/[0.06] hover:text-white active:bg-[#39FF14]/10 flex items-center gap-2.5 transition-colors";
  const wellBase =
    "inline-flex items-center justify-center w-7 h-7 shrink-0 rounded-full border shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)]";
  const well = `${wellBase} border-white/[0.08] bg-black/50`;

  return (
    <div ref={rootRef} className="relative md:hidden">
      <button
        type="button"
        onClick={(e) => {
          // Nested inside the roster header's own click area — stop it from
          // bubbling the way other nested-clickable cases in this file do.
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label="More table tools"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`w-8 h-8 rounded-lg border flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_2px_0_rgba(0,0,0,0.45)] active:translate-y-px transition-colors ${
          open
            ? "bg-white/10 border-white/25 text-white"
            : "bg-black/40 hover:bg-white/10 border-white/10 hover:border-white/25 text-white/70 hover:text-white"
        }`}
      >
        <MoreHorizontal size={15} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label="Table tools"
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.15 }}
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full mt-2 z-50 w-56 origin-top-right isolate rounded-[1.25rem] border-[4px] border-[#14100c] bg-[#0a0d0b] bg-[radial-gradient(ellipse_at_50%_0%,rgba(22,101,52,0.38),rgba(8,30,17,0.5)_55%,rgba(0,0,0,0.7))] p-1.5 flex flex-col gap-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(255,255,255,0.06),0_18px_50px_rgba(0,0,0,0.65)]"
          >
            {/* Stitched seam just inside the rail */}
            <div
              aria-hidden
              className="absolute inset-1 rounded-[0.9rem] border border-dashed border-white/[0.07] pointer-events-none -z-10"
            />
            {expired && (
              <button type="button" role="menuitem" onClick={pick(onNextLevel)} className={item}>
                <span className={`${wellBase} border-cyan-400/40 bg-cyan-400/10`}>
                  <ArrowUp size={14} className="text-cyan-300" />
                </span>
                <span className="text-cyan-300">Next level</span>
              </button>
            )}
            <button type="button" role="menuitem" onClick={pick(onSeats)} className={item}>
              <span className={well}><Armchair size={14} className="text-white/60" /></span> Draw seats
            </button>
            <button type="button" role="menuitem" onClick={pick(onChips)} className={item}>
              <span className={well}><Coins size={14} className="text-white/60" /></span> Count chips
            </button>
            <button type="button" role="menuitem" onClick={pick(onHandHelper)} className={item}>
              <span className={well}><Spade size={14} className="text-[#39FF14]" /></span> Hand helper
            </button>
            <button type="button" role="menuitem" onClick={pick(onWhoWins)} className={item}>
              <span className={well}><Crown size={14} className="text-amber-300" /></span> Who wins?
            </button>
            <button type="button" role="menuitem" onClick={pick(onAddPlayer)} className={item}>
              <span className={well}><UserPlus size={14} className="text-[#39FF14]" /></span> Add player
            </button>
            <button type="button" role="menuitem" onClick={pick(onTv)} className={item}>
              <span className={well}><MonitorPlay size={14} className="text-white/60" /></span> Cast to TV
            </button>
            <div aria-hidden className="mx-2 my-0.5 border-t border-dashed border-white/10" />
            <Link
              href="/how-it-works#omaha-rules"
              role="menuitem"
              onClick={() => setOpen(false)}
              className={item}
            >
              <span className={well}><BookOpen size={14} className="text-white/60" /></span> Rules
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
