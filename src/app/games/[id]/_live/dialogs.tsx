import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { CheckCircle, Keyboard, UserPlus, X } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import MoneySlider from "@/components/MoneySlider";
import type { KnownPlayer } from "./types";
import { formatMoney } from "@/lib/money";
import { GUEST_NAME_MAX } from "@/lib/guests";

/** Dimmed full-screen overlay with a centred card and a close button. */
function LiveGameDialog({
  titleId,
  onClose,
  children,
}: {
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95 }}
        animate={{ scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#0E1117] border border-white/10 rounded-3xl max-w-sm w-full p-6 md:p-7 relative shadow-[0_0_50px_rgba(0,0,0,0.5)] max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 text-white/50 hover:text-white inline-flex items-center justify-center w-9 h-9 rounded-md hover:bg-white/5 transition-colors"
          aria-label="Close"
        >
          <X size={22} />
        </button>
        {children}
      </motion.div>
    </motion.div>
  );
}

const fieldLabel = "block text-xs font-bold text-white/50 uppercase mb-1.5";
const fieldInput =
  "w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 font-bold focus:outline-none focus:ring-1 transition-all";

/** "B": set the next level's blinds and timer, then advance. */
export function AdvanceLevelDialog({
  smallBlind,
  bigBlind,
  blindLevel,
  fromSchedule = false,
  editSmallBlind,
  editBigBlind,
  editTimerMinutes,
  onSmallBlind,
  onBigBlind,
  onTimerMinutes,
  onApply,
  onClose,
}: {
  smallBlind: number;
  bigBlind: number;
  blindLevel: number;
  /** Pre-filled from the blind schedule's next level (not 2x). */
  fromSchedule?: boolean;
  editSmallBlind: number | string;
  editBigBlind: number | string;
  editTimerMinutes: number | string;
  onSmallBlind: (v: string) => void;
  onBigBlind: (v: string) => void;
  onTimerMinutes: (v: string) => void;
  onApply: () => void;
  onClose: () => void;
}) {
  return (
    <LiveGameDialog titleId="config-dialog-title" onClose={onClose}>
      <h2 id="config-dialog-title" className="text-2xl font-black tracking-tight mb-1 uppercase pr-10">Advance Level</h2>
      <p className="text-white/50 mb-1 text-base">
        {fromSchedule
          ? "Pre-filled with the next scheduled level. The schedule carries on from here."
          : "Pre-filled at 2× current blinds."}
      </p>
      <p className="text-xs text-white/50 font-mono uppercase tracking-widest mb-5">
        currently {formatMoney(smallBlind)} / {formatMoney(bigBlind)} · level {blindLevel}
      </p>

      <div className="space-y-5">
        <div className="flex gap-3">
          <div className="flex-1">
            <label htmlFor="config-sb" className={fieldLabel}>Small Blind (£)</label>
            <input
              id="config-sb"
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              value={editSmallBlind}
              onChange={(e) => onSmallBlind(e.target.value)}
              className={`${fieldInput} text-white focus:border-cyan-400 focus:ring-cyan-400`}
            />
          </div>
          <div className="flex-1">
            <label htmlFor="config-bb" className={fieldLabel}>Big Blind (£)</label>
            <input
              id="config-bb"
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              value={editBigBlind}
              onChange={(e) => onBigBlind(e.target.value)}
              className={`${fieldInput} text-white focus:border-cyan-400 focus:ring-cyan-400`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="config-timer" className={fieldLabel}>Timer (Minutes)</label>
          <input
            id="config-timer"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={editTimerMinutes}
            onChange={(e) => onTimerMinutes(e.target.value)}
            className={`${fieldInput} text-white focus:border-yellow-400 focus:ring-yellow-400`}
          />
        </div>
      </div>

      <button
        onClick={onApply}
        className="mt-6 w-full py-3 rounded-xl bg-cyan-400/20 border border-cyan-400/50 text-cyan-400 font-black tracking-widest uppercase hover:bg-cyan-400/30 transition-all shadow-lg"
      >
        Apply & Advance Level
      </button>
    </LiveGameDialog>
  );
}

/** Late arrival: pick a regular or type a name, plus their buy-in. */
export function AddPlayerDialog({
  candidates,
  name,
  buyIn,
  guest,
  guestsAvailable,
  onGuest,
  onName,
  onBuyIn,
  onSubmit,
  onClose,
}: {
  candidates: KnownPlayer[];
  name: string;
  buyIn: string;
  /** Adding a one-night guest instead of a regular (M1). */
  guest: boolean;
  /** False until the database update for guests is applied: hides the choice. */
  guestsAvailable: boolean;
  onGuest: (v: boolean) => void;
  onName: (v: string) => void;
  onBuyIn: (v: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  return (
    <LiveGameDialog titleId="add-player-dialog-title" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <h2 id="add-player-dialog-title" className="text-2xl font-black tracking-tight mb-1 uppercase pr-10 flex items-center gap-2">
          <UserPlus size={20} className="text-[#39FF14]" /> {guest ? "Add Guest" : "Add Player"}
        </h2>
        <p className="text-white/50 mb-4 text-base">
          {guest
            ? "A friend-of-a-friend for tonight only. They play and settle up like anyone else, but get no account and don't count in lifetime stats."
            : "Joins the table now. Their buy-in goes in the event log with the time."}
        </p>

        {guestsAvailable && (
          <div
            role="group"
            aria-label="Who are you adding?"
            className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-black/40 border border-white/10 p-1"
          >
            {[
              { value: false, label: "Regular" },
              { value: true, label: "Guest · one night" },
            ].map((o) => (
              <button
                type="button"
                key={o.label}
                onClick={() => onGuest(o.value)}
                aria-pressed={guest === o.value}
                className={`min-h-10 rounded-lg px-2 text-xs font-black uppercase tracking-wider transition-colors ${
                  guest === o.value
                    ? o.value
                      ? "bg-cyan-400/15 text-cyan-300 border border-cyan-400/50"
                      : "bg-[#39FF14]/15 text-[#39FF14] border border-[#39FF14]/50"
                    : "text-white/50 hover:text-white/80 border border-transparent"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-5">
          {!guest && candidates.length > 0 && (
            <div>
              <span className={fieldLabel}>Regulars</span>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {candidates.map((k) => {
                  const picked = name.trim().toLowerCase() === k.name.toLowerCase();
                  return (
                    <button
                      type="button"
                      key={k.name}
                      onClick={() => onName(k.name)}
                      aria-pressed={picked}
                      className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full border text-sm font-bold transition-colors ${
                        picked
                          ? "bg-[#39FF14]/15 border-[#39FF14]/60 text-[#39FF14]"
                          : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
                      }`}
                    >
                      <PlayerAvatar
                        name={k.name}
                        avatarUrl={k.avatar_url}
                        size={22}
                        className="rounded-full shrink-0"
                      />
                      {k.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="add-player-name" className={fieldLabel}>
              {guest ? "Guest's name" : "Name"}
            </label>
            <input
              id="add-player-name"
              type="text"
              autoComplete="off"
              value={name}
              onChange={(e) => onName(e.target.value)}
              maxLength={guest ? GUEST_NAME_MAX : undefined}
              placeholder={guest ? "e.g. Dan (Tony's mate)" : "Pick above or type a name"}
              className={`${fieldInput} text-white ${
                guest ? "focus:border-cyan-400 focus:ring-cyan-400" : "focus:border-[#39FF14] focus:ring-[#39FF14]"
              }`}
            />
          </div>

          <div>
            <label htmlFor="add-player-buyin" className={fieldLabel}>Buy-in (£)</label>
            <input
              id="add-player-buyin"
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              value={buyIn}
              onChange={(e) => onBuyIn(e.target.value)}
              placeholder="0"
              className={`${fieldInput} text-[#39FF14] focus:border-[#39FF14] focus:ring-[#39FF14] tabular-nums`}
            />
            <MoneySlider
              label="Buy-in for the new player"
              value={parseFloat(buyIn.replace(",", ".")) || 0}
              onChange={(v) => onBuyIn(v === 0 ? "" : String(v))}
            />
          </div>
        </div>

        <button
          type="submit"
          className="mt-6 w-full py-3 rounded-xl bg-[#39FF14]/15 border border-[#39FF14]/50 text-[#39FF14] font-black tracking-widest uppercase hover:bg-[#39FF14]/25 hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-all shadow-lg"
        >
          {guest ? "Add Guest to Table" : "Add to Table"}
        </button>
      </form>
    </LiveGameDialog>
  );
}

const SHORTCUTS: [string, string][] = [
  ["Space", "Start / pause the timer"],
  ["R", "Reset the current level timer"],
  ["B", "Open level-advance dialog"],
  ["?", "Toggle this help"],
];

/** "E2": one consistent confirm before End Game finalizes and saves. */
export function EndGameConfirmDialog({
  playerCount,
  pot,
  onConfirm,
  onClose,
}: {
  playerCount: number;
  pot: number;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <LiveGameDialog titleId="end-game-confirm-title" onClose={onClose}>
      <div className="w-11 h-11 rounded-full bg-[#39FF14]/10 border border-[#39FF14]/30 flex items-center justify-center mb-4">
        <CheckCircle size={20} className="text-[#39FF14]" />
      </div>
      <h2 id="end-game-confirm-title" className="text-xl font-black tracking-tight uppercase mb-2 pr-8">
        End the game?
      </h2>
      <p className="text-white/60 text-sm mb-5">
        This saves the final results to history and can&apos;t be undone from here.
      </p>
      <div className="rounded-xl bg-white/5 border border-white/10 p-3 mb-6 flex items-center justify-between">
        <span className="text-xs font-bold tracking-widest uppercase text-white/40">
          {playerCount} {playerCount === 1 ? "player" : "players"} · pot
        </span>
        <span className="text-lg font-black tabular-nums text-[#39FF14]">{formatMoney(pot)}</span>
      </div>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 min-h-11 rounded-xl bg-white/5 border border-white/10 text-white/70 font-bold text-xs uppercase tracking-widest hover:bg-white/10 transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 min-h-11 rounded-xl border-2 border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] font-black text-xs uppercase tracking-widest hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] transition-all"
        >
          End game
        </button>
      </div>
    </LiveGameDialog>
  );
}

/** "?": keyboard shortcuts for the host's laptop. */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <LiveGameDialog titleId="help-dialog-title" onClose={onClose}>
      <h2 id="help-dialog-title" className="text-xl font-black tracking-tight mb-5 uppercase flex items-center gap-3 pr-10">
        <Keyboard size={20} className="text-[#39FF14]" /> Shortcuts
      </h2>
      <ul className="space-y-2.5 text-base">
        {SHORTCUTS.map(([key, label]) => (
          <li key={key} className="flex items-center justify-between gap-4">
            <span className="text-white/70">{label}</span>
            <kbd className="font-mono text-sm font-bold tracking-wider px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[#39FF14] uppercase">
              {key}
            </kbd>
          </li>
        ))}
      </ul>
    </LiveGameDialog>
  );
}
