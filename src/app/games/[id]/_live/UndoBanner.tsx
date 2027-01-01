"use client";

import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Undo2 } from "@/components/icons";

// E3: thumb-zone Undo for the live table's bust, rebuy and timer-reset
// actions. This is deliberately NOT the global sonner Toaster (see
// LiveGameBoard.tsx's bustPlayer/rebuyPlayer/resetTimer) — that toaster is
// shared by the whole site, so a bottom-anchored action here would move
// every toast on every page.
//
// Phones and tablets show it inside the sticky footer, in place of the In/Out
// totals (`UndoStrip`): it used to float above the footer, on top of the next
// player's buttons. End Game stays where it is, because a last bust is often
// followed straight away by ending the game. Desktop (xl+) has no footer, so
// there it floats (`UndoBanner`, which also runs the timer for both).

export type UndoBannerState = {
  /** Bumped on every new banner so it always re-enters (and retimes its
   * auto-dismiss) even when the same message fires twice in a row. */
  key: number;
  message: string;
  onUndo: () => void;
};

/** 8-10s window per the backlog ask — see docs/site-review-2026-12-11.md E3. */
const AUTO_DISMISS_MS = 9000;

type Props = { banner: UndoBannerState | null; onDismiss: () => void };

/** The message, the Undo button, and a thin bar that drains so the host can see how long they've got. */
function Contents({ banner, onDismiss }: { banner: UndoBannerState; onDismiss: () => void }) {
  return (
    <>
      <span className="min-w-0 flex-1 text-sm font-bold leading-tight text-white/90 line-clamp-2">{banner.message}</span>
      <button
        type="button"
        onClick={() => {
          banner.onUndo();
          onDismiss();
        }}
        className="shrink-0 inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-lg border border-[#7DFF62]/45 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#7DFF62] text-sm font-black shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_2px_0_rgba(0,0,0,0.55)] hover:border-[#7DFF62]/70 hover:shadow-[0_0_16px_rgba(57,255,20,0.3)] active:translate-y-px transition-[border-color,box-shadow,transform]"
      >
        <Undo2 size={15} aria-hidden="true" className="max-[359px]:hidden" /> Undo
      </button>
      <motion.span
        aria-hidden="true"
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ duration: AUTO_DISMISS_MS / 1000, ease: "linear" }}
        className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[linear-gradient(90deg,rgba(57,255,20,0.15),rgba(57,255,20,0.7))] pointer-events-none"
      />
    </>
  );
}

/** Below xl: takes over `children` (the In/Out totals) in the footer until it's used or times out. */
export function UndoStrip({ banner, onDismiss, children }: Props & { children: ReactNode }) {
  return (
    <div className="relative min-w-0 flex-1 min-h-11 flex items-center">
      <div className={`transition-opacity duration-200 ${banner ? "invisible opacity-0" : ""}`}>{children}</div>
      <AnimatePresence>
        {banner && (
          <motion.div
            key={banner.key}
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="absolute inset-0 overflow-hidden rounded-xl border border-[#7DFF62]/30 bg-[#0c150f] pl-3 pr-0.5 flex items-center gap-2"
          >
            <Contents banner={banner} onDismiss={onDismiss} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function UndoBanner({ banner, onDismiss }: Props) {
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(onDismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [banner?.key]);

  return (
    <AnimatePresence>
      {banner && (
        <motion.div
          key={banner.key}
          role="status"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          // z-50: below the full-screen dialogs (z-[100] — ChipMismatchSheet,
          // EventCorrectionSheet, the Advance Level / End Game confirm
          // dialogs), whose opaque backdrop then covers this banner.
          className="hidden xl:block fixed inset-x-6 z-50 bottom-6"
        >
          {/* Look: a sliver of the table's rail — dark padded border round a
              felt face, a green seat stripe down the left edge, and a
              tactile Undo button that presses down into the rail. */}
          <div className="relative isolate overflow-hidden mx-auto max-w-sm rounded-2xl border-[3px] border-[#17110c] bg-[#0a0d0f] bg-[linear-gradient(160deg,rgb(var(--cloth)/0.45),rgba(0,0,0,0.55)_70%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(255,255,255,0.06),0_-12px_40px_rgba(0,0,0,0.55)] pl-4 pr-2.5 py-2.5 flex items-center justify-between gap-3 before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-[#7DFF62] before:shadow-[0_0_10px_rgba(57,255,20,0.7)]">
            <Contents banner={banner} onDismiss={onDismiss} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
