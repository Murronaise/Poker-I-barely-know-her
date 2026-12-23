"use client";

// A badge up close: what it's for, when it was earned (or how far off it is)
// and who else has it. Wrap it in <AnimatePresence> where it's opened.

import { useEffect, useId, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import Picture from "@/components/Picture";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { Achievement } from "@/lib/achievements";
import { NEON } from "@/lib/neon";

export default function BadgePopup({
  badge,
  status,
  others,
  avatarMap = {},
  onClose,
}: {
  badge: Achievement;
  /** "Earned 29 Aug 2026", or "7 of 10 nights". */
  status: string;
  /** Who else has it, and the line that says so. */
  others?: { names: string[]; line: string };
  avatarMap?: Record<string, string>;
  onClose: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const id = useId();
  const card = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // Keyboards and screen readers start in the pop-up, and go back where they
  // were. Meanwhile the page behind can't be scrolled, or pulled to refresh.
  useEffect(() => {
    const from = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    card.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (e.key === "Tab") {
        // Close is the only thing to reach, so Tab stays on it.
        e.preventDefault();
        closeButton.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-5 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-how`}
        tabIndex={-1}
        initial={reduceMotion ? false : { scale: 0.9, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        // Quick, or the fading pop-up would swallow a tap on the next badge.
        exit={reduceMotion ? undefined : { scale: 0.95, y: 8, transition: { duration: 0.15 } }}
        transition={{ type: "spring", damping: 22, stiffness: 300 }}
        onClick={(e) => e.stopPropagation()}
        style={{ "--c": NEON[badge.colour] } as CSSProperties}
        className="relative max-h-full w-full max-w-[350px] overflow-y-auto overscroll-contain rounded-[28px] border border-[rgba(var(--c),0.55)] bg-[#10151d] bg-[radial-gradient(ellipse_90%_60%_at_50%_30%,rgba(var(--c),0.24),transparent_70%)] px-6 pt-7 pb-6 text-center shadow-[0_0_60px_rgba(var(--c),0.28)] outline-none"
      >
        <motion.div
          initial={reduceMotion ? false : { scale: 0.6, rotate: -8 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", damping: 11, stiffness: 190, delay: 0.05 }}
        >
          <Picture
            name={badge.picture}
            eager
            className="mx-auto h-[220px] w-full object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.55)]"
          />
        </motion.div>
        <h2 id={`${id}-name`} className="mt-4 text-3xl leading-none font-black tracking-tight uppercase text-balance">
          {badge.name}
        </h2>
        <p id={`${id}-how`} className="mt-2.5 text-base leading-snug text-balance text-white/80">
          {badge.description}
        </p>
        <p className="mt-3.5 inline-block rounded-full border border-[rgba(var(--c),0.45)] bg-[rgba(var(--c),0.13)] px-3.5 py-1.5 text-sm font-extrabold text-[rgb(var(--c))]">
          {status}
        </p>
        {others && (
          <div className="mt-5 flex items-center justify-center gap-2.5 border-t border-white/10 pt-4 text-sm text-white/70">
            {others.names.length > 0 && (
              <span className="flex shrink-0 -space-x-2" aria-hidden="true">
                {others.names.slice(0, 3).map((name) => (
                  <PlayerAvatar
                    key={name}
                    name={name}
                    avatarUrl={avatarMap[name]}
                    size={28}
                    festiveHat="none"
                    className="rounded-full border-2 border-[#10151d]"
                  />
                ))}
              </span>
            )}
            <span className="max-w-[11.5rem] text-left text-balance">{others.line}</span>
          </div>
        )}
        <button
          ref={closeButton}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-white/[0.08] text-white/80 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
