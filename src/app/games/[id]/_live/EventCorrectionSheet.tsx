"use client";

import { useState } from "react";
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
    "w-full min-h-12 px-4 rounded-xl border font-bold text-sm uppercase tracking-widest inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:pointer-events-none";

  return (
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
        className="w-full md:max-w-sm bg-[#0E1117] border border-white/10 rounded-t-3xl md:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-10px_50px_rgba(0,0,0,0.6)] relative"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 text-white/50 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-md hover:bg-white/5 transition-colors"
          aria-label="Close"
        >
          <X size={20} />
        </button>
        <p className="text-[10px] font-bold tracking-widest uppercase text-white/40">Fix this event</p>
        <h2 id="event-fix-title" className="mt-1 pr-10 text-lg font-black leading-snug">
          {event.label}
        </h2>
        {state !== "active" && (
          <p className="mt-1 text-xs font-bold uppercase tracking-widest text-yellow-400/80">
            {state === "removed" ? "Already undone" : `Edited, now ${formatMoney(eff)}`}
          </p>
        )}

        {actions.length === 0 ? (
          <p className="mt-4 text-sm text-white/60 leading-relaxed">{noActionsReason(event)}</p>
        ) : (
          <div className="mt-4 flex flex-col gap-2">
            {blocked && (
              <p className="rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-3 py-2.5 text-sm text-yellow-200 leading-relaxed">
                {blocked}
              </p>
            )}
            {actions.includes("unbust") && (
              <button
                type="button"
                disabled={blocked !== null}
                onClick={() => run("unbust")}
                className={`${btn} border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20`}
              >
                <Undo2 size={16} /> Un-bust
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
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-white/40 pointer-events-none">£</span>
                    <input
                      autoFocus
                      type="text"
                      inputMode="decimal"
                      aria-label="Correct amount"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className="w-full min-h-12 bg-black/40 border border-white/10 rounded-xl pl-7 pr-3 font-bold text-base text-[#39FF14] text-right tabular-nums focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-12 px-5 rounded-xl border border-[#39FF14]/50 bg-[#39FF14]/15 text-[#39FF14] font-black text-sm uppercase tracking-widest hover:bg-[#39FF14]/25 transition-colors"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={blocked !== null}
                  onClick={() => setEditing(true)}
                  className={`${btn} border-[#39FF14]/40 bg-[#39FF14]/10 text-[#39FF14] hover:bg-[#39FF14]/20`}
                >
                  <Pencil size={16} /> Change amount ({formatMoney(eff)})
                </button>
              ))}
            {actions.includes("remove") && (
              <button
                type="button"
                disabled={blocked !== null}
                onClick={() => run("remove")}
                className={`${btn} border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20`}
              >
                <Trash2 size={16} /> Remove ({formatMoney(eff)})
              </button>
            )}
            <p className="text-xs text-white/35 leading-relaxed">
              The event stays in the log. A correction line is added to it and the totals update.
            </p>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
