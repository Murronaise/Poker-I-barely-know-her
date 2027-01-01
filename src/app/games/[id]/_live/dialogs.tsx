import { symbolHere } from "@/lib/groups/settings";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { CheckCircle, Keyboard, X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import MoneySlider from "@/components/MoneySlider";
import type { KnownPlayer } from "./types";
import { formatMoney, typedNumber } from "@/lib/money";
import { GUEST_NAME_MAX } from "@/lib/guests";

/**
 * Dimmed full-screen overlay with a centred card and a close button. Drawn on
 * <body>, so a tall card doesn't slide under the app's header.
 */
function LiveGameDialog({
  titleId,
  onClose,
  children,
}: {
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-3 min-[360px]:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95 }}
        animate={{ scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="isolate table-cloth [--dim:0.5] border-[5px] table-rail rounded-[1.75rem] max-w-sm w-full p-6 md:p-7 relative max-h-full overflow-y-auto"
      >
        {/* Look: the same dark padded rail round a felt face as the rest of
            the live table, with a stitched seam just inside the rail. */}
        <div
          aria-hidden
          className="absolute inset-1.5 rounded-[1.3rem] border border-dashed border-white/[0.07] pointer-events-none -z-10"
        />
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-white/60 hover:text-white inline-flex items-center justify-center w-10 h-10 rounded-full hover:bg-black/30 transition-colors"
          aria-label="Close"
        >
          <X size={20} />
        </button>
        {children}
      </motion.div>
    </motion.div>,
    document.body,
  );
}

const fieldLabel = "block text-sm font-bold text-white/75 mb-1.5";
const fieldInput =
  "w-full bg-black/55 border border-white/10 rounded-xl px-3 py-2.5 font-bold shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] focus:outline-none focus:ring-1 transition-all";
/** Tactile primary button: lit face, bottom shadow that presses in. */
const pressable =
  "shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_4px_0_rgba(0,0,0,0.5)] active:translate-y-px transition-all";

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
      <h2 id="config-dialog-title" className="text-2xl font-black tracking-tight mb-1 pr-10">Put the blinds up</h2>
      <p className="text-white/70 mb-3 text-[15px] leading-snug">
        {fromSchedule
          ? "This is the next level on your schedule. It carries on from here."
          : "Double what they are now, unless you change it."}
      </p>
      <div className="mb-5 rounded-lg border border-white/[0.07] bg-black/45 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] px-3 py-2 flex items-center justify-between gap-2 text-sm font-bold">
        <span className="text-white/65">Now, level {blindLevel}</span>
        <span className="font-mono tabular-nums text-white/75">
          {formatMoney(smallBlind)} / {formatMoney(bigBlind)}
        </span>
      </div>

      <div className="space-y-5">
        <div className="flex gap-3">
          <div className="flex-1">
            <label htmlFor="config-sb" className={fieldLabel}>Small blind ({symbolHere()})</label>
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
            <label htmlFor="config-bb" className={fieldLabel}>Big blind ({symbolHere()})</label>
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
          <label htmlFor="config-timer" className={fieldLabel}>Minutes</label>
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
        className={`mt-6 w-full min-h-12 py-3 rounded-xl border-2 border-cyan-400/50 bg-[linear-gradient(180deg,rgba(232,201,143,0.2),rgba(232,201,143,0.06))] text-cyan-300 font-black text-base hover:shadow-[0_0_20px_rgba(232,201,143,0.3)] ${pressable}`}
      >
        Start level {blindLevel + 1}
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
        <h2 id="add-player-dialog-title" className="text-2xl font-black tracking-tight mb-1 pr-10">
          {guest ? "Add a guest" : "Add a player"}
        </h2>
        <p className="text-white/70 mb-4 text-[15px] leading-snug">
          {guest
            ? "Just for tonight. They play and settle up like anyone else, but don't count in the stats."
            : "They join the table now, with their buy-in."}
        </p>

        {guestsAvailable && (
          <div
            role="group"
            aria-label="Who are you adding?"
            className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-black/50 border border-white/[0.08] p-1 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)]"
          >
            {[
              { value: false, label: "Regular" },
              { value: true, label: "Guest" },
            ].map((o) => (
              <button
                type="button"
                key={o.label}
                onClick={() => onGuest(o.value)}
                aria-pressed={guest === o.value}
                className={`min-h-11 rounded-lg px-2 text-[15px] font-black transition-colors ${
                  guest === o.value
                    ? o.value
                      ? "bg-cyan-400/15 text-cyan-300 border border-cyan-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_2px_0_rgba(0,0,0,0.5)]"
                      : "bg-[#7DFF62]/15 text-[#7DFF62] border border-[#7DFF62]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_2px_0_rgba(0,0,0,0.5)]"
                    : "text-white/60 hover:text-white/80 border border-transparent"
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
              <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                {candidates.map((k) => {
                  const picked = name.trim().toLowerCase() === k.name.toLowerCase();
                  return (
                    <button
                      type="button"
                      key={k.name}
                      onClick={() => onName(k.name)}
                      aria-pressed={picked}
                      className={`inline-flex items-center min-h-11 gap-2 pl-1.5 pr-3 rounded-full border text-[15px] font-bold transition-colors ${
                        picked
                          ? "bg-[#7DFF62]/15 border-[#7DFF62]/60 text-[#7DFF62] shadow-[0_0_12px_rgba(57,255,20,0.25)]"
                          : "bg-black/40 border-white/10 text-white/70 hover:border-white/25 hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_2px_0_rgba(0,0,0,0.45)]"
                      }`}
                    >
                      <PlayerAvatar
                        name={k.name}
                        avatarUrl={k.avatar_url}
                        size={32}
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
                guest ? "focus:border-cyan-400 focus:ring-cyan-400" : "focus:border-[#7DFF62] focus:ring-[#7DFF62]"
              }`}
            />
          </div>

          <div>
            <label htmlFor="add-player-buyin" className={fieldLabel}>Buy-in ({symbolHere()})</label>
            <input
              id="add-player-buyin"
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              value={buyIn}
              onChange={(e) => onBuyIn(e.target.value)}
              placeholder="0"
              className={`${fieldInput} text-[#7DFF62] focus:border-[#7DFF62] focus:ring-[#7DFF62] tabular-nums`}
            />
            <MoneySlider
              label="Buy-in for the new player"
              value={typedNumber(buyIn) || 0}
              onChange={(v) => onBuyIn(v === 0 ? "" : String(v))}
            />
          </div>
        </div>

        <button
          type="submit"
          className={`mt-6 w-full min-h-12 py-3 rounded-xl border-2 font-black text-base ${pressable} ${
            guest
              ? "border-cyan-400/50 bg-[linear-gradient(180deg,rgba(232,201,143,0.2),rgba(232,201,143,0.06))] text-cyan-300 hover:shadow-[0_0_20px_rgba(232,201,143,0.3)]"
              : "border-[#7DFF62]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#7DFF62] hover:shadow-[0_0_20px_rgba(57,255,20,0.35)]"
          }`}
        >
          {guest ? "Add the guest" : "Add to the table"}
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
  results,
  onConfirm,
  onClose,
}: {
  playerCount: number;
  pot: number;
  results: { name: string; net: number }[];
  onConfirm: () => void;
  onClose: () => void;
}) {
  // Top and bottom are the two worth a last look before it's saved. Several can
  // share a place: two people who bust on their first buy-in are level.
  const nets = results.map((r) => r.net);
  const ends = [
    { one: "Winner", many: "Winners", net: Math.max(0, ...nets) },
    { one: "Biggest loser", many: "Biggest losers", net: Math.min(0, ...nets) },
  ]
    .map((e) => ({ ...e, names: results.filter((r) => Math.abs(r.net - e.net) < 0.005).map((r) => r.name) }))
    .filter((e) => Math.abs(e.net) >= 0.005);
  return (
    <LiveGameDialog titleId="end-game-confirm-title" onClose={onClose}>
      <div className="w-11 h-11 rounded-full bg-[#7DFF62]/10 border-2 border-[#7DFF62]/40 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] flex items-center justify-center mb-4">
        <CheckCircle size={20} className="text-[#7DFF62]" />
      </div>
      <h2 id="end-game-confirm-title" className="text-2xl font-black tracking-tight mb-1.5 pr-8">
        End the game?
      </h2>
      <p className="text-white/70 text-[15px] leading-snug mb-4">
        This saves the results and closes the table.
      </p>
      {ends.length === 2 && (
        <div className="grid grid-cols-2 gap-2 mb-2">
          {ends.map((e) => (
            <div key={e.one} className="min-w-0 rounded-xl bg-black/45 border border-white/[0.07] shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] px-3 py-2">
              <p className="text-xs font-bold text-white/60">{e.names.length > 1 ? e.many : e.one}</p>
              <p className="truncate text-base font-black">{e.names.length > 1 ? `${e.names.length} players` : e.names[0]}</p>
              <p className={`text-base font-black tabular-nums ${e.net > 0 ? "text-[#7DFF62]" : "text-red-400"}`}>
                {formatMoney(e.net, { signed: true })}
                {e.names.length > 1 && <span className="text-xs font-bold text-white/60"> each</span>}
              </p>
            </div>
          ))}
        </div>
      )}
      <div className="rounded-xl bg-black/45 border border-white/[0.07] shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] px-3 py-2.5 mb-6 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white/70">
          <span aria-hidden className="inline-block w-3 h-3 rounded-full border-2 border-dashed border-[#7DFF62]/70 bg-[#7DFF62]/20" />
          {playerCount} {playerCount === 1 ? "player" : "players"}, pot
        </span>
        <span className="text-lg font-black tabular-nums text-[#7DFF62] drop-shadow-[0_0_10px_rgba(57,255,20,0.35)]">
          {formatMoney(pot)}
        </span>
      </div>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 min-h-12 rounded-xl border border-white/10 bg-black/40 text-white/65 font-bold text-[15px] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_0_rgba(0,0,0,0.45)] hover:text-white hover:border-white/25 active:translate-y-px transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`flex-1 min-h-12 rounded-xl border-2 border-[#7DFF62]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#7DFF62] font-black text-[15px] hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] ${pressable}`}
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
      <h2 id="help-dialog-title" className="text-2xl font-black tracking-tight mb-4 flex items-center gap-3 pr-10">
        <Keyboard size={20} className="text-[#7DFF62]" /> Shortcuts
      </h2>
      <ul className="space-y-2 text-sm">
        {SHORTCUTS.map(([key, label]) => (
          <li
            key={key}
            className="flex items-center justify-between gap-4 rounded-lg border border-white/[0.07] bg-black/40 shadow-[inset_0_2px_5px_rgba(0,0,0,0.55)] pl-3 pr-2 py-2"
          >
            <span className="text-white/70">{label}</span>
            <kbd className="min-w-9 text-center font-mono text-sm font-bold tracking-wider px-2 py-0.5 rounded-md bg-[#14100c] border border-white/15 text-[#7DFF62] uppercase shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_2px_0_rgba(0,0,0,0.6)]">
              {key}
            </kbd>
          </li>
        ))}
      </ul>
    </LiveGameDialog>
  );
}
