"use client";

import { FlaskConical } from "@/components/icons";

/**
 * Overlay shown on every screen of an admin test game (live board and end
 * screen): an amber frame around the viewport plus a pill that says the game
 * won't be saved. Fixed-position and click-through, so it never shifts or
 * blocks the live layout.
 */
export default function TestGameBanner({ ended = false, named = false }: { ended?: boolean; /** The page says so itself on a phone, so there only the frame shows. */ named?: boolean }) {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[60] border-[3px] border-amber-400/70 shadow-[inset_0_0_40px_rgba(251,191,36,0.15)]"
      />
      <div
        role="status"
        className={`${named ? "hidden md:inline-flex" : "inline-flex"} pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] md:bottom-4 z-[61] items-center gap-2 px-4 py-2 rounded-full bg-amber-400 text-black shadow-[0_0_24px_rgba(251,191,36,0.5)] whitespace-nowrap`}
      >
        <FlaskConical size={16} strokeWidth={2.5} />
        <span className="text-sm font-black">
          Test game{ended ? " ended" : ""}
        </span>
        <span className="hidden sm:inline text-xs font-bold text-black/70">
          · not saved to stats
        </span>
      </div>
    </>
  );
}
