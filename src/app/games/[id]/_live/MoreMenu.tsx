"use client";

// Phone-only overflow menu for the roster header bar (E9). Tablet/desktop
// already show Seats / Chips / TV / Add as always-visible inline buttons
// (`hidden md:inline-flex` at the call site); below `md` those buttons are
// hidden entirely, so this menu is where they — plus "Next Level" — live on
// a phone instead of nowhere. A simple anchored dropdown, not a full sheet:
// the mockup (E9) shows a short vertical list, not a bottom sheet. It hangs off
// <body>: inside the table, whose corners are clipped, a short table cut it off.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Armchair, ArrowUp, BookOpen, Coins, Crown, HandCoins, Layers, MonitorPlay, MoreHorizontal, Palette, Spade, Undo2, UserPlus } from "lucide-react";

export default function MoreMenu({
  expired,
  onNextLevel,
  onSeats,
  onChips,
  onAddPlayer,
  onFix,
  onTv,
  onLook,
  onHandHelper,
  onWhoWins,
  onSidePots,
  onHandOut,
}: {
  /** Next Level only makes sense once the current level has run out. */
  expired: boolean;
  onNextLevel: () => void;
  onSeats: () => void;
  onChips: () => void;
  onAddPlayer: () => void;
  /** The log, where anything recorded tonight can be changed or removed. */
  onFix: () => void;
  onTv: () => void;
  onLook: () => void;
  onHandHelper: () => void;
  onWhoWins: () => void;
  onSidePots: () => void;
  onHandOut: () => void;
}) {
  // Where the menu goes on the page, just under the button; null = shut.
  const [at, setAt] = useState<{ top: number; right: number; maxHeight: number } | null>(null);
  const open = at !== null;
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const button = rootRef.current?.querySelector("button");
    // It isn't next to the button in the page, so take a keyboard there.
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    const onDocDown = (e: MouseEvent) => {
      const inside = [rootRef, menuRef].some((r) => r.current?.contains(e.target as Node));
      if (!inside) setAt(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAt(null);
    };
    document.addEventListener("mousedown", onDocDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      window.removeEventListener("keydown", onKey);
      // Keep a keyboard's place: what opens next hands it back to this button.
      if (document.activeElement?.closest('[role="menu"]')) button?.focus({ preventScroll: true });
    };
  }, [open]);

  // Close the menu before running the action so a slow handler (e.g. a
  // dialog opening) never leaves a stale open menu behind it.
  const pick = (fn: () => void) => () => {
    setAt(null);
    fn();
  };

  const toggle = (button: HTMLElement) => {
    if (open) return setAt(null);
    const r = button.getBoundingClientRect();
    const top = r.bottom + 8;
    setAt({
      top: top + window.scrollY,
      right: document.documentElement.clientWidth - r.right,
      // On a very short phone it scrolls instead of running off the bottom.
      maxHeight: Math.max(240, window.innerHeight - top - 8),
    });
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
          toggle(e.currentTarget);
        }}
        aria-label="More table tools"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`relative before:absolute before:-inset-2 w-8 h-8 rounded-lg border flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_2px_0_rgba(0,0,0,0.45)] active:translate-y-px transition-colors ${
          open
            ? "bg-white/10 border-white/25 text-white"
            : "bg-black/40 hover:bg-white/10 border-white/10 hover:border-white/25 text-white/70 hover:text-white"
        }`}
      >
        <MoreHorizontal size={15} />
      </button>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {at && (
            <motion.div
              ref={menuRef}
              role="menu"
              aria-label="Table tools"
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -4 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                const items = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")];
                items.at((items.indexOf(document.activeElement as HTMLElement) + step) % items.length)?.focus();
              }}
              style={at}
              className="absolute z-[55] w-56 overflow-y-auto overscroll-contain origin-top-right md:hidden isolate rounded-[1.25rem] border-[4px] table-rail table-cloth [--dim:0.62] p-1.5 flex flex-col gap-0.5"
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
              <button type="button" role="menuitem" onClick={pick(onHandOut)} className={item}>
                <span className={well}><HandCoins size={14} className="text-white/60" /></span> Chips to hand out
              </button>
              <button type="button" role="menuitem" onClick={pick(onHandHelper)} className={item}>
                <span className={well}><Spade size={14} className="text-[#39FF14]" /></span> Hand helper
              </button>
              <button type="button" role="menuitem" onClick={pick(onWhoWins)} className={item}>
                <span className={well}><Crown size={14} className="text-amber-300" /></span> Who wins?
              </button>
              <button type="button" role="menuitem" onClick={pick(onSidePots)} className={item}>
                <span className={well}><Layers size={14} className="text-amber-300" /></span> Side pots
              </button>
              <button type="button" role="menuitem" onClick={pick(onAddPlayer)} className={item}>
                <span className={well}><UserPlus size={14} className="text-[#39FF14]" /></span> Add player
              </button>
              <button type="button" role="menuitem" onClick={pick(onFix)} className={item}>
                <span className={well}><Undo2 size={14} className="text-yellow-400" /></span> Fix a mistake
              </button>
              <button type="button" role="menuitem" onClick={pick(onTv)} className={item}>
                <span className={well}><MonitorPlay size={14} className="text-white/60" /></span> Show on TV
              </button>
              <button type="button" role="menuitem" onClick={pick(onLook)} className={item}>
                <span className={well}><Palette size={14} className="text-cyan-300" /></span> Table look
              </button>
              <div aria-hidden className="mx-2 my-0.5 border-t border-dashed border-white/10" />
              <Link
                href="/how-it-works#omaha-rules"
                role="menuitem"
                onClick={() => setAt(null)}
                className={item}
              >
                <span className={well}><BookOpen size={14} className="text-white/60" /></span> Rules
              </Link>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
