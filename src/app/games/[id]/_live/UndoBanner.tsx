"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Undo2 } from "lucide-react";

// E3: thumb-zone Undo for the live table's bust, rebuy and timer-reset
// actions. This is deliberately NOT the global sonner Toaster (see
// LiveGameBoard.tsx's bustPlayer/rebuyPlayer/resetTimer) — that toaster is
// shared by the whole site, so a bottom-anchored action here would move
// every toast on every page. This banner is local to the live-table screen
// only, fixed near the bottom of the viewport (close to the thumb on a
// phone) instead of sonner's top-center toasts.

export type UndoBannerState = {
  /** Bumped on every new banner so it always re-enters (and retimes its
   * auto-dismiss) even when the same message fires twice in a row. */
  key: number;
  message: string;
  onUndo: () => void;
};

/** 8-10s window per the backlog ask — see docs/site-review-2026-12-11.md E3. */
const AUTO_DISMISS_MS = 9000;

export default function UndoBanner({
  banner,
  onDismiss,
}: {
  banner: UndoBannerState | null;
  onDismiss: () => void;
}) {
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
          // z-50: above the page's own sticky bottom bar (z-40, E9's In/Out +
          // End Game row and MobileActionBar) but below the full-screen
          // dialogs (z-[100] — ChipMismatchSheet, EventCorrectionSheet, the
          // Advance Level / End Game confirm dialogs), whose opaque backdrop
          // then covers this banner, same as sonner's toasts never fought a
          // dialog for attention before.
          //
          // The bottom offset clears E9's sticky footer, which differs by
          // breakpoint: phones (< md) stack both the In/Out/End Game row AND
          // MobileActionBar beneath this; md-xl keeps only the In/Out/End
          // Game row; xl+ hides that sticky footer entirely (desktop/tablet
          // timer card has its own Reset button instead).
          className="fixed inset-x-3 md:inset-x-6 z-50 bottom-[calc(8rem+env(safe-area-inset-bottom))] md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] xl:bottom-[calc(1.5rem+env(safe-area-inset-bottom))]"
        >
          {/* Look: a sliver of the table's rail — dark padded border round a
              felt face, a green seat stripe down the left edge, and a
              tactile Undo button that presses down into the rail. A thin
              bar along the bottom drains over the auto-dismiss window so
              the host can see how long they've got. */}
          <div className="relative isolate overflow-hidden mx-auto max-w-sm rounded-2xl border-[3px] border-[#14100c] bg-[#0a0d0b] bg-[linear-gradient(160deg,rgba(22,101,52,0.32),rgba(0,0,0,0.55)_70%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(255,255,255,0.06),0_-12px_40px_rgba(0,0,0,0.55)] pl-4 pr-2.5 py-2.5 flex items-center justify-between gap-3 before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-[#39FF14] before:shadow-[0_0_10px_rgba(57,255,20,0.7)]">
            <span className="text-sm font-bold text-white/90 min-w-0 truncate">{banner.message}</span>
            <button
              type="button"
              onClick={() => {
                banner.onUndo();
                onDismiss();
              }}
              className="shrink-0 inline-flex items-center gap-1.5 min-h-10 px-4 rounded-xl border border-[#39FF14]/45 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#39FF14] text-xs font-black uppercase tracking-widest shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_3px_0_rgba(0,0,0,0.55)] hover:border-[#39FF14]/70 hover:shadow-[0_0_16px_rgba(57,255,20,0.3)] active:translate-y-px transition-[border-color,box-shadow,transform]"
            >
              <Undo2 size={13} /> Undo
            </button>
            <motion.div
              aria-hidden
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: AUTO_DISMISS_MS / 1000, ease: "linear" }}
              className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[linear-gradient(90deg,rgba(57,255,20,0.15),rgba(57,255,20,0.7))] pointer-events-none"
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
