"use client";

// "Blind schedule" card on the create-game page: Off (manual levels, the
// default), Auto-double, or a Custom list of levels and breaks, with a
// compact preview of the levels the live clock will step through. The model
// and generators live in src/lib/blind-schedule.ts.

import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Coffee, ListOrdered, Plus, Trash2 } from "lucide-react";
import SetupStep from "@/app/games/create/_components/SetupStep";
import { formatMoney } from "@/lib/money";
import { MAX_LEVELS, roundBlind, type BlindLevel } from "@/lib/blind-schedule";

export type ScheduleMode = "off" | "double" | "custom";

const MODES: { id: ScheduleMode; label: string; hint: string }[] = [
  { id: "off", label: "Off", hint: "Bump the blinds yourself when the timer ends." },
  {
    id: "double",
    label: "Auto-double",
    hint: "Blinds double every level, from the initial blinds and timer above, until the cap.",
  },
  { id: "custom", label: "Custom", hint: "Your own levels and breaks. Replaces the initial blinds and timer above." },
];

const PREVIEW_COUNT = 6;

/** Pair each level with its "L<n>" number; breaks don't take a number. */
function numberLevels(levels: readonly BlindLevel[]): { l: BlindLevel; n: number | null }[] {
  const out: { l: BlindLevel; n: number | null }[] = [];
  let n = 0;
  for (const l of levels) {
    if (!l.isBreak) n += 1;
    out.push({ l, n: l.isBreak ? null : n });
  }
  return out;
}

const numInput =
  "w-full min-w-0 bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-white text-sm font-bold tabular-nums focus:outline-none focus:ring-1 transition-all";

export default function BlindScheduleEditor({
  step = 6,
  mode,
  onMode,
  capBb,
  onCapBb,
  customLevels,
  onCustomLevels,
  preview,
}: {
  /** Its number on the create page's setup sheet. */
  step?: number;
  mode: ScheduleMode;
  onMode: (m: ScheduleMode) => void;
  capBb: number;
  onCapBb: (v: number) => void;
  /** The custom list as typed (may hold rows that aren't valid yet). */
  customLevels: BlindLevel[];
  onCustomLevels: (levels: BlindLevel[]) => void;
  /** Levels the current choice produces, or null when it's off / invalid. */
  preview: BlindLevel[] | null;
}) {
  const updateRow = (i: number, patch: Partial<BlindLevel>) =>
    onCustomLevels(customLevels.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const removeRow = (i: number) => onCustomLevels(customLevels.filter((_, j) => j !== i));
  const lastPlaying = [...customLevels].reverse().find((l) => !l.isBreak);
  const addLevel = () => {
    const base = lastPlaying ?? { sb: 0.1, bb: 0.2, minutes: 15 };
    onCustomLevels([
      ...customLevels,
      lastPlaying
        ? { sb: roundBlind(base.sb * 2), bb: roundBlind(base.bb * 2), minutes: base.minutes }
        : { sb: base.sb, bb: base.bb, minutes: base.minutes },
    ]);
  };
  const addBreak = () =>
    onCustomLevels([...customLevels, { sb: lastPlaying?.sb ?? 0, bb: lastPlaying?.bb ?? 0, minutes: 10, isBreak: true }]);

  const totalMinutes = preview?.reduce((sum, l) => sum + l.minutes, 0) ?? 0;
  const previewItems = numberLevels(preview ?? []);
  const rows = numberLevels(customLevels);

  return (
    <SetupStep
      step={step}
      title="Blind Schedule"
      icon={ListOrdered}
      accent="cyan"
      ready={mode === "off" || !!preview}
      className="mb-3 shrink-0"
      actions={
        <div role="radiogroup" aria-label="Blind schedule" className="flex gap-1 p-1 rounded-xl bg-black/40 border border-white/10">
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onMode(m.id)}
                className={`relative text-xs font-bold tracking-widest uppercase min-h-11 sm:min-h-0 px-3 sm:py-1.5 rounded-lg border transition-colors ${
                  active
                    ? "border-cyan-400/60 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.25)]"
                    : "border-transparent text-white/50 hover:text-cyan-300"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="schedule-mode-pill"
                    aria-hidden
                    className="absolute inset-0 rounded-lg bg-cyan-400/15"
                    transition={{ type: "spring", stiffness: 500, damping: 35 }}
                  />
                )}
                <span className="relative">{m.label}</span>
              </button>
            );
          })}
        </div>
      }
    >
      <p className="text-xs text-white/40 font-bold tracking-widest uppercase">
        {MODES.find((m) => m.id === mode)?.hint}
      </p>

      <AnimatePresence initial={false}>
        {mode !== "off" && (
          <motion.div
            key="schedule-body"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="overflow-hidden"
          >
            {mode === "double" && (
              <div className="mt-3 max-w-xs">
                <label htmlFor="schedule-cap" className="block font-mono text-[10px] md:text-xs font-bold text-white/50 uppercase tracking-widest mb-1">
                  Cap big blind at (£)
                </label>
                <input
                  id="schedule-cap"
                  type="number"
                  min={0}
                  step="0.01"
                  value={capBb}
                  onChange={(e) => onCapBb(parseFloat(e.target.value) || 0)}
                  className={`${numInput} py-2 text-base focus:border-cyan-400 focus:ring-cyan-400`}
                />
              </div>
            )}

            {mode === "custom" && (
              <div className="mt-3 space-y-1.5">
                <div className="grid grid-cols-[2.5rem_1fr_1fr_1fr_2rem] gap-1.5 font-mono text-[10px] md:text-xs font-bold tracking-widest uppercase text-white/40 px-1 pb-1 border-b border-dashed border-white/10">
                  <span>#</span>
                  <span>SB (£)</span>
                  <span>BB (£)</span>
                  <span>Mins</span>
                  <span />
                </div>
                {rows.map(({ l, n: label }, i) => {
                    const invalid = !l.isBreak && !(l.sb > 0 && l.bb > l.sb);
                    return (
                      <motion.div
                        // Rows have no identity beyond their position.
                        key={i}
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`grid grid-cols-[2.5rem_1fr_1fr_1fr_2rem] gap-1.5 items-center rounded-xl px-1 py-1 border ${
                          l.isBreak
                            ? "bg-amber-400/[0.06] border-amber-400/20"
                            : invalid
                              ? "bg-red-500/[0.06] border-red-500/30"
                              : "bg-black/20 border-white/5"
                        }`}
                      >
                        <span
                          className={`justify-self-start font-mono text-xs font-black tabular-nums px-1.5 py-0.5 rounded-md border ${
                            l.isBreak
                              ? "text-amber-300 border-amber-400/30 bg-amber-400/10"
                              : invalid
                                ? "text-red-300 border-red-500/40 bg-red-500/10"
                                : "text-cyan-300 border-cyan-400/30 bg-cyan-400/10"
                          }`}
                        >
                          {l.isBreak ? <Coffee size={14} aria-label="Break" /> : `L${label}`}
                        </span>
                        {l.isBreak ? (
                          <span className="col-span-2 text-xs font-black tracking-[0.25em] uppercase text-amber-300/80">
                            Break
                          </span>
                        ) : (
                          <>
                            <input
                              type="number"
                              step="0.01"
                              aria-label={`Level ${label} small blind`}
                              value={l.sb}
                              onChange={(e) => updateRow(i, { sb: parseFloat(e.target.value) || 0 })}
                              className={`${numInput} focus:border-cyan-400 focus:ring-cyan-400`}
                            />
                            <input
                              type="number"
                              step="0.01"
                              aria-label={`Level ${label} big blind`}
                              value={l.bb}
                              onChange={(e) => updateRow(i, { bb: parseFloat(e.target.value) || 0 })}
                              className={`${numInput} focus:border-cyan-400 focus:ring-cyan-400`}
                            />
                          </>
                        )}
                        <input
                          type="number"
                          min={1}
                          aria-label={l.isBreak ? "Break minutes" : `Level ${label} minutes`}
                          value={l.minutes}
                          onChange={(e) => updateRow(i, { minutes: parseInt(e.target.value, 10) || 0 })}
                          className={`${numInput} focus:border-yellow-400 focus:ring-yellow-400`}
                        />
                        <button
                          type="button"
                          onClick={() => removeRow(i)}
                          disabled={customLevels.length <= 1}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-400/60 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-20 disabled:pointer-events-none transition-colors"
                          aria-label="Remove"
                        >
                          <Trash2 size={14} />
                        </button>
                      </motion.div>
                    );
                  })}
                <div className="flex flex-wrap gap-1.5 pt-1.5">
                  <button
                    type="button"
                    onClick={addLevel}
                    disabled={customLevels.length >= MAX_LEVELS}
                    className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase min-h-11 sm:min-h-0 px-3 sm:py-1.5 rounded-xl bg-cyan-400/10 hover:bg-cyan-400/20 border border-cyan-400/30 text-cyan-300 disabled:opacity-30 transition-colors"
                  >
                    <Plus size={12} /> Add level
                  </button>
                  <button
                    type="button"
                    onClick={addBreak}
                    disabled={customLevels.length >= MAX_LEVELS || !lastPlaying}
                    className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase min-h-11 sm:min-h-0 px-3 sm:py-1.5 rounded-xl bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 text-amber-300 disabled:opacity-30 transition-colors"
                  >
                    <Coffee size={12} /> Add break
                  </button>
                </div>
              </div>
            )}

            {/* Compact preview of what the live clock will step through. */}
            <div className="mt-4 pt-3 border-t border-dashed border-white/10">
              <p className="font-mono text-[10px] md:text-xs font-bold text-white/40 uppercase mb-2 tracking-widest">
                {preview
                  ? `Preview · ${preview.length} step${preview.length === 1 ? "" : "s"} · ${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m, then the last level repeats`
                  : "Preview"}
              </p>
              {preview ? (
                <div className="flex flex-wrap items-center gap-1">
                  {previewItems.slice(0, PREVIEW_COUNT).map(({ l, n }, i) => (
                    <span key={`${i}-${l.sb}-${l.bb}-${l.minutes}-${l.isBreak ? 1 : 0}`} className="inline-flex items-center gap-1">
                    {i > 0 && <ChevronRight size={12} className="text-white/20 shrink-0" aria-hidden />}
                    <motion.span
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.2, delay: i * 0.03 }}
                      className={`inline-flex items-center gap-1.5 text-xs font-bold tracking-wider tabular-nums px-2 py-1 rounded-lg border ${
                        l.isBreak
                          ? "bg-amber-400/10 border-amber-400/30 text-amber-300"
                          : "bg-black/30 border-white/10 text-white/75"
                      }`}
                    >
                      {l.isBreak ? (
                        <>
                          <Coffee size={11} /> Break · {l.minutes}m
                        </>
                      ) : (
                        <>
                          <span className="font-mono text-cyan-400/80">L{n}</span>
                          {formatMoney(l.sb)}/{formatMoney(l.bb)}
                          <span className="text-yellow-300/60">{l.minutes}m</span>
                        </>
                      )}
                    </motion.span>
                    </span>
                  ))}
                  {preview.length > PREVIEW_COUNT && (
                    <span className="inline-flex items-center text-xs font-bold tracking-wider px-2 py-1 rounded-lg text-white/40">
                      +{preview.length - PREVIEW_COUNT} more
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs font-bold text-red-400/80">
                  {mode === "double"
                    ? "Check the initial blinds and timer above: big blind must be greater than the small blind."
                    : "Add at least one level with a big blind greater than its small blind."}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </SetupStep>
  );
}
