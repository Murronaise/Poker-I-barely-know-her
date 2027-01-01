"use client";

import { symbolHere } from "@/lib/groups/settings";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { AlertTriangle, CheckCircle2, ChevronDown, Plus, RotateCcw, Trash2 } from "@/components/icons";
import ToolSheet, { DO_IT } from "@/app/games/[id]/_live/ToolSheet";
import ChipRows, { ChipSwatch } from "@/components/ChipRows";
import PlayerAvatar from "@/components/PlayerAvatar";
import {
  CHIP_COLOURS,
  DEFAULT_CHIP_SET,
  formatPence,
  cashOutFor,
  hasCounts,
  newDenomId,
  rememberChipSet,
  repriceCounts,
  stackPence,
  toPence,
  type ChipCountState,
  type ChipDenom,
} from "@/lib/chip-count";
import { playSound } from "@/lib/sound-pack";
import { formatMoney, formatMoneyPence, typedNumber } from "@/lib/money";

// Chip counter for cash-outs (host only), one player at a time. The parent turns
// each counted stack into that player's £ cash-out (see `onChange`), and the total
// is checked against the pot all the way through.

type CounterPlayer = {
  name: string;
  avatar_url?: string;
  buyIn: number;
  cashOut: number | null;
};

/** Pot vs cash-outs, in pence. Shared by the dialog and the End Game flag. */
export function chipBalance(players: CounterPlayer[]) {
  const potPence = players.reduce((s, p) => s + toPence(p.buyIn), 0);
  const cashedPence = players.reduce((s, p) => s + toPence(p.cashOut ?? 0), 0);
  const uncounted = players.filter((p) => p.cashOut === null).length;
  return { potPence, cashedPence, diffPence: cashedPence - potPence, uncounted };
}

/** Small banner above End Game once chips have been counted. */
export function ChipBalanceFlag({
  players,
  onOpen,
}: {
  players: CounterPlayer[];
  onOpen: () => void;
}) {
  const { diffPence, uncounted } = chipBalance(players);
  if (uncounted > 0) return null;
  const balanced = diffPence === 0;
  return (
    <button
      onClick={onOpen}
      className={`w-full rounded-xl border px-3 py-2 text-sm font-bold flex items-center justify-between gap-2 transition-colors shrink-0 ${
        balanced
          ? "border-[#7DFF62]/30 bg-[#7DFF62]/5 text-[#7DFF62] hover:bg-[#7DFF62]/10"
          : "border-red-500/50 bg-red-500/10 text-red-400 hover:bg-red-500/20 animate-pulse"
      }`}
      title="Open the chip counter"
    >
      <span className="flex items-center gap-1.5 text-sm">
        {balanced ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
        {balanced ? "Chips balance the pot" : diffPence > 0 ? "Chips over the pot" : "Chips short of the pot"}
      </span>
      {!balanced && (
        <span className="tabular-nums">
          {formatMoneyPence(diffPence, { signed: true })}
        </span>
      )}
    </button>
  );
}

/** Chip values editor. Edits apply to this game and are remembered. Shared with ChipsToHandOutSheet. */
export function ChipSetEditor({
  set,
  onChange,
}: {
  set: ChipDenom[];
  onChange: (next: ChipDenom[]) => void;
}) {
  // Raw text of the £ value fields while typing ("0." would otherwise vanish).
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const update = (id: string, patch: Partial<ChipDenom>) =>
    onChange(set.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const nextColour = () =>
    CHIP_COLOURS.find((c) => !set.some((d) => d.color === c.color)) ?? CHIP_COLOURS[0];

  return (
    <div className="rounded-2xl bg-black/30 border border-white/10 p-3 md:p-4 flex flex-col gap-2">
      {set.map((d) => (
        <div key={d.id} className="flex items-center gap-2">
          {/* The chip is the colour picker: a see-through menu lies over it. */}
          <span className="relative grid size-11 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/40 focus-within:border-[#7DFF62]">
            <ChipSwatch color={d.color} size={28} />
            <select
              aria-label={`Colour of the ${d.label} chip`}
              value={d.color}
              onChange={(e) => {
                const c = CHIP_COLOURS.find((x) => x.color === e.target.value);
                // Keep a custom name; follow the colour if the name was a colour.
                const wasColourName = CHIP_COLOURS.some((x) => x.label === d.label);
                update(d.id, { color: e.target.value, ...(c && wasColourName ? { label: c.label } : {}) });
              }}
              className="absolute inset-0 cursor-pointer text-base opacity-0"
            >
              {CHIP_COLOURS.map((c) => (
                <option key={c.color} value={c.color}>
                  {c.label}
                </option>
              ))}
              {!CHIP_COLOURS.some((c) => c.color === d.color) && <option value={d.color}>Custom</option>}
            </select>
          </span>
          <input
            aria-label="Chip name"
            value={d.label}
            onChange={(e) => update(d.id, { label: e.target.value })}
            className="min-h-11 min-w-0 flex-1 bg-black/40 border border-white/10 rounded-lg px-2 text-base font-bold sm:px-3 focus:outline-none focus:border-[#7DFF62]"
          />
          <div className="relative w-[4.75rem] shrink-0 sm:w-28">
            <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/55 text-sm pointer-events-none">{symbolHere()}</span>
            <input
              aria-label={`Value of one ${d.label} chip in pounds`}
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              value={drafts[d.id] ?? (d.pence / 100).toFixed(2)}
              onChange={(e) => {
                const raw = e.target.value;
                setDrafts((s) => ({ ...s, [d.id]: raw }));
                const n = typedNumber(raw);
                if (Number.isFinite(n) && n >= 0) update(d.id, { pence: toPence(n) });
              }}
              onBlur={() =>
                setDrafts((s) => {
                  const rest = { ...s };
                  delete rest[d.id];
                  return rest;
                })
              }
              className="min-h-11 w-full bg-black/40 border border-white/10 rounded-lg pl-5 pr-2 text-right text-base font-bold tabular-nums text-[#7DFF62] focus:outline-none focus:border-[#7DFF62]"
            />
          </div>
          <button
            onClick={() => onChange(set.filter((x) => x.id !== d.id))}
            disabled={set.length <= 1}
            className="-mr-1.5 inline-flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-20 disabled:hover:bg-transparent"
            aria-label={`Remove the ${d.label} chip`}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={() => {
            const c = nextColour();
            onChange([...set, { id: newDenomId(), label: c.label, color: c.color, pence: 100 }]);
          }}
          className="inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-lg bg-[#7DFF62]/10 hover:bg-[#7DFF62]/20 border border-[#7DFF62]/40 text-[#7DFF62] font-bold text-sm transition-colors"
        >
          <Plus size={16} aria-hidden="true" /> Add a chip
        </button>
        <button
          onClick={() => onChange(DEFAULT_CHIP_SET)}
          className="inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 font-bold text-sm transition-colors"
        >
          <RotateCcw size={15} aria-hidden="true" /> Start again
        </button>
        <span className="text-xs text-white/60 ml-auto hidden sm:inline">Remembered for your next game</span>
      </div>
    </div>
  );
}

export default function ChipCounter({
  players,
  chips,
  initialSet,
  onChange,
  onClose,
}: {
  players: CounterPlayer[];
  /** This game's saved chip state, or undefined before first use. */
  chips: ChipCountState | undefined;
  /** Chip set to start from when the game has none yet. */
  initialSet: ChipDenom[];
  /**
   * New chip state, plus the players whose cash-out it changes (their
   * counted total in £, or null when their counts were cleared).
   */
  onChange: (next: ChipCountState, cashOuts: Record<string, number | null>) => void;
  onClose: () => void;
}) {
  const state: ChipCountState = chips ?? { set: initialSet, counts: {} };
  const [picked, setPicked] = useState(() => (players.find((p) => p.cashOut === null) ?? players[0])?.name);
  const [showValues, setShowValues] = useState(false);
  const reduceMotion = !!useReducedMotion();

  const at = Math.max(0, players.findIndex((p) => p.name === picked));
  const player = players[at];
  // Round the table from here, to whoever still needs counting.
  const next = [...players.slice(at + 1), ...players.slice(0, at)].find((p) => p.cashOut === null);

  const { potPence, cashedPence, diffPence, uncounted } = chipBalance(players);
  const balanced = diffPence === 0 && uncounted === 0;
  // Chime once when the count first comes out right, not when it opens that way.
  const wasBalanced = useRef(balanced);
  useEffect(() => {
    if (balanced && !wasBalanced.current) playSound("balanced");
    wasBalanced.current = balanced;
  }, [balanced]);

  // Keep whoever's being counted in the middle of the row.
  const strip = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = strip.current;
    const seat = row?.children[at] as HTMLElement | undefined;
    if (row && seat)
      row.scrollTo({ left: seat.offsetLeft - (row.clientWidth - seat.offsetWidth) / 2, behavior: reduceMotion ? "auto" : "smooth" });
  }, [at, reduceMotion]);

  const setRow = (name: string, row: Record<string, number>) => {
    const counts = { ...state.counts, [name]: row };
    if (!hasCounts(row)) delete counts[name];
    onChange({ set: state.set, counts }, { [name]: cashOutFor(state.set, row) });
  };

  const setChipSet = (set: ChipDenom[]) => {
    rememberChipSet(set);
    const next = repriceCounts(state, set);
    onChange(next.state, next.cashOuts);
  };

  if (!player) return null;
  const row = state.counts[player.name] ?? {};
  const counted = hasCounts(row);
  const stack = stackPence(state.set, row);
  const net = stack - toPence(player.buyIn);
  const wrong = diffPence > 0 || (uncounted === 0 && diffPence < 0);
  const tone = balanced ? "text-[#7DFF62]" : wrong ? "text-red-400" : "text-cyan-300";

  return (
    <ToolSheet
      title="Count the chips"
      onClose={onClose}
      dock={
        <button type="button" onClick={() => (next ? setPicked(next.name) : onClose())} className={DO_IT}>
          {next ? `Next: ${next.name}` : "Done"}
        </button>
      }
    >
      <div role="status" className="flex items-baseline justify-between gap-3">
        <p className={`text-lg max-[359px]:text-base font-black leading-tight tabular-nums ${tone}`}>
          {balanced
            ? "It all adds up"
            : diffPence > 0
              ? `${formatPence(diffPence)} too much`
              : `${formatPence(-diffPence)} ${uncounted > 0 ? "still to count" : "missing"}`}
        </p>
        <p className="shrink-0 text-[13px] tabular-nums text-white/70">out of {formatPence(potPence)}</p>
      </div>
      <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/55 shadow-[inset_0_1px_3px_rgba(0,0,0,0.7)]">
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${balanced ? "bg-[#7DFF62]" : wrong ? "bg-red-400" : "bg-cyan-400"}`}
          style={{ width: `${potPence > 0 ? Math.min(100, (cashedPence / potPence) * 100) : 0}%` }}
        />
      </div>

      <ul
        ref={strip}
        aria-label="Whose chips"
        className="relative -mx-4 mt-2 flex gap-1 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {players.map((p) => {
          const on = p.name === player.name;
          const done = p.cashOut !== null;
          return (
            <li key={p.name} className="shrink-0">
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${p.name}, ${done ? "counted" : "not counted yet"}`}
                onClick={() => setPicked(p.name)}
                className="flex w-[4.25rem] flex-col items-center gap-1 rounded-xl py-1"
              >
                <span className="relative">
                  <PlayerAvatar
                    name={p.name}
                    avatarUrl={p.avatar_url}
                    size={44}
                    className={`rounded-full border border-white/10 ring-2 transition-shadow ${on ? "ring-[#7DFF62] shadow-[0_0_14px_rgba(57,255,20,0.45)]" : "ring-transparent"}`}
                  />
                  {done && (
                    <CheckCircle2 size={18} aria-hidden="true" className="absolute -bottom-1 -right-1 rounded-full bg-[#070909] text-[#7DFF62]" />
                  )}
                </span>
                <span className={`w-full truncate text-center text-xs font-bold ${on ? "text-white" : "text-white/65"}`}>{p.name}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mb-2 mt-1 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xl font-black leading-tight tracking-tight">{player.name}</p>
          <p className="text-[13px] tabular-nums text-white/70">
            {formatMoney(player.buyIn)} in
            {!counted && player.cashOut !== null && (player.cashOut === 0 ? ", bust" : `, ${formatMoney(player.cashOut)} out`)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-3xl font-black leading-none tabular-nums ${counted ? "text-white" : "text-white/30"}`}>{formatPence(stack)}</p>
          {counted && (
            <p className={`mt-1 text-sm font-black tabular-nums ${net >= 0 ? "text-[#7DFF62]" : "text-red-400"}`}>
              {formatMoneyPence(net, { signed: true })}
            </p>
          )}
        </div>
      </div>

      <ChipRows label={`${player.name}'s chips`} set={state.set} counts={row} onChange={(r) => setRow(player.name, r)} />

      <div className="mt-1 flex items-center justify-between gap-2 text-[13px] font-bold text-white/70">
        <button
          type="button"
          onClick={() => setShowValues((v) => !v)}
          aria-expanded={showValues}
          className="inline-flex min-h-11 items-center gap-1.5 hover:text-white"
        >
          Change what they&apos;re worth
          <ChevronDown size={15} aria-hidden="true" className={`transition-transform ${showValues ? "rotate-180" : ""}`} />
        </button>
        {counted && (
          <button type="button" onClick={() => setRow(player.name, {})} className="min-h-11 px-1 hover:text-red-400">
            Start again
          </button>
        )}
      </div>
      {showValues && <ChipSetEditor set={state.set} onChange={setChipSet} />}
    </ToolSheet>
  );
}
