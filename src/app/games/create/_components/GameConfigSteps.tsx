"use client";

// Steps 2-5 of the create-game setup sheet (Venue, Initial Blinds, Blind
// Timer, Buy-In) — split out of page.tsx as pure display pieces, one
// component per card. The page still owns every piece of state (venue,
// smallBlind, bigBlind, blindTimer, defaultBuyIn, templates) and the
// setters/handlers already defined there (applyBlindPreset); each step
// here just renders its card and calls the setter/handler it's given,
// same as before.

import { BookmarkPlus, CircleDollarSign, Coins, MapPin, Timer, X } from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_VENUE,
  saveBlindTemplate,
  getBlindTemplates,
  deleteBlindTemplate,
  type BlindTemplate,
} from "@/lib/local-store";
import { formatMoney } from "@/lib/money";
import MoneySlider from "@/components/MoneySlider";
import SetupStep from "./SetupStep";

const LABEL = "block font-mono text-xs font-bold text-white/60 uppercase tracking-wider mb-1";
const FIELD =
  "w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-bold tabular-nums focus:outline-none focus:ring-1 transition-all";
const HINT = "text-sm text-white/60 mt-2";
const CHIP =
  "text-xs font-bold tracking-widest uppercase min-h-11 px-3.5 sm:px-2.5 sm:py-1 sm:min-h-0 rounded-xl border transition-colors inline-flex items-center justify-center";

const blindPresets = [
  { sb: 0.10, bb: 0.20, label: "£0.10 / £0.20" },
  { sb: 0.25, bb: 0.50, label: "£0.25 / £0.50" },
  { sb: 1, bb: 2, label: "£1 / £2" },
  { sb: 5, bb: 10, label: "£5 / £10" },
];

const timerPresets = [10, 15, 20, 30, 60];
const buyInPresets = [0, 20, 25, 50, 100];

export function VenueStep({
  venue,
  onVenueChange,
}: {
  venue: string;
  onVenueChange: (venue: string) => void;
}) {
  return (
    <SetupStep step={2} title="Venue" icon={MapPin} accent="pink" ready={venue.trim().length > 0}>
      <input
        type="text"
        aria-label="Venue"
        value={venue}
        onChange={(e) => onVenueChange(e.target.value)}
        placeholder={DEFAULT_VENUE}
        className={`${FIELD} focus:border-pink-400 focus:ring-pink-400`}
      />
      <p className={HINT}>
        Where the game is being played — saved as your default for next time.
      </p>
    </SetupStep>
  );
}

export function BlindsStep({
  smallBlind,
  bigBlind,
  setSmallBlind,
  setBigBlind,
  blindTimer,
  setBlindTimer,
  applyBlindPreset,
  templates,
  setTemplates,
}: {
  smallBlind: number;
  bigBlind: number;
  setSmallBlind: (v: number) => void;
  setBigBlind: (v: number) => void;
  blindTimer: number;
  setBlindTimer: (v: number) => void;
  applyBlindPreset: (sb: number, bb: number) => void;
  templates: BlindTemplate[];
  setTemplates: (t: BlindTemplate[]) => void;
}) {
  return (
    <SetupStep
      step={3}
      title="Initial Blinds"
      icon={CircleDollarSign}
      accent="cyan"
      ready={smallBlind > 0 && bigBlind > smallBlind}
    >
      <div className="flex items-end gap-2">
        <div className="flex-1 min-w-0">
          <label htmlFor="create-game-sb" className={LABEL}>SB (£)</label>
          <input
            id="create-game-sb"
            type="number"
            step="0.01"
            value={smallBlind}
            onChange={(e) => setSmallBlind(parseFloat(e.target.value) || 0)}
            className={`${FIELD} focus:border-cyan-400 focus:ring-cyan-400`}
          />
        </div>
        <span aria-hidden className="pb-2 font-mono text-lg font-black text-cyan-400/40">/</span>
        <div className="flex-1 min-w-0">
          <label htmlFor="create-game-bb" className={LABEL}>BB (£)</label>
          <input
            id="create-game-bb"
            type="number"
            step="0.01"
            value={bigBlind}
            onChange={(e) => setBigBlind(parseFloat(e.target.value) || 0)}
            className={`${FIELD} focus:border-cyan-400 focus:ring-cyan-400`}
          />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {blindPresets.map((p) => {
          const active = smallBlind === p.sb && bigBlind === p.bb;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => applyBlindPreset(p.sb, p.bb)}
              className={`${CHIP} ${
                active
                  ? "bg-cyan-400/15 border-cyan-400/60 text-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.2)]"
                  : "bg-black/30 border-white/10 text-white/60 hover:border-cyan-400/40 hover:text-cyan-300"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Save Template Button */}
      <div className="mt-4 pt-3 border-t border-dashed border-white/10">
        <button
          type="button"
          onClick={() => {
            const templateName = `${formatMoney(smallBlind)} / ${formatMoney(bigBlind)} · ${blindTimer}m`;
            saveBlindTemplate({ name: templateName, sb: smallBlind, bb: bigBlind, timerMinutes: blindTimer });
            setTemplates(getBlindTemplates());
            toast.success(`Saved blind template: ${templateName}`);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase min-h-9 px-3 py-1.5 rounded-lg bg-[#39FF14]/10 hover:bg-[#39FF14]/20 border border-[#39FF14]/30 text-[#39FF14] transition-colors"
        >
          <BookmarkPlus size={12} /> Save as Template
        </button>
      </div>

      {/* Saved Templates */}
      {templates.length > 0 && (
        <div className="mt-4 pt-3 border-t border-dashed border-white/10">
          <p className={`${LABEL} mb-2`}>Saved Templates</p>
          <div className="flex flex-wrap gap-1.5">
            {templates.map((t) => {
              const active = smallBlind === t.sb && bigBlind === t.bb && blindTimer === t.timerMinutes;
              return (
                <div
                  key={t.name}
                  className={`flex items-center gap-1 text-xs font-bold tracking-widest uppercase min-h-11 px-3.5 sm:px-2.5 sm:py-1 sm:min-h-0 rounded-lg border transition-colors ${
                    active
                      ? "bg-purple-400/15 border-purple-400/60 text-purple-300"
                      : "bg-black/30 border-white/10 text-white/60"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      applyBlindPreset(t.sb, t.bb);
                      setBlindTimer(t.timerMinutes);
                    }}
                    className="hover:text-purple-300 transition-colors"
                  >
                    {t.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteBlindTemplate(t.name);
                      setTemplates(getBlindTemplates());
                      toast.success(`Deleted template: ${t.name}`);
                    }}
                    className="ml-1 text-red-400/60 hover:text-red-400 transition-colors"
                    title="Delete template"
                  >
                    <X size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </SetupStep>
  );
}

export function TimerStep({
  blindTimer,
  setBlindTimer,
}: {
  blindTimer: number;
  setBlindTimer: (v: number) => void;
}) {
  return (
    <SetupStep step={4} title="Blind Timer" icon={Timer} accent="yellow" ready={blindTimer > 0}>
      <label htmlFor="create-game-blind-timer" className={LABEL}>
        Increase every (mins)
      </label>
      <div className="relative">
        <input
          id="create-game-blind-timer"
          type="number"
          value={blindTimer}
          onChange={(e) => setBlindTimer(Number(e.target.value))}
          className={`${FIELD} pr-14 focus:border-yellow-400 focus:ring-yellow-400`}
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-yellow-400/50 font-bold text-xs tracking-widest">
          MINS
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {timerPresets.map((t) => {
          const active = blindTimer === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setBlindTimer(t)}
              className={`${CHIP} ${
                active
                  ? "bg-yellow-400/15 border-yellow-400/60 text-yellow-300 shadow-[0_0_10px_rgba(250,204,21,0.2)]"
                  : "bg-black/30 border-white/10 text-white/60 hover:border-yellow-400/40 hover:text-yellow-300"
              }`}
            >
              {t}m
            </button>
          );
        })}
      </div>
    </SetupStep>
  );
}

export function BuyInStep({
  defaultBuyIn,
  setDefaultBuyIn,
  onHandOut,
}: {
  defaultBuyIn: number;
  setDefaultBuyIn: (v: number) => void;
  /** Open "Chips to hand out" for this buy-in. */
  onHandOut: () => void;
}) {
  return (
    <SetupStep step={5} title="Buy-In" icon={Coins} accent="green" ready={defaultBuyIn >= 0}>
      <label htmlFor="create-game-default-buyin" className={LABEL}>
        Pre-fill every player with (£)
      </label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#39FF14]/50 font-bold text-sm">£</span>
        <input
          id="create-game-default-buyin"
          type="number"
          min={0}
          step="0.01"
          value={defaultBuyIn === 0 ? "" : defaultBuyIn}
          onChange={(e) => setDefaultBuyIn(parseFloat(e.target.value) || 0)}
          placeholder="0"
          className={`${FIELD} pl-7 focus:border-[#39FF14] focus:ring-[#39FF14]`}
        />
      </div>
      <MoneySlider
        label="Buy-in for every player"
        value={defaultBuyIn}
        onChange={setDefaultBuyIn}
      />
      <div className="mt-3 flex flex-wrap gap-1.5">
        {buyInPresets.map((b) => {
          const active = defaultBuyIn === b;
          return (
            <button
              key={b}
              type="button"
              onClick={() => setDefaultBuyIn(b)}
              className={`${CHIP} ${
                active
                  ? "bg-[#39FF14]/15 border-[#39FF14]/60 text-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.2)]"
                  : "bg-black/30 border-white/10 text-white/60 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
              }`}
            >
              {b === 0 ? "None" : `£${b}`}
            </button>
          );
        })}
      </div>
      <p className={HINT}>
        Leave at £0 to start blank — buy-ins can still be edited live.
      </p>
      {defaultBuyIn > 0 && (
        <button
          type="button"
          onClick={onHandOut}
          className={`${CHIP} mt-3 inline-flex min-h-11 items-center gap-1.5 bg-black/30 border-white/10 text-white/75 hover:border-[#39FF14]/40 hover:text-[#39FF14]`}
        >
          <Coins size={14} /> Which chips is that?
        </button>
      )}
    </SetupStep>
  );
}
