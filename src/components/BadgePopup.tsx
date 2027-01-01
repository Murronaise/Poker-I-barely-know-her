"use client";

// A badge up close: what it's for, when it was earned (or how far off it is)
// and who else has it. Wrap it in <AnimatePresence> where it's opened.

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import TrophyStage from "@/components/vault/TrophyStage";
import { trophyPicture } from "@/components/vault/trophies";
import type { Achievement } from "@/lib/achievements";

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
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      <motion.div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-how`}
        tabIndex={-1}
        initial={reduceMotion ? false : { scale: 0.94, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        // Quick, or the fading pop-up would swallow a tap on the next badge.
        exit={reduceMotion ? undefined : { scale: 0.96, y: 8, transition: { duration: 0.15 } }}
        transition={{ type: "spring", damping: 24, stiffness: 300 }}
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-full w-full max-w-[390px] overflow-y-auto overscroll-contain rounded-[20px] bg-[#070909] pb-5 text-center shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_24px_60px_#000] outline-none"
      >
        <TrophyStage src={trophyPicture(badge.picture, "big")} tall />
        <div className="px-5">
          <h2 id={`${id}-name`} className="mt-4 text-[26px] font-bold leading-tight text-balance">
            {badge.name}
          </h2>
          <p id={`${id}-how`} className="mt-1.5 text-[17px] leading-snug text-balance">
            {badge.description}
          </p>
          <p className="mt-2 text-[17px] font-semibold text-[#E8C98F]">{status}</p>
          {others && (
            <div className="mt-4 flex items-center justify-center gap-2.5 border-t border-white/[0.08] pt-4 text-[14.5px] text-[#C9C4B8]">
              {others.names.length > 0 && (
                <span className="flex shrink-0 -space-x-2" aria-hidden="true">
                  {others.names.slice(0, 3).map((name) => (
                    <PlayerAvatar key={name} name={name} avatarUrl={avatarMap[name]} size={32} festiveHat="none" className="rounded-full ring-2 ring-[#070909]" />
                  ))}
                </span>
              )}
              <span className="max-w-[12rem] text-left text-balance">{others.line}</span>
            </div>
          )}
        </div>
        <button
          ref={closeButton}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/80"
        >
          <X size={22} aria-hidden="true" />
        </button>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
