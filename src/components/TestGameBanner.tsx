"use client";

import { FlaskConical } from "@/components/icons";

/**
 * Overlay shown on every screen of an admin test game (live board and end
 * screen): an amber frame around the viewport, and on a big screen a pill that says
 * the game won't be saved. Fixed-position and click-through, so it never shifts or
 * blocks the live layout.
 */
export default function TestGameBanner({ pill = false }: { /** Say it on a big screen too, where the page itself doesn't. */ pill?: boolean }) {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[60] border-[3px] border-amber-400/70 shadow-[inset_0_0_40px_rgba(251,191,36,0.15)]"
      />
      {pill && (
      <div
        role="status"
        className="hidden md:inline-flex pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-4 z-[61] items-center gap-2 px-4 py-2 rounded-full bg-amber-400 text-black shadow-[0_0_24px_rgba(251,191,36,0.5)] whitespace-nowrap"
      >
        <FlaskConical size={16} strokeWidth={2.5} />
        <span className="text-sm font-bold">
          Test game
        </span>
        <span className="hidden sm:inline text-xs font-bold text-black/70">
          Not saved to stats
        </span>
      </div>
      )}
    </>
  );
}
