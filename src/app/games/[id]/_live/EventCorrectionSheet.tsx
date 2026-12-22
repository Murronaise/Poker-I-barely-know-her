"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Pencil, Trash2, Undo2, X } from "lucide-react";
import type { GameEvent, PlayerState } from "./types";
import {
  actionsFor,
  blockedReason,
  effectiveAmount,
  eventState,
  noActionsReason,
  type CorrectionKind,
} from "./corrections";
import { formatMoney } from "@/lib/money";

/**
 * Bottom sheet (centred card on wider screens) opened by tapping an event in
 * the log. `onApply` returns true when the correction went through; it shows
 * its own error toast when it didn't.
 */
export default function EventCorrectionSheet({
  event,
  events,
  players,
  onApply,
  onClose,
}: {
  event: GameEvent;
  events: GameEvent[];
  players: PlayerState[];
  onApply: (kind: CorrectionKind, amount?: number) => boolean;
  onClose: () => void;
}) {
  const actions = actionsFor(event);
  const blocked = blockedReason(event, events, players);
  const state = eventState(event, events);
  const eff = effectiveAmount(event, events);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(eff));

  const run = (kind: CorrectionKind, amount?: number) => {
    if (onApply(kind, amount)) onClose();
  };
  const submitAmount = () => {
    const n = parseFloat(draft.trim().replace(",", "."));
    run("amount", Number.isFinite(n) ? n : undefined);
  };

  const btn =
    "w-full min-h-12 px-4 rounded-xl border font-bold text-sm uppercase tracking-widest inline-flex items-center justify-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_0_rgba(0,0,0,0.5)] active:translate-y-px transition-[background-color,border-color,transform] disabled:opacity-40 disabled:pointer-events-none disabled:shadow-none";

  // Look: a small felt-and-rail sheet — the same dark padded rail round a
  // felt face as the event log it was opened from, the event itself read
  // out of a sunk well with a stripe for its state, and tactile buttons.
  const stateStripe =
    state === "removed" ? "before:bg-red-400/80" : state === "active" ? "before:bg-white/20" : "before:bg-yellow-400/80";

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-fix-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-sm isolate bg-[#0a0d0b] bg-[radial-gradient(ellipse_at_50%_0%,rgba(22,101,52,0.36),rgba(8,30,17,0.45)_50%,rgba(0,0,0,0.6))] border-[5px] border-b-0 md:border-b-[5px] border-[#14100c] rounded-t-[1.75rem] md:rounded-[1.75rem] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(255,255,255,0.06),0_-10px_50px_rgba(0,0,0,0.6)] relative"
      >
        <div aria-hidden className="md:hidden mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-white/15" />
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 text-white/60 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-full hover:bg-black/30 transition-colors"
          aria-label="Close"
        >
          <X size={20} />
        </button>
        <p className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-2.5 py-0.5 text-xs font-bold tracking-widest uppercase text-white/60 shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]">
          <Pencil size={11} className="text-cyan-400/80" /> Fix this event
        </p>
        <div
          className={`mt-3 mr-10 relative overflow-hidden rounded-xl border border-white/[0.08] bg-black/45 shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] pl-4 pr-3 py-2.5 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full ${stateStripe}`}
        >
          <h2 id="event-fix-title" className="text-base font-black leading-snug">
            {event.label}
          </h2>
          {state !== "active" && (
            <p className="mt-0.5 text-xs font-bold uppercase tracking-widest text-yellow-400/80">
              {state === "removed" ? "Already undone" : `Edited, now ${formatMoney(eff)}`}
            </p>
          )}
        </div>

        {actions.length === 0 ? (
          <p className="mt-4 pt-3 border-t border-dashed border-white/10 text-sm text-white/60 leading-relaxed">
            {noActionsReason(event)}
          </p>
        ) : (
          <div className="mt-4 pt-3 border-t border-dashed border-white/10 flex flex-col gap-2">
            {blocked && (
              <p className="relative overflow-hidden rounded-xl border border-yellow-400/30 bg-yellow-400/10 pl-4 pr-3 py-2.5 text-sm text-yellow-200 leading-relaxed before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-yellow-400">
                {blocked}
              </p>
            )}
            {actions.includes("unbust") && (
              <button
                type="button"
                disabled={blocked !== null}
                onClick={() => run("unbust")}
                className={`${btn} border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:border-red-500/60`}
              >
                <Undo2 size={16} /> Un-bust
              </button>
            )}
            {actions.includes("unhand") && (
              <button
                type="button"
                disabled={blocked !== null}
                onClick={() => run("unhand")}
                className={`${btn} border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:border-red-500/60`}
              >
                <Undo2 size={16} /> Take it back
              </button>
            )}
            {actions.includes("amount") &&
              (editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitAmount();
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-white/55 pointer-events-none">£</span>
                    <input
                      autoFocus
                      type="text"
                      inputMode="decimal"
                      aria-label="Correct amount"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className="w-full min-h-12 bg-black/55 border border-white/10 rounded-xl pl-7 pr-3 font-bold text-base text-[#39FF14] text-right tabular-nums shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-12 px-5 rounded-xl border-2 border-[#39FF14]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#39FF14] font-black text-sm uppercase tracking-widest shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_3px_0_rgba(0,0,0,0.5)] hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] active:translate-y-px transition-[box-shadow,transform]"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={blocked !== null}
                  onClick={() => setEditing(true)}
                  className={`${btn} border-[#39FF14]/40 bg-[#39FF14]/10 text-[#39FF14] hover:bg-[#39FF14]/20 hover:border-[#39FF14]/60`}
                >
                  <Pencil size={16} /> Change amount ({formatMoney(eff)})
                </button>
              ))}
            {actions.includes("remove") && (
              <button
                type="button"
                disabled={blocked !== null}
                onClick={() => run("remove")}
                className={`${btn} border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:border-red-500/60`}
              >
                <Trash2 size={16} /> Remove ({formatMoney(eff)})
              </button>
            )}
            <p className="text-xs text-white/60 leading-relaxed">
              {event.type === "hand"
                ? "The line stays in the log, marked as undone."
                : "The event stays in the log. A correction line is added to it and the totals update."}
            </p>
          </div>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
