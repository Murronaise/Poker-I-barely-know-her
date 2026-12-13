"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";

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
          <div className="mx-auto max-w-sm rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-[0_-12px_40px_rgba(0,0,0,0.55)] px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-sm text-white/90 min-w-0 truncate">{banner.message}</span>
            <button
              type="button"
              onClick={() => {
                banner.onUndo();
                onDismiss();
              }}
              className="shrink-0 h-9 px-4 rounded-lg bg-white/10 border border-white/20 text-[#39FF14] text-xs font-black uppercase tracking-widest hover:bg-white/15 transition-colors"
            >
              Undo
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
