// Per-player roster rendering for the live table — split out of
// LiveGameBoard.tsx (H5) because these are pure display pieces: given a
// player and a small bundle of already-existing handlers/derived values,
// they render one player's seat at the table. LiveGameBoard owns all the
// state these touch (players, inputDrafts, etc.) and still does the `.map()`
// over `players` itself inside its own memoized `mobileCards`/`tableBody` —
// this file only owns how one player's row looks and which props it needs.
//
// `MobilePlayerCard` is the phone layout (< md); `PlayerTableRow` is the
// tablet+ spreadsheet row (md:+).
//
// Look: each player is a "seat" on the felt — a felt-tinted card with a
// coloured seat stripe down its left edge (green while playing, red once
// busted, grey once cashed out), money boxes sunk into the card like a chip
// tray, and the rebuy presets drawn as poker chips (dashed edge spots).
//
// DEAL ANIMATION: the `[DEAL_TARGET_ATTR]` wrapper in both components must
// keep `PlayerAvatar` as its FIRST child element — DealAnimation measures
// `wrapper.firstElementChild` to know where to fly each player's cards.

import { Pizza, Plus, Skull, Undo2 } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoney } from "@/lib/money";
import type { PlayerState } from "./types";
import { rowStatus, type RowStatus } from "./rowStatus";
import { DEAL_TARGET_ATTR } from "@/lib/deal-animation";

type DraftField = "buyIn" | "foodSpend" | "cashOut";

/** Small tag next to a one-night guest's name (M1). */
export function GuestBadge() {
  return (
    <span
      title="One-night guest: counted in tonight's money, not in lifetime stats"
      className="shrink-0 rounded-full border border-dashed border-cyan-400/50 bg-cyan-400/10 px-1.5 py-px text-[10px] font-black uppercase tracking-widest text-cyan-300"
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
const UNDO_TONE = {
  busted: "bg-red-500/10 hover:bg-red-500/20 active:bg-red-500/25 text-red-400 border-red-500/30",
  "cashed-out": "bg-white/5 hover:bg-white/10 active:bg-white/15 text-white/70 border-white/15",
  playing: "bg-white/5 text-white/70 border-white/15",
} as const;

/** Seat stripe colour down the left edge of a player's card/row. */
const SEAT_STRIPE: Record<RowStatus, string> = {
  playing: "before:bg-[#39FF14] before:shadow-[0_0_10px_rgba(57,255,20,0.7)]",
  busted: "before:bg-red-500/70",
  "cashed-out": "before:bg-white/25",
};

/** Same stripe, as an inset shadow — for the sticky table cell, where a pseudo element would fight `position: sticky`. */
const SEAT_INSET: Record<RowStatus, string> = {
  playing: "shadow-[inset_3px_0_0_rgba(57,255,20,0.75)]",
  busted: "shadow-[inset_3px_0_0_rgba(239,68,68,0.6)]",
  "cashed-out": "shadow-[inset_3px_0_0_rgba(255,255,255,0.2)]",
};

/** A money box sunk into the felt, like a slot in a chip tray. */
const WELL =
  "w-full bg-black/55 border border-white/10 shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] font-bold text-right tabular-nums focus:outline-none focus:ring-1 transition-all";

/** A rebuy preset drawn as a poker chip: dashed "edge spots" round a green face. */
const CHIP_BTN =
  "inline-flex items-center justify-center gap-0.5 font-black tabular-nums rounded-full border-2 border-dashed border-[#39FF14]/40 bg-[radial-gradient(circle_at_50%_35%,rgba(57,255,20,0.2),rgba(57,255,20,0.05)_70%)] text-[#39FF14] shadow-[0_2px_0_rgba(0,0,0,0.45)] hover:border-[#39FF14]/80 hover:shadow-[0_0_14px_rgba(57,255,20,0.35)] active:translate-y-px transition-[border-color,box-shadow,transform]";

type RowProps = {
  player: PlayerState;
  rebuyPresets: number[];
  handlers: PlayerRowHandlers;
};

/** Phone layout (< md) — one card per player, stacked. */
export function MobilePlayerCard({ player: p, rebuyPresets, handlers }: RowProps) {
  const status = rowStatus(p, handlers.isEditingCashOut(p.name));
  const cashedOut = status !== "playing";
  const undoTone = UNDO_TONE[status];
  const net = (p.cashOut ?? 0) - p.buyIn - p.foodSpend;

  // E9: a settled player shrinks to one compact row (avatar, name, net)
  // instead of the full buy-in/food/cash-out/rebuy card — on a long
  // roster that's most of the list by the end of the night, and none of
  // it is still actionable except Undo.
  if (cashedOut) {
    return (
      <div
        key={p.name}
        className={`relative overflow-hidden rounded-xl border border-white/[0.06] bg-black/40 pl-4 pr-2 py-2 flex items-center gap-2.5 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full ${SEAT_STRIPE[status]}`}
      >
        <PlayerAvatar
          name={p.name}
          avatarUrl={p.avatar_url}
          size={28}
          className="rounded-full border border-white/10 shrink-0 opacity-70 grayscale-[40%]"
        />
        <span className="text-sm font-bold truncate text-white/65">{p.name}</span>
        {p.guest && <GuestBadge />}
        <span
          className={`shrink-0 text-[10px] font-black uppercase tracking-widest ${
            status === "busted" ? "text-red-400/70" : "text-white/35"
          }`}
        >
          {status === "busted" ? "Bust" : "Out"}
        </span>
        <span className="flex-1" />
        <span
          className={`text-sm font-black tabular-nums shrink-0 ${
            net >= 0 ? "text-[#39FF14]" : "text-red-400"
          }`}
        >
          {formatMoney(net, { signed: true })}
        </span>
        <button
          onClick={() => handlers.undoBust(p.name)}
          title="Undo cash-out"
          aria-label={`Undo ${p.name}'s cash-out`}
          className={`inline-flex items-center justify-center min-h-9 min-w-9 rounded-lg border transition-colors shrink-0 ${undoTone}`}
        >
          <Undo2 size={13} />
        </button>
      </div>
    );
  }

  return (
    <div
      key={p.name}
      className={`relative overflow-hidden rounded-2xl border border-[#39FF14]/15 bg-[linear-gradient(160deg,rgba(22,101,52,0.24),rgba(0,0,0,0.4)_65%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_24px_rgba(0,0,0,0.35)] pl-4 pr-3 py-3 flex flex-col gap-3 transition-colors before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-r-full ${SEAT_STRIPE[status]}`}
    >
      {/* Header — avatar + name + bust. The avatar MUST stay this wrapper's
          first child (DealAnimation targets it). */}
      <div className="flex items-center gap-3" {...{ [DEAL_TARGET_ATTR]: p.name }}>
        <PlayerAvatar
          name={p.name}
          avatarUrl={p.avatar_url}
          size={44}
          className="rounded-full border border-white/10 shrink-0 ring-2 ring-[#39FF14]/25 ring-offset-2 ring-offset-[#0a140e]"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-base font-bold truncate">{p.name}</span>
            {p.guest && <GuestBadge />}
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#39FF14]/80 tabular-nums">
            <span
              aria-hidden
              className="inline-block w-2.5 h-2.5 rounded-full border border-dashed border-[#39FF14]/70 bg-[#39FF14]/20"
            />
            {formatMoney(p.buyIn)} in
          </span>
        </div>
        <button
          onClick={() => handlers.bustPlayer(p.name)}
          title="Mark as busted (cash-out £0)"
          className="inline-flex items-center gap-1 px-4 min-h-11 min-w-11 rounded-xl bg-black/30 hover:bg-red-500/15 active:bg-red-500/25 hover:text-red-400 hover:border-red-500/30 text-white/60 font-bold text-xs uppercase tracking-widest border border-white/10 transition-colors shrink-0"
        >
          <Skull size={14} /> Bust
        </button>
      </div>

      {/* Money inputs — 3 columns so they line up vertically */}
      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold tracking-widest uppercase text-white/50">Buy-in</span>
          <div className="relative">
            <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm pointer-events-none">£</span>
            <input
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              aria-label={`Buy-in for ${p.name}`}
              value={handlers.displayMoney(p.name, "buyIn", p.buyIn)}
              onChange={(e) => handlers.setPlayerInput(p.name, "buyIn", e.target.value)}
              onBlur={() => { handlers.clearDraft(p.name, "buyIn"); handlers.commitBuyInChange(p.name); }}
              placeholder="0"
              className={`${WELL} rounded-lg min-h-11 py-2 pl-5 pr-2 text-base text-[#39FF14] focus:border-[#39FF14] focus:ring-[#39FF14]`}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-widest uppercase text-white/50">
            <Pizza size={10} className="text-yellow-400/70" /> Food
          </span>
          <div className="relative">
            <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm pointer-events-none">£</span>
            <input
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              aria-label={`Food for ${p.name}`}
              value={handlers.displayMoney(p.name, "foodSpend", p.foodSpend)}
              onChange={(e) => handlers.setPlayerInput(p.name, "foodSpend", e.target.value)}
              onBlur={() => handlers.clearDraft(p.name, "foodSpend")}
              placeholder="0"
              className={`${WELL} rounded-lg min-h-11 py-2 pl-5 pr-2 text-base text-yellow-400 focus:border-yellow-400 focus:ring-yellow-400`}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold tracking-widest uppercase text-white/50">Cash Out</span>
          <div className="relative">
            <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm pointer-events-none">£</span>
            <input
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              aria-label={`Cash out for ${p.name}`}
              value={handlers.displayMoney(p.name, "cashOut", p.cashOut)}
              onChange={(e) => handlers.setPlayerInput(p.name, "cashOut", e.target.value)}
              onBlur={() => { handlers.clearDraft(p.name, "cashOut"); handlers.commitCashOutChange(p.name); }}
              placeholder="—"
              className={`${WELL} rounded-lg min-h-11 py-2 pl-5 pr-2 text-base text-white focus:border-red-400 focus:ring-red-400`}
            />
          </div>
        </div>
      </div>

      {/* Rebuy chips + running net */}
      {/* Wraps on narrow phones (≤ ~380px) so the running net drops to its own line instead of pushing the last preset off the card. */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 pt-2.5 border-t border-dashed border-white/10">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-bold tracking-widest uppercase text-white/50 mr-1">Rebuy</span>
          {rebuyPresets.map((amt) => (
            <button
              key={amt}
              onClick={() => handlers.rebuyPlayer(p.name, amt)}
              title={`Add £${amt} to buy-in`}
              className={`${CHIP_BTN} text-sm px-2.5 sm:px-3 min-h-11 min-w-11`}
            >
              <Plus size={11} />
              {formatMoney(amt)}
            </button>
          ))}
        </div>
        <span className="flex flex-col items-end shrink-0 ml-auto leading-none">
          <span className="text-[10px] font-bold uppercase tracking-widest text-white/35 mb-1">Net</span>
          <span className="text-lg font-black tabular-nums text-white/55">{formatMoney(-p.buyIn)}</span>
        </span>
      </div>
    </div>
  );
}

/** Tablet+ (md:) layout — one spreadsheet row per player. */
export function PlayerTableRow({ player: p, rebuyPresets, handlers }: RowProps) {
  const status = rowStatus(p, handlers.isEditingCashOut(p.name));
  const cashedOut = status !== "playing";
  const undoTone = UNDO_TONE[status];
  const net = (p.cashOut ?? 0) - p.buyIn - p.foodSpend;
  return (
    <tr
      key={p.name}
      className={`group border-b border-dashed border-white/[0.07] last:border-b-0 transition-colors ${
        cashedOut ? "opacity-60 bg-black/25" : "hover:bg-[#39FF14]/[0.03]"
      }`}
    >
      {/* Player — opaque felt-dark background because the cell is sticky */}
      <td
        className={`px-3 md:px-4 py-3.5 sticky left-0 bg-[#0b1510] group-hover:bg-[#102018] z-10 transition-colors ${SEAT_INSET[status]}`}
      >
        {/* The avatar MUST stay this wrapper's first child (DealAnimation targets it). */}
        <div className="flex items-center gap-3 min-w-0" {...{ [DEAL_TARGET_ATTR]: p.name }}>
          <PlayerAvatar
            name={p.name}
            avatarUrl={p.avatar_url}
            size={52}
            className={`rounded-full border border-white/10 shrink-0 ring-2 ring-offset-2 ring-offset-[#0b1510] ${
              cashedOut ? "ring-white/10" : "ring-[#39FF14]/25"
            }`}
          />
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-lg font-bold truncate">{p.name}</span>
              {p.guest && <GuestBadge />}
            </div>
            {cashedOut && (
              <span
                className={`text-[10px] font-black uppercase tracking-widest ${
                  status === "busted" ? "text-red-400/80" : "text-white/40"
                }`}
              >
                {status === "busted" ? "Busted" : "Cashed out"}
              </span>
            )}
          </div>
        </div>
      </td>

      {/* Buy-in */}
      <td className="px-2 py-3.5">
        <div className="relative w-28 ml-auto">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm">
            £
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
            className={`${WELL} rounded-lg py-1.5 pl-5 pr-2 text-base md:text-lg text-[#39FF14] focus:border-[#39FF14] focus:ring-[#39FF14]`}
          />
        </div>
      </td>

      {/* Rebuy chips */}
      <td className="px-2 py-3.5">
        {!cashedOut && (
          <div className="flex gap-1.5 justify-center">
            {rebuyPresets.map((amt) => (
              <button
                key={amt}
                onClick={() => handlers.rebuyPlayer(p.name, amt)}
                title={`Add £${amt} to buy-in`}
                className={`${CHIP_BTN} text-sm px-2.5 min-h-9 min-w-9`}
              >
                <Plus size={9} />
                {formatMoney(amt)}
              </button>
            ))}
          </div>
        )}
      </td>

      {/* Food */}
      <td className="px-2 py-3.5">
        <div className="relative w-28 ml-auto">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm">
            £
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
      <td className="px-2 py-3.5">
        <div className="relative w-28 ml-auto">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm">
            £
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
      <td className="px-2 py-3.5 text-right">
        {cashedOut ? (
          <span
            className={`text-lg font-black tabular-nums ${
              net >= 0 ? "text-[#39FF14] drop-shadow-[0_0_8px_rgba(57,255,20,0.45)]" : "text-red-400"
            }`}
          >
            {formatMoney(net, { signed: true })}
          </span>
        ) : (
          <span className="text-sm font-mono text-white/50 tabular-nums">{formatMoney(-p.buyIn)}</span>
        )}
      </td>

      {/* Action */}
      <td className="px-2 py-3.5 pr-3 md:pr-4">
        <div className="flex justify-end">
          {cashedOut ? (
            <button
              onClick={() => handlers.undoBust(p.name)}
              title="Undo cash-out"
              className={`text-xs flex items-center gap-1 font-bold px-2.5 min-h-8 rounded-lg uppercase tracking-wider border transition-colors ${undoTone}`}
            >
              <Undo2 size={10} /> Undo
            </button>
          ) : (
            <button
              onClick={() => handlers.bustPlayer(p.name)}
              title="Mark as busted (cash-out £0)"
              className="text-xs flex items-center gap-1 bg-black/30 text-white/60 hover:bg-red-500/15 hover:text-red-400 hover:border-red-500/30 font-bold px-2.5 min-h-8 rounded-lg uppercase tracking-wider border border-white/10 transition-colors"
            >
              <Skull size={10} /> Bust
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
