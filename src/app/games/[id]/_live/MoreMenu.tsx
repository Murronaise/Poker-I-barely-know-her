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
import { Armchair, ArrowUp, BookOpen, Coins, MonitorPlay, MoreHorizontal, Spade, UserPlus } from "lucide-react";

export default function MoreMenu({
  expired,
  onNextLevel,
  onSeats,
  onChips,
  onAddPlayer,
  onTv,
  onHandHelper,
}: {
  /** Next Level only makes sense once the current level has run out. */
  expired: boolean;
  onNextLevel: () => void;
  onSeats: () => void;
  onChips: () => void;
  onAddPlayer: () => void;
  onTv: () => void;
  onHandHelper: () => void;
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

  const item =
    "w-full text-left px-3 py-2.5 rounded-lg text-xs font-bold text-white/80 hover:bg-white/5 active:bg-white/10 flex items-center gap-2 transition-colors";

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
        className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-white/60 transition-colors"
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
            className="absolute right-0 top-full mt-2 z-50 w-48 rounded-2xl border border-white/10 bg-[#0E1117] p-2 flex flex-col gap-1 shadow-[0_10px_40px_rgba(0,0,0,0.5)]"
          >
            {expired && (
              <button type="button" role="menuitem" onClick={pick(onNextLevel)} className={item}>
                <ArrowUp size={14} className="text-cyan-300" /> Next level
              </button>
            )}
            <button type="button" role="menuitem" onClick={pick(onSeats)} className={item}>
              <Armchair size={14} className="text-white/60" /> Draw seats
            </button>
            <button type="button" role="menuitem" onClick={pick(onChips)} className={item}>
              <Coins size={14} className="text-white/60" /> Count chips
            </button>
            <button type="button" role="menuitem" onClick={pick(onHandHelper)} className={item}>
              <Spade size={14} className="text-[#39FF14]" /> Hand helper
            </button>
            <button type="button" role="menuitem" onClick={pick(onAddPlayer)} className={item}>
              <UserPlus size={14} className="text-[#39FF14]" /> Add player
            </button>
            <button type="button" role="menuitem" onClick={pick(onTv)} className={item}>
              <MonitorPlay size={14} className="text-white/60" /> Cast to TV
            </button>
            <Link
              href="/how-it-works#omaha-rules"
              role="menuitem"
              onClick={() => setOpen(false)}
              className={item}
            >
              <BookOpen size={14} className="text-white/60" /> Rules
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
