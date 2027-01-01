// Per-player roster rendering for the live table — split out of
// LiveGameBoard.tsx (H5) because these are pure display pieces: given a
// player and a small bundle of already-existing handlers/derived values,
// they render one player's seat at the table. LiveGameBoard owns all the
// state these touch (players, inputDrafts, etc.).
//
// `PlayerTableRow` here is the tablet+ spreadsheet row (md:+). Phones get
// MobileRoster.tsx, which shares the look and the handlers defined here.
//
// Look: each player is a "seat" on the felt — a felt-tinted card with a
// coloured seat stripe down its left edge (green while playing, red once
// busted, grey once cashed out), money boxes sunk into the card like a chip
// tray, and the rebuy presets drawn as poker chips (dashed edge spots).
//
// DEAL ANIMATION: the `[DEAL_TARGET_ATTR]` wrapper in both layouts must
// keep `PlayerAvatar` as its FIRST child element — DealAnimation measures
// `wrapper.firstElementChild` to know where to fly each player's cards.

import { symbolHere } from "@/lib/groups/settings";
import { Plus, Skull, Undo2 } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoney } from "@/lib/money";
import type { PlayerState } from "./types";
import { rowStatus, type RowStatus } from "./rowStatus";
import { DEAL_TARGET_ATTR } from "@/lib/deal-animation";
import { useHat } from "@/lib/use-festive";

export type DraftField = "buyIn" | "foodSpend" | "cashOut";

/** Small tag next to a one-night guest's name (M1). */
export function GuestBadge() {
  return (
    <span
      title="One-night guest: counted in tonight's money, not in lifetime stats"
      className="shrink-0 rounded-full border border-cyan-400/50 bg-cyan-400/10 px-1.5 py-px text-xs font-bold text-cyan-300"
    >
      Guest
    </span>
  );
}

/** The handlers both row components call — all owned and defined by LiveGameBoard. */
export type PlayerRowHandlers = {
  displayMoney: (name: string, field: DraftField, numeric: number | null) => string;
  /** True while the host has the Cash Out box open and is still typing (BUG7). */
  isEditingCashOut: (name: string) => boolean;
  setPlayerInput: (name: string, field: DraftField, val: string) => void;
  clearDraft: (name: string, field: DraftField) => void;
  commitBuyInChange: (name: string) => void;
  commitCashOutChange: (name: string) => void;
  bustPlayer: (name: string) => void;
  rebuyPlayer: (name: string, amount: number) => void;
  undoBust: (name: string) => void;
};

/** Undo button colours: red only for a real bust; a normal cash-out stays neutral (BUG7). */
export const UNDO_TONE = {
  busted: "bg-red-500/10 hover:bg-red-500/20 active:bg-red-500/25 text-red-300 border-red-500/30",
  "cashed-out": "bg-white/5 hover:bg-white/10 active:bg-white/15 text-white/70 border-white/15",
  playing: "bg-white/5 text-white/70 border-white/15",
} as const;

/** Seat stripe colour down the left edge of a player's card/row. */
export const SEAT_STRIPE: Record<RowStatus, string> = {
  playing: "before:bg-[#7DFF62] before:shadow-[0_0_10px_rgba(57,255,20,0.7)]",
  busted: "before:bg-red-500/70",
  "cashed-out": "before:bg-white/25",
};

/** Same stripe, as an inset shadow — for the sticky table cell, where a pseudo element would fight `position: sticky`. */
const SEAT_INSET: Record<RowStatus, string> = {
  playing: "shadow-[inset_3px_0_0_rgba(57,255,20,0.75)]",
  busted: "shadow-[inset_3px_0_0_rgba(255,111,97,0.6)]",
  "cashed-out": "shadow-[inset_3px_0_0_rgba(255,255,255,0.2)]",
};

/** A money box sunk into the felt, like a slot in a chip tray. */
export const WELL =
  "w-full bg-black/55 border border-white/10 font-bold text-right tabular-nums focus:outline-none focus:ring-1 transition-all";

/** A rebuy preset drawn as a poker chip: dashed "edge spots" round a green face. */
export const CHIP_BTN =
  "inline-flex items-center justify-center gap-0.5 font-bold tabular-nums rounded-full border-2 border-[#7DFF62]/40 bg-[radial-gradient(circle_at_50%_35%,rgba(57,255,20,0.2),rgba(57,255,20,0.05)_70%)] text-[#7DFF62] hover:border-[#7DFF62]/80 hover:shadow-[0_0_14px_rgba(57,255,20,0.35)] active:translate-y-px transition-[border-color,box-shadow,transform]";

type RowProps = {
  player: PlayerState;
  rebuyPresets: number[];
  handlers: PlayerRowHandlers;
};

/** Tablet+ (md:) layout — one spreadsheet row per player. */
export function PlayerTableRow({ player: p, rebuyPresets, handlers }: RowProps) {
  const status = rowStatus(p, handlers.isEditingCashOut(p.name));
  const cashedOut = status !== "playing";
  const undoTone = UNDO_TONE[status];
  const birthday = useHat(p.name) === "birthday";
  const net = (p.cashOut ?? 0) - p.buyIn - p.foodSpend;
  return (
    <tr
      key={p.name}
      className={`group border-b border-white/[0.08] last:border-b-0 bg-[#070909]/78 transition-colors ${
        cashedOut ? "[&>td>*]:opacity-75" : "hover:bg-[#0c1114]/82"
      }`}
    >
      {/* Player — opaque felt-dark background because the cell is sticky */}
      <td
        className={`px-2.5 lg:px-3 2xl:px-4 py-3.5 sticky left-0 bg-[#070909] group-hover:bg-[#10161a] z-10 transition-colors ${birthday ? "shadow-[inset_4px_0_0_#E8C98F,inset_0_0_26px_rgba(255,210,63,0.22)]" : SEAT_INSET[status]}`}
      >
        {/* The avatar MUST stay this wrapper's first child (DealAnimation targets it). */}
        <div className="flex items-center gap-2.5 min-w-0" {...{ [DEAL_TARGET_ATTR]: p.name }}>
          <PlayerAvatar
            name={p.name}
            avatarUrl={p.avatar_url}
            size={52}
            className={`rounded-full border border-white/10 shrink-0 ring-2 ring-offset-2 ring-offset-[#070909] ${
              birthday ? "ring-[#E8C98F]/80" : cashedOut ? "ring-white/10" : "ring-[#7DFF62]/25"
            }`}
          />
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-lg font-bold truncate">{p.name}</span>
              {p.guest && <GuestBadge />}
            </div>
            {cashedOut && (
              <span
                className={`text-xs font-bold ${
                  status === "busted" ? "text-red-300" : "text-white/75"
                }`}
              >
                {status === "busted" ? "Busted" : "Cashed out"}
              </span>
            )}
          </div>
        </div>
      </td>

      {/* Buy-in */}
      <td className="px-1 lg:px-1.5 py-3.5">
        <div className="relative w-[4.5rem] lg:w-24 ml-auto">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/70 text-sm">
            {symbolHere()}
          </span>
          <input
            type="text"
            inputMode="decimal"
            pattern="[0-9]*[.,]?[0-9]*"
            aria-label={`Buy-in for ${p.name}`}
            value={handlers.displayMoney(p.name, "buyIn", p.buyIn)}
            onChange={(e) => handlers.setPlayerInput(p.name, "buyIn", e.target.value)}
            onBlur={() => { handlers.clearDraft(p.name, "buyIn"); handlers.commitBuyInChange(p.name); }}
            placeholder="0"
            className={`${WELL} rounded-lg py-1.5 pl-5 pr-2 text-base md:text-lg text-[#7DFF62] focus:border-[#7DFF62] focus:ring-[#7DFF62]`}
          />
        </div>
      </td>

      {/* Rebuy chips */}
      <td className="px-1 lg:px-1.5 py-3.5">
        {!cashedOut && (
          <div className="flex gap-1 lg:gap-1.5 justify-center">
            {rebuyPresets.map((amt) => (
              <button
                key={amt}
                onClick={() => handlers.rebuyPlayer(p.name, amt)}
                title={`Add ${symbolHere()}${amt} to buy-in`}
                className={`${CHIP_BTN} text-sm px-2 min-h-9 min-w-9`}
              >
                <Plus size={9} className="max-lg:hidden" />
                {formatMoney(amt, { short: true })}
              </button>
            ))}
          </div>
        )}
      </td>

      {/* Food */}
      <td className="px-1 lg:px-1.5 py-3.5">
        <div className="relative w-[4.5rem] lg:w-24 ml-auto">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/70 text-sm">
            {symbolHere()}
          </span>
          <input
            type="text"
            inputMode="decimal"
            pattern="[0-9]*[.,]?[0-9]*"
            aria-label={`Food for ${p.name}`}
            value={handlers.displayMoney(p.name, "foodSpend", p.foodSpend)}
            onChange={(e) => handlers.setPlayerInput(p.name, "foodSpend", e.target.value)}
            onBlur={() => handlers.clearDraft(p.name, "foodSpend")}
            placeholder="0"
            className={`${WELL} rounded-lg py-1.5 pl-5 pr-2 text-base md:text-lg text-yellow-400 focus:border-yellow-400 focus:ring-yellow-400`}
          />
        </div>
      </td>

      {/* Cash Out */}
      <td className="px-1 lg:px-1.5 py-3.5">
        <div className="relative w-20 lg:w-24 ml-auto">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/70 text-sm">
            {symbolHere()}
          </span>
          <input
            type="text"
            inputMode="decimal"
            pattern="[0-9]*[.,]?[0-9]*"
            aria-label={`Cash out for ${p.name}`}
            value={handlers.displayMoney(p.name, "cashOut", p.cashOut)}
            onChange={(e) => handlers.setPlayerInput(p.name, "cashOut", e.target.value)}
            onBlur={() => { handlers.clearDraft(p.name, "cashOut"); handlers.commitCashOutChange(p.name); }}
            placeholder="—"
            className={`${WELL} rounded-lg py-1.5 pl-5 pr-2 text-base md:text-lg text-white focus:border-red-400 focus:ring-red-400`}
          />
        </div>
      </td>

      {/* Net */}
      <td className="px-1 lg:px-1.5 py-3.5 text-right">
        {cashedOut ? (
          <span
            className={`text-lg font-bold tabular-nums whitespace-nowrap ${
              net >= 0 ? "text-[#7DFF62] drop-shadow-[0_0_8px_rgba(57,255,20,0.45)]" : "text-red-400"
            }`}
          >
            {formatMoney(net, { signed: true })}
          </span>
        ) : (
          <span className="text-sm text-white/60 tabular-nums whitespace-nowrap">{formatMoney(-p.buyIn)}</span>
        )}
      </td>

      {/* Action */}
      <td className="px-1 lg:px-1.5 py-3.5 pr-3 2xl:pr-4">
        <div className="flex justify-end">
          {cashedOut ? (
            <button
              onClick={() => handlers.undoBust(p.name)}
              title="Undo cash-out"
              className={`text-sm flex items-center gap-1 font-bold px-2.5 min-h-8 rounded-lg border transition-colors ${undoTone}`}
            >
              <Undo2 size={10} /> Undo
            </button>
          ) : (
            <button
              onClick={() => handlers.bustPlayer(p.name)}
              title={`Mark as busted (cash-out ${symbolHere()}0)`}
              className="text-sm flex items-center gap-1 bg-black/30 text-white/60 hover:bg-red-500/15 hover:text-red-400 hover:border-red-500/30 font-bold px-2.5 min-h-8 rounded-lg border border-white/10 transition-colors"
            >
              <Skull size={10} /> Bust
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
