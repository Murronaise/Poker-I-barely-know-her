"use client";

// "TV" button + the "Put it on the TV" sheet at the host's Live Table. The host
// taps the five cards the TV has dealt (or scans its QR code) and from then on
// the TV follows every game. What's in the sheet is TvPanel.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MonitorPlay } from "@/components/icons";
import TvPanel from "./TvPanel";
import styles from "./tv-cast.module.css";

export default function TvCastButton({ gameId }: { gameId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Show the game on a TV"
        className="inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 font-bold text-sm transition-colors"
      >
        <MonitorPlay size={12} /> TV
      </button>
      <AnimatePresence>{open && <TvCastSheet gameId={gameId} onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}

// The TV follows whatever game is on, so the sheet has no use for gameId.
export function TvCastSheet({ onClose }: { gameId: string; onClose: () => void }) {
  const reduceMotion = !!useReducedMotion();
  const sheet = useRef<HTMLElement>(null);

  // Keyboards and screen readers start in the sheet, and go back where they were.
  useEffect(() => {
    const from = document.activeElement;
    sheet.current?.focus({ preventScroll: true });
    return () => {
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  }, []);

  // Escape closes; every other key is kept from the host board's global
  // shortcuts (Space / R / B change the blind clock) while the sheet is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      // "Forget this TV?" is on top, and answers its own keys.
      if (document.querySelector('[role="alertdialog"]')) return;
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !sheet.current) return;
      // Tab goes round the sheet, not out to the table.
      const stops = [...sheet.current.querySelectorAll<HTMLElement>("button")].filter((b) => !b.closest("[inert]"));
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const edge = e.shiftKey ? at <= 0 : at === stops.length - 1;
      if (!edge || !stops.length) return;
      e.preventDefault();
      stops[e.shiftKey ? stops.length - 1 : 0].focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // On <body>, so the live table's own layer doesn't leave the header on top.
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.2 }}
      className={styles.backdrop}
      onClick={onClose}
    >
      <motion.section
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tv-sheet-title"
        tabIndex={-1}
        initial={reduceMotion ? false : { y: "105%" }}
        animate={reduceMotion ? undefined : { y: 0 }}
        exit={reduceMotion ? undefined : { y: "105%" }}
        transition={{ duration: 0.32, ease: [0.22, 0.8, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className={`bg-[linear-gradient(#1b1f22,#0c0e10_120px)] shadow-[0_0_0_1px_#59636b,0_20px_60px_#000] ${styles.sheet}`}
      >
        <header className={styles.head}>
          <h2 id="tv-sheet-title">Put it on the TV</h2>
          <button type="button" className={styles.done} onClick={onClose}>
            <span>Done</span>
          </button>
        </header>
        <div className={styles.body}>
          <TvPanel />
        </div>
      </motion.section>
    </motion.div>,
    document.body,
  );
}
