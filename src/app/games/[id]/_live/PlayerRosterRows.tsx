// Per-player roster rendering for the live table — split out of
// LiveGameBoard.tsx (H5) because these are pure display pieces: given a
// player and a small bundle of already-existing handlers/derived values,
// they render the same JSX LiveGameBoard used to build inline inside its
// `mobileCards` / `tableBody` useMemo blocks. No behavior changed — every
// className, label and handler call here is copied verbatim from the
// component that used to own it; only the closures became explicit props.
//
// `MobilePlayerCard` is the phone layout (< md); `PlayerTableRow` is the
// tablet+ spreadsheet row (md:+). LiveGameBoard still owns all the state
// these touch (players, inputDrafts, etc.) and still does the `.map()` over
// `players` itself inside its own memoized `mobileCards`/`tableBody` — this
// file only owns how one player's row looks and which props it needs.

import { Pizza, Plus, Skull, Undo2 } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoney } from "@/lib/money";
import type { PlayerState } from "./types";
import { rowStatus } from "./rowStatus";
import { DEAL_TARGET_ATTR } from "@/lib/deal-animation";

type DraftField = "buyIn" | "foodSpend" | "cashOut";

/** Small tag next to a one-night guest's name (M1). */
export function GuestBadge() {
  return (
    <span
      title="One-night guest: counted in tonight's money, not in lifetime stats"
      className="shrink-0 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-px text-[10px] font-black uppercase tracking-widest text-cyan-300"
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
        className="rounded-lg border border-white/5 bg-black/30 opacity-75 px-3 py-2 flex items-center gap-2.5"
      >
        <PlayerAvatar
          name={p.name}
          avatarUrl={p.avatar_url}
          size={28}
          className="rounded-full border border-white/10 shrink-0"
        />
        <span className="text-sm font-bold truncate">{p.name}</span>
        {p.guest && <GuestBadge />}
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
      className="rounded-xl border p-3 flex flex-col gap-3 transition-colors bg-white/[0.03] border-white/10"
    >
      {/* Header — avatar + name + bust */}
      <div className="flex items-center gap-3" {...{ [DEAL_TARGET_ATTR]: p.name }}>
        <PlayerAvatar
          name={p.name}
          avatarUrl={p.avatar_url}
          size={44}
          className="rounded-full border border-white/10 shrink-0"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-base font-bold truncate">{p.name}</span>
            {p.guest && <GuestBadge />}
          </div>
          <span className="text-xs text-[#39FF14]/70 tabular-nums">
            {formatMoney(p.buyIn)} in
          </span>
        </div>
        <button
          onClick={() => handlers.bustPlayer(p.name)}
          title="Mark as busted (cash-out £0)"
          className="inline-flex items-center gap-1 px-4 min-h-11 min-w-11 rounded-xl bg-white/5 hover:bg-red-500/15 active:bg-red-500/25 hover:text-red-400 hover:border-red-500/30 text-white/60 font-bold text-xs uppercase tracking-widest border border-white/10 transition-colors shrink-0"
        >
          <Skull size={14} /> Bust
        </button>
      </div>

      {/* Money inputs — 3 columns so they line up vertically */}
      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold tracking-widest uppercase text-white/50">Buy-in</span>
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
              className="w-full bg-black/40 border border-white/10 rounded-md min-h-11 py-2 pl-5 pr-2 font-bold text-base text-[#39FF14] focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all text-right tabular-nums"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <span className="inline-flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-white/50">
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
              className="w-full bg-black/40 border border-white/10 rounded-md min-h-11 py-2 pl-5 pr-2 font-bold text-base text-yellow-400 focus:outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 transition-all text-right tabular-nums"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold tracking-widest uppercase text-white/50">Cash Out</span>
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
              className="w-full bg-black/40 border border-white/10 rounded-md min-h-11 py-2 pl-5 pr-2 font-bold text-base text-white focus:outline-none focus:border-red-400 focus:ring-1 focus:ring-red-400 transition-all text-right tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Rebuy presets + running net */}
      {/* Wraps on narrow phones (≤ ~380px) so the running net drops to its own line instead of pushing the last preset off the card. */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 pt-1 border-t border-white/5">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="text-xs font-bold tracking-widest uppercase text-white/50 mr-1">Rebuy</span>
          {rebuyPresets.map((amt) => (
            <button
              key={amt}
              onClick={() => handlers.rebuyPlayer(p.name, amt)}
              title={`Add £${amt} to buy-in`}
              className="inline-flex items-center justify-center gap-0.5 text-sm font-bold tracking-wider uppercase px-2 sm:px-3 min-h-11 min-w-11 rounded-xl bg-[#39FF14]/5 hover:bg-[#39FF14]/15 active:bg-[#39FF14]/25 border border-[#39FF14]/20 hover:border-[#39FF14]/50 text-[#39FF14] transition-colors"
            >
              <Plus size={11} />
              {formatMoney(amt)}
            </button>
          ))}
        </div>
        <span className="text-lg font-black tabular-nums shrink-0 ml-auto text-white/50">
          {formatMoney(-p.buyIn)}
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
      className={`group border-b border-white/5 last:border-b-0 transition-colors ${
        cashedOut ? "opacity-60 bg-black/20" : "hover:bg-white/[0.03]"
      }`}
    >
      {/* Player */}
      <td className="px-3 md:px-4 py-4 sticky left-0 bg-[#0E1117] group-hover:bg-[#161a22] z-10">
        <div className="flex items-center gap-2.5 min-w-0" {...{ [DEAL_TARGET_ATTR]: p.name }}>
          <PlayerAvatar
            name={p.name}
            avatarUrl={p.avatar_url}
            size={52}
            className="rounded-full border border-white/10 shrink-0"
          />
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-lg font-bold truncate">{p.name}</span>
            {p.guest && <GuestBadge />}
          </div>
        </div>
      </td>

      {/* Buy-in */}
      <td className="px-2 py-4">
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
            className="w-full bg-black/40 border border-white/10 rounded-md py-1 pl-5 pr-2 font-bold text-base md:text-lg text-[#39FF14] focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all text-right tabular-nums"
          />
        </div>
      </td>

      {/* Rebuy chips */}
      <td className="px-2 py-4">
        {!cashedOut && (
          <div className="flex gap-1 justify-center">
            {rebuyPresets.map((amt) => (
              <button
                key={amt}
                onClick={() => handlers.rebuyPlayer(p.name, amt)}
                title={`Add £${amt} to buy-in`}
                className="text-sm font-bold tracking-wider uppercase px-2 py-1 rounded-xl bg-[#39FF14]/5 hover:bg-[#39FF14]/15 border border-[#39FF14]/20 hover:border-[#39FF14]/50 text-[#39FF14] transition-colors flex items-center gap-0.5"
              >
                <Plus size={9} />
                {formatMoney(amt)}
              </button>
            ))}
          </div>
        )}
      </td>

      {/* Food */}
      <td className="px-2 py-4">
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
            className="w-full bg-black/40 border border-white/10 rounded-md py-1 pl-5 pr-2 font-bold text-base md:text-lg text-yellow-400 focus:outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 transition-all text-right tabular-nums"
          />
        </div>
      </td>

      {/* Cash Out */}
      <td className="px-2 py-4">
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
            className="w-full bg-black/40 border border-white/10 rounded-md py-1 pl-5 pr-2 font-bold text-base md:text-lg text-white focus:outline-none focus:border-red-400 focus:ring-1 focus:ring-red-400 transition-all text-right tabular-nums"
          />
        </div>
      </td>

      {/* Net */}
      <td className="px-2 py-4 text-right">
        {cashedOut ? (
          <span
            className={`text-lg font-black tabular-nums ${
              net >= 0 ? "text-[#39FF14]" : "text-red-400"
            }`}
          >
            {formatMoney(net, { signed: true })}
          </span>
        ) : (
          <span className="text-sm font-mono text-white/50 tabular-nums">{formatMoney(-p.buyIn)}</span>
        )}
      </td>

      {/* Action */}
      <td className="px-2 py-4 pr-3 md:pr-4">
        <div className="flex justify-end">
          {cashedOut ? (
            <button
              onClick={() => handlers.undoBust(p.name)}
              title="Undo cash-out"
              className={`text-xs flex items-center gap-1 font-bold px-2 py-1 rounded-xl uppercase tracking-wider border ${undoTone}`}
            >
              <Undo2 size={10} /> Undo
            </button>
          ) : (
            <button
              onClick={() => handlers.bustPlayer(p.name)}
              title="Mark as busted (cash-out £0)"
              className="text-xs flex items-center gap-1 bg-white/5 text-white/60 hover:bg-red-500/15 hover:text-red-400 hover:border-red-500/30 font-bold px-2 py-1 rounded-xl uppercase tracking-wider border border-white/10 transition-colors"
            >
              <Skull size={10} /> Bust
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
