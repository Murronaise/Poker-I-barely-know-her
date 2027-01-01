"use client";

// The sheet round each of the table's small tools: up from the bottom on a
// phone, a card in the middle on a computer, with a title and a way out.

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { X } from "@/components/icons";
import { DOCK, SHEET } from "./cardSheet";

export default function ToolSheet({
  title,
  onClose,
  dock,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Stays put along the bottom while the rest scrolls. */
  dock?: ReactNode;
  children: ReactNode;
}) {
  const reduceMotion = !!useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  // Take a keyboard or a screen reader into the sheet, and back again afterwards.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // On <body>: the page's own layer sits under the site's top bar (see CountUpSheet).
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
      onClick={onClose}
    >
      <motion.div
        ref={panel}
        tabIndex={-1}
        initial={reduceMotion ? false : { y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className={`${SHEET} outline-none max-h-[94%] md:max-h-full md:max-w-md`}
      >
        <div className="flex shrink-0 items-center pl-4 pr-1 pt-1.5">
          <h2 className="mr-auto text-lg font-black tracking-tight">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white/60 hover:bg-black/30 hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        <div
          className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 ${dock ? "pb-4" : "pb-[calc(1.25rem+env(safe-area-inset-bottom))]"}`}
        >
          {children}
        </div>
        {dock && <div className={`${DOCK} pt-3`}>{dock}</div>}
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/** The green button that finishes the job. */
export const DO_IT =
  "w-full min-h-14 rounded-2xl border-2 border-[#7DFF62]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.2),rgba(57,255,20,0.07)),linear-gradient(#0a120c,#0a120c)] px-4 text-base font-black text-[#7DFF62] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_4px_0_rgba(0,0,0,0.5)] transition-all hover:bg-[#7DFF62]/20 active:translate-y-px disabled:border-white/10 disabled:bg-none disabled:bg-black/40 disabled:text-white/50";
