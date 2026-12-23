"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Coins, Minus, Plus, RotateCcw, Settings2, Trash2, X } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import {
  CHIP_COLOURS,
  DEFAULT_CHIP_SET,
  formatPence,
  hasCounts,
  newDenomId,
  hasRememberedChipSet,
  rememberChipSet,
  stackPence,
  toPence,
  type ChipCountState,
  type ChipDenom,
} from "@/lib/chip-count";
import { playSound } from "@/lib/sound-pack";
import { formatMoney, formatMoneyPence } from "@/lib/money";

// Chip counter for cash-outs (host only). Per player, the host enters chips
// by colour; the parent turns each counted stack into that player's £
// cash-out (see `onChange`). A running total of all cash-outs is shown
// against the pot so a miscount is obvious before End Game.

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

export function ChipSwatch({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-block rounded-full shrink-0 border-2 border-dashed border-white/60 shadow-[0_0_0_2px_rgba(0,0,0,0.5)]"
      style={{ width: size, height: size, backgroundColor: color }}
    />
  );
}

/** Pot vs counted, with the difference flagged. */
function BalanceBar({ players }: { players: CounterPlayer[] }) {
  const { potPence, cashedPence, diffPence, uncounted } = chipBalance(players);
  const balanced = diffPence === 0 && uncounted === 0;
  // Chime once when the count first comes out right (not on every render,
  // and not when the counter opens already balanced).
  const wasBalanced = useRef(balanced);
  useEffect(() => {
    if (balanced && !wasBalanced.current) playSound("balanced");
    wasBalanced.current = balanced;
  }, [balanced]);
  const tone = balanced
    ? "border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14]"
    : uncounted > 0
      ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-300"
      : "border-red-500/60 bg-red-500/10 text-red-400";
  return (
    // Phones: the difference gets a line of its own, so the amount never breaks in two.
    <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
      <div className="rounded-2xl bg-white/5 border border-white/10 px-3 py-2 md:px-4 md:py-3">
        <p className="text-xs font-bold tracking-widest uppercase text-white/55">Buy-ins</p>
        <p className="text-xl md:text-3xl font-black tabular-nums text-[#39FF14]">{formatPence(potPence)}</p>
      </div>
      <div className="rounded-2xl bg-white/5 border border-white/10 px-3 py-2 md:px-4 md:py-3">
        <p className="text-xs font-bold tracking-widest uppercase text-white/55">Counted</p>
        <p className="text-xl md:text-3xl font-black tabular-nums">{formatPence(cashedPence)}</p>
      </div>
      <div className={`col-span-2 md:col-span-1 flex items-center justify-between gap-2 md:block rounded-2xl border px-3 py-2 md:px-4 md:py-3 ${tone}`} role="status" aria-live="polite">
        <p className="text-xs font-bold tracking-widest uppercase opacity-80 flex items-center gap-1">
          {balanced ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
          {balanced ? "Balanced" : uncounted > 0 ? `${uncounted} to count` : diffPence > 0 ? "Over" : "Short"}
        </p>
        <p className="text-xl md:text-3xl font-black tabular-nums whitespace-nowrap">
          {formatMoneyPence(diffPence, { signed: true })}
        </p>
      </div>
    </div>
  );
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
          ? "border-[#39FF14]/30 bg-[#39FF14]/5 text-[#39FF14] hover:bg-[#39FF14]/10"
          : "border-red-500/50 bg-red-500/10 text-red-400 hover:bg-red-500/20 animate-pulse"
      }`}
      title="Open the chip counter"
    >
      <span className="flex items-center gap-1.5 uppercase tracking-widest text-xs">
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

/** Chip values editor. Edits apply to this game and are remembered. */
function ChipSetEditor({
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
        <div key={d.id} className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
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
            className="bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-sm font-bold focus:outline-none focus:border-[#39FF14]"
          >
            {CHIP_COLOURS.map((c) => (
              <option key={c.color} value={c.color}>
                {c.label}
              </option>
            ))}
            {!CHIP_COLOURS.some((c) => c.color === d.color) && <option value={d.color}>Custom</option>}
          </select>
          <input
            aria-label="Chip name"
            value={d.label}
            onChange={(e) => update(d.id, { label: e.target.value })}
            className="flex-1 min-w-[90px] bg-black/40 border border-white/10 rounded-lg px-3 py-2 font-bold focus:outline-none focus:border-[#39FF14]"
          />
          <div className="relative w-28">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-bold text-white/55 text-sm pointer-events-none">£</span>
            <input
              aria-label={`Value of one ${d.label} chip in pounds`}
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.,]?[0-9]*"
              value={drafts[d.id] ?? (d.pence / 100).toFixed(2)}
              onChange={(e) => {
                const raw = e.target.value;
                setDrafts((s) => ({ ...s, [d.id]: raw }));
                const n = parseFloat(raw.replace(",", "."));
                if (Number.isFinite(n) && n >= 0) update(d.id, { pence: toPence(n) });
              }}
              onBlur={() =>
                setDrafts((s) => {
                  const rest = { ...s };
                  delete rest[d.id];
                  return rest;
                })
              }
              className="w-full bg-black/40 border border-white/10 rounded-lg py-2 pl-6 pr-2 text-right font-bold tabular-nums text-[#39FF14] focus:outline-none focus:border-[#39FF14]"
            />
          </div>
          <button
            onClick={() => onChange(set.filter((x) => x.id !== d.id))}
            disabled={set.length <= 1}
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-white/55 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-20 disabled:hover:bg-transparent transition-colors"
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
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#39FF14]/5 hover:bg-[#39FF14]/15 border border-[#39FF14]/20 text-[#39FF14] font-bold text-xs uppercase tracking-widest transition-colors"
        >
          <Plus size={12} /> Add chip
        </button>
        <button
          onClick={() => onChange(DEFAULT_CHIP_SET)}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 font-bold text-xs uppercase tracking-widest transition-colors"
        >
          <RotateCcw size={12} /> Defaults
        </button>
        <span className="text-xs text-white/60 ml-auto hidden sm:inline">Remembered for your next game</span>
      </div>
    </div>
  );
}

/** Tap-to-count stepper for one chip denomination. Shared with the player-side
 * chip-count request sheet (ChipRequestSheet.tsx) and the host's independent
 * recount review of a request (ChipRequestReviewSheet.tsx) — same control,
 * same feel, wherever chips get counted. */
export function CountInput({
  denom,
  value,
  onChange,
}: {
  denom: ChipDenom;
  value: number | undefined;
  onChange: (n: number | undefined) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-1 min-w-[92px]">
      <span className="flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-white/55 whitespace-nowrap">
        <ChipSwatch color={denom.color} size={12} /> {denom.label}
      </span>
      <div className="flex items-center">
        <button
          tabIndex={-1}
          onClick={() => {
            playSound("count", { gain: 0.7 });
            onChange(value && value > 1 ? value - 1 : undefined);
          }}
          className="w-7 h-10 inline-flex items-center justify-center rounded-l-lg bg-white/5 border border-white/10 text-white/60 hover:text-white"
          aria-label={`One fewer ${denom.label}`}
        >
          <Minus size={12} />
        </button>
        <input
          aria-label={`${denom.label} chips`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={value === undefined ? "" : String(value)}
          placeholder="0"
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            onChange(digits === "" ? undefined : Math.min(99_999, parseInt(digits, 10)));
          }}
          onFocus={(e) => e.target.select()}
          className="w-12 h-10 bg-black/40 border-y border-white/10 text-center text-lg font-black tabular-nums focus:outline-none focus:bg-black/60 focus:border-[#39FF14]"
        />
        <button
          tabIndex={-1}
          onClick={() => {
            playSound("count");
            onChange((value ?? 0) + 1);
          }}
          className="w-7 h-10 inline-flex items-center justify-center rounded-r-lg bg-white/5 border border-white/10 text-white/60 hover:text-white"
          aria-label={`One more ${denom.label}`}
        >
          <Plus size={12} />
        </button>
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
  // Chip values only need setting once; after that it opens on the players.
  const [editingSet, setEditingSet] = useState(() => !chips && !hasRememberedChipSet());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const cashOutFor = (set: ChipDenom[], row: Record<string, number> | undefined) =>
    hasCounts(row) ? stackPence(set, row) / 100 : null;

  const setCount = (name: string, id: string, n: number | undefined) => {
    const row = { ...(state.counts[name] ?? {}) };
    if (n === undefined) delete row[id];
    else row[id] = n;
    const counts = { ...state.counts, [name]: row };
    if (!hasCounts(row)) delete counts[name];
    onChange({ set: state.set, counts }, { [name]: cashOutFor(state.set, row) });
  };

  const setChipSet = (set: ChipDenom[]) => {
    rememberChipSet(set);
    // Counts for a removed chip go with it; everyone counted is re-priced.
    const ids = new Set(set.map((d) => d.id));
    const counts: ChipCountState["counts"] = {};
    const cashOuts: Record<string, number | null> = {};
    for (const [name, row] of Object.entries(state.counts)) {
      const kept = Object.fromEntries(Object.entries(row).filter(([id]) => ids.has(id)));
      if (hasCounts(kept)) counts[name] = kept;
      cashOuts[name] = cashOutFor(set, kept);
    }
    onChange({ set, counts }, cashOuts);
  };

  const clearPlayer = (name: string) => {
    const counts = { ...state.counts };
    delete counts[name];
    onChange({ set: state.set, counts }, { [name]: null });
  };

  // On <body>, or the live table's own layer puts the title and Close button
  // under the app's header.
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chip-counter-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 bg-black/85 backdrop-blur-md z-[100] flex items-start md:items-center justify-center p-3 md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, y: 10 }}
        animate={{ scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#0E1117] border border-white/10 rounded-3xl w-full max-w-6xl max-h-full flex flex-col shadow-[0_0_60px_rgba(0,0,0,0.6)] text-[#FAFAFA]"
      >
        <div className="px-4 md:px-6 pt-4 md:pt-6 pb-3 flex flex-col gap-3 border-b border-white/10 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="chip-counter-title"
              className="text-xl md:text-4xl font-black tracking-tight uppercase whitespace-nowrap flex items-center gap-2 md:gap-3"
            >
              <Coins className="text-[#39FF14] w-5 h-5 md:w-[30px] md:h-[30px]" aria-hidden="true" /> Chip Count
            </h2>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setEditingSet((v) => !v)}
                aria-pressed={editingSet}
                className={`inline-flex items-center gap-1.5 px-3 min-h-10 rounded-xl border font-bold text-xs md:text-sm uppercase tracking-wide md:tracking-widest whitespace-nowrap transition-colors ${
                  editingSet
                    ? "bg-[#39FF14]/15 border-[#39FF14]/50 text-[#39FF14]"
                    : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"
                }`}
              >
                <Settings2 size={14} aria-hidden="true" />
                <span className="max-[399px]:sr-only">Chip values</span>
              </button>
              <button
                onClick={onClose}
                className="text-white/60 hover:text-white inline-flex items-center justify-center w-10 h-10 rounded-xl hover:bg-white/5 transition-colors"
                aria-label="Close"
              >
                <X size={24} />
              </button>
            </div>
          </div>
          <BalanceBar players={players} />
        </div>

        <div className="overflow-y-auto px-4 md:px-6 py-4 flex flex-col gap-3">
          {editingSet && <ChipSetEditor set={state.set} onChange={setChipSet} />}

          {players.map((p) => {
            const row = state.counts[p.name];
            const counted = hasCounts(row);
            const stack = stackPence(state.set, row);
            const net = counted ? stack - toPence(p.buyIn) : null;
            return (
              <div
                key={p.name}
                className={`rounded-2xl border p-3 flex flex-col lg:flex-row lg:items-center gap-3 ${
                  counted ? "bg-[#39FF14]/[0.04] border-[#39FF14]/25" : "bg-white/[0.03] border-white/10"
                }`}
              >
                <div className="flex items-center gap-3 lg:w-56 shrink-0 min-w-0">
                  <PlayerAvatar
                    name={p.name}
                    avatarUrl={p.avatar_url}
                    size={48}
                    className="rounded-full border border-white/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-lg md:text-xl font-black truncate">{p.name}</p>
                    <p className="text-xs text-white/55 tabular-nums">
                      {formatMoney(p.buyIn)} in
                      {!counted && p.cashOut !== null && (
                        <> · {p.cashOut === 0 ? "bust" : `out ${formatMoney(p.cashOut)}`}</>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 flex-1">
                  {state.set.map((d) => (
                    <CountInput
                      key={d.id}
                      denom={d}
                      value={row?.[d.id]}
                      onChange={(n) => setCount(p.name, d.id, n)}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between lg:flex-col lg:items-end gap-1 lg:w-36 shrink-0">
                  <span
                    className={`text-2xl md:text-3xl font-black tabular-nums ${counted ? "text-white" : "text-white/20"}`}
                  >
                    {formatPence(stack)}
                  </span>
                  <span className="flex items-center gap-2">
                    {net !== null && (
                      <span
                        className={`text-sm font-black tabular-nums ${net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}
                      >
                        {formatMoneyPence(net, { signed: true })}
                      </span>
                    )}
                    {counted && (
                      <button
                        onClick={() => clearPlayer(p.name)}
                        className="text-xs font-bold uppercase tracking-widest text-white/55 hover:text-red-400"
                      >
                        Clear
                      </button>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-4 md:px-6 py-3 border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
          <p className="text-sm text-white/60">
            Counts fill in each player&apos;s cash-out. Players you don&apos;t count keep what&apos;s typed on the table.
          </p>
          <button
            onClick={onClose}
            className="px-6 py-3 rounded-xl bg-[#39FF14]/15 border border-[#39FF14]/50 text-[#39FF14] font-black tracking-widest uppercase hover:bg-[#39FF14]/25 hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-all text-base shrink-0"
          >
            Done
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
