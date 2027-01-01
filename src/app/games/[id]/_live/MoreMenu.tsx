"use client";

// Everything the table can do, in groups, behind the "..." in its header. On a
// phone it's the only way to most of them; a wider screen has buttons for the
// busiest ones too. It hangs off <body>: inside the table, whose corners are
// clipped, a short table cut it off.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "@/lib/groups/nav";
import { AnimatePresence, motion } from "framer-motion";
import {
  Armchair, ArrowUp, Bomb, BookOpen, Coins, Crown, HandCoins, Layers, MonitorPlay, MoreHorizontal, Palette, Pizza, QrCode, Spade, Timer, Undo2, UserPlus,
  type LucideIcon,
} from "@/components/icons";

export type TableTool =
  | "helper" | "who-wins" | "side-pots" | "shot-clock" | "bomb-pots"
  | "chips" | "hand-out"
  | "add" | "seats" | "scan" | "food" | "tv" | "look"
  | "fix" | "pretend-rebuy";

type Item = { tool: TableTool; label: string; icon: LucideIcon; tone: string };
const GREY = "text-white/65", GREEN = "text-[#7DFF62]", GOLD = "text-amber-300", CYAN = "text-cyan-300", ORANGE = "text-orange-300";

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "This hand",
    items: [
      { tool: "helper", label: "Hand helper", icon: Spade, tone: GREEN },
      { tool: "who-wins", label: "Who wins?", icon: Crown, tone: GOLD },
      { tool: "side-pots", label: "Side pots", icon: Layers, tone: GOLD },
      { tool: "shot-clock", label: "Shot clock", icon: Timer, tone: CYAN },
    ],
  },
  {
    title: "Chips",
    items: [
      { tool: "chips", label: "Count chips", icon: Coins, tone: GREY },
      { tool: "hand-out", label: "Hand out chips", icon: HandCoins, tone: GREY },
    ],
  },
  {
    title: "The table",
    items: [
      { tool: "add", label: "Add player", icon: UserPlus, tone: GREEN },
      { tool: "seats", label: "Draw seats", icon: Armchair, tone: GREY },
      { tool: "bomb-pots", label: "Bomb pots", icon: Bomb, tone: ORANGE },
      { tool: "food", label: "Split the food", icon: Pizza, tone: ORANGE },
      { tool: "scan", label: "Code to scan", icon: QrCode, tone: CYAN },
      { tool: "tv", label: "Show on TV", icon: MonitorPlay, tone: GREY },
      { tool: "look", label: "Table look", icon: Palette, tone: CYAN },
      { tool: "fix", label: "Fix a mistake", icon: Undo2, tone: "text-yellow-400" },
    ],
  },
];

export default function MoreMenu({
  expired,
  isTest,
  onNextLevel,
  onPick,
}: {
  /** Next Level only makes sense once the current level has run out. */
  expired: boolean;
  /** A test game has nobody else in it, so the host can pretend somebody asked for chips. */
  isTest: boolean;
  onNextLevel: () => void;
  onPick: (tool: TableTool) => void;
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
    "min-w-0 text-left px-1.5 min-h-11 rounded-xl text-[13px] font-bold leading-tight text-white/85 hover:bg-[#7DFF62]/[0.06] hover:text-white active:bg-[#7DFF62]/10 flex items-center gap-2 transition-colors";
  const wellBase =
    "inline-flex items-center justify-center w-7 h-7 shrink-0 rounded-full border shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)]";
  const well = `${wellBase} border-white/[0.08] bg-black/50`;

  return (
    <div ref={rootRef} className="relative">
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
                const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
                if (!step) return;
                e.preventDefault();
                const items = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")];
                items.at((items.indexOf(document.activeElement as HTMLElement) + step) % items.length)?.focus();
              }}
              style={at}
              className="absolute z-[55] w-[min(21rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain origin-top-right isolate rounded-[1.25rem] border-[4px] table-rail table-cloth [--dim:0.62] p-2 flex flex-col"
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
              {GROUPS.map((group) => (
                <div key={group.title} role="group" aria-label={group.title} className="border-b border-dashed border-white/10 pb-1.5 mb-1.5 last:mb-0 last:border-0 last:pb-0">
                  <p aria-hidden className="px-1.5 pb-0.5 pt-1.5 text-xs font-bold text-white/60">{group.title}</p>
                  <div className="grid grid-cols-2 gap-x-1">
                    {group.items.map(({ tool, label, icon: Icon, tone }) => (
                      <button key={tool} type="button" role="menuitem" onClick={pick(() => onPick(tool))} className={item}>
                        <span className={well}><Icon size={14} className={tone} /></span> {label}
                      </button>
                    ))}
                    {isTest && group.title === "The table" && (
                      <button type="button" role="menuitem" onClick={pick(() => onPick("pretend-rebuy"))} className={`${item} col-span-2`}>
                        <span className={well}><HandCoins size={14} className="text-amber-300" /></span> Pretend somebody wants chips
                      </button>
                    )}
                    {group.title === "The table" && (
                      <Link href="/how-it-works#omaha-rules" role="menuitem" onClick={() => setAt(null)} className={`${item} col-span-2`}>
                        <span className={well}><BookOpen size={14} className="text-white/65" /></span> Omaha rules
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
