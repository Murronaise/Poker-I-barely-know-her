"use client";

// Confirmation shown when "Start a new game" is tapped while another live game
// is already running (B9: guard against a second/abandoned live game).
// Styling matches the live game page's own dialogs (LiveGameDialog in
// src/app/games/[id]/_live/dialogs.tsx) — a fresh copy here instead of an
// import, since this page sits outside the live-game folder and shouldn't
// reach into it for one small wrapper.

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "@/lib/groups/nav";
import { motion } from "framer-motion";
import { AlertTriangle, X } from "@/components/icons";

export default function StartNewGameConfirm({
  resumableId,
  onClose,
}: {
  /** The already-running game to offer resuming instead. */
  resumableId: string;
  onClose: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-new-game-dialog-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95 }}
        animate={{ scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#070909] border border-white/10 rounded-3xl max-w-sm w-full p-6 md:p-7 relative shadow-[0_0_50px_rgba(0,0,0,0.5)]"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 text-white/60 hover:text-white inline-flex items-center justify-center w-9 h-9 rounded-md hover:bg-white/5 transition-colors"
          aria-label="Close"
        >
          <X size={22} />
        </button>

        <div className="p-2.5 bg-amber-400/10 rounded-xl border border-amber-400/30 inline-flex mb-4">
          <AlertTriangle className="text-amber-400" size={22} aria-hidden="true" />
        </div>

        <h2 id="start-new-game-dialog-title" className="text-xl font-black tracking-tight mb-2 pr-10">
          Start another game?
        </h2>
        <p className="text-white/70 text-base leading-snug mb-5">
          There&apos;s one on already. It would carry on, so you&apos;d have two tables running at once.
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => router.push(`/games/${resumableId}`)}
            className="w-full min-h-12 rounded-xl bg-[#7DFF62]/15 border border-[#7DFF62]/50 text-[#7DFF62] font-black hover:bg-[#7DFF62]/25 hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-all"
          >
            Back to the one that&apos;s on
          </button>
          <button
            type="button"
            onClick={() => router.push("/games/create")}
            className="w-full min-h-12 rounded-xl bg-white/5 border border-white/10 text-white/75 hover:text-white hover:bg-white/10 font-bold transition-colors"
          >
            Start another anyway
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
