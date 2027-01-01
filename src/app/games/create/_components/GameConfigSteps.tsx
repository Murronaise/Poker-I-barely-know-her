"use client";

// Steps 2-5 of the create-game setup sheet (Venue, Initial Blinds, Blind
// Timer, Buy-In) — split out of page.tsx as pure display pieces, one
// component per card. The page still owns every piece of state (venue,
// smallBlind, bigBlind, blindTimer, defaultBuyIn, templates) and the
// setters/handlers already defined there (applyBlindPreset); each step
// here just renders its card and calls the setter/handler it's given,
// same as before.

import { symbolHere, venueHere } from "@/lib/groups/settings";
import NumberBox from "@/components/NumberBox";
import { BookmarkPlus, CircleDollarSign, Coins, MapPin, Timer, X } from "@/components/icons";
import { toast } from "sonner";
import { saveBlindTemplate, getBlindTemplates, deleteBlindTemplate, type BlindTemplate } from "@/lib/local-store";
import { formatMoney } from "@/lib/money";
import MoneySlider from "@/components/MoneySlider";
import SetupStep from "./SetupStep";

const LABEL = "mb-1 block text-sm font-bold text-white/70";
const FIELD =
  "w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-bold tabular-nums focus:outline-none focus:ring-1 transition-all";
const HINT = "text-sm text-white/60 mt-2";
const CHIP =
  "text-sm font-bold min-h-11 px-3.5 sm:px-2.5 sm:py-1 sm:min-h-0 rounded-xl border transition-colors inline-flex items-center justify-center";

const blindPresets = () => [
  { sb: 0.10, bb: 0.20, label: `${symbolHere()}0.10 / ${symbolHere()}0.20` },
  { sb: 0.25, bb: 0.50, label: `${symbolHere()}0.25 / ${symbolHere()}0.50` },
  { sb: 1, bb: 2, label: `${symbolHere()}1 / ${symbolHere()}2` },
  { sb: 5, bb: 10, label: `${symbolHere()}5 / ${symbolHere()}10` },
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
        placeholder={venueHere()}
        className={`${FIELD} focus:border-pink-400 focus:ring-pink-400`}
      />
      <p className={HINT}>
        Where you&apos;re playing. It&apos;s remembered for next time.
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
      title="Starting blinds"
      icon={CircleDollarSign}
      accent="cyan"
      ready={smallBlind > 0 && bigBlind > smallBlind}
    >
      <div className="flex items-end gap-2">
        <div className="flex-1 min-w-0">
          <label htmlFor="create-game-sb" className={LABEL}>Small blind ({symbolHere()})</label>
          <NumberBox
            id="create-game-sb"
            money
            value={smallBlind}
            onChange={setSmallBlind}
            className={`${FIELD} focus:border-cyan-400 focus:ring-cyan-400`}
          />
        </div>
        <span aria-hidden className="pb-2 font-mono text-lg font-black text-cyan-400/40">/</span>
        <div className="flex-1 min-w-0">
          <label htmlFor="create-game-bb" className={LABEL}>Big blind ({symbolHere()})</label>
          <NumberBox
            id="create-game-bb"
            money
            value={bigBlind}
            onChange={setBigBlind}
            className={`${FIELD} focus:border-cyan-400 focus:ring-cyan-400`}
          />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {blindPresets().map((p) => {
          const active = smallBlind === p.sb && bigBlind === p.bb;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => applyBlindPreset(p.sb, p.bb)}
              className={`${CHIP} ${
                active
                  ? "bg-cyan-400/15 border-cyan-400/60 text-cyan-300 shadow-[0_0_10px_rgba(232,201,143,0.2)]"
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
            const templateName = `${formatMoney(smallBlind)} / ${formatMoney(bigBlind)}, ${blindTimer ? `${blindTimer} minutes` : "no timer"}`;
            saveBlindTemplate({ name: templateName, sb: smallBlind, bb: bigBlind, timerMinutes: blindTimer });
            setTemplates(getBlindTemplates());
            toast.success(`Saved: ${templateName}`);
          }}
          className="inline-flex items-center gap-1.5 text-sm font-bold min-h-11 px-3.5 rounded-lg bg-[#7DFF62]/10 hover:bg-[#7DFF62]/20 border border-[#7DFF62]/30 text-[#7DFF62] transition-colors"
        >
          <BookmarkPlus size={15} /> Save this set-up
        </button>
      </div>

      {/* Saved Templates */}
      {templates.length > 0 && (
        <div className="mt-4 pt-3 border-t border-dashed border-white/10">
          <p className={`${LABEL} mb-2`}>Saved set-ups</p>
          <div className="flex flex-wrap gap-1.5">
            {templates.map((t) => {
              const active = smallBlind === t.sb && bigBlind === t.bb && blindTimer === t.timerMinutes;
              return (
                <div
                  key={t.name}
                  className={`flex items-center text-sm font-bold min-h-11 rounded-lg border transition-colors ${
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
                    className="min-h-11 pl-3.5 pr-1 hover:text-purple-300 transition-colors"
                  >
                    {t.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteBlindTemplate(t.name);
                      setTemplates(getBlindTemplates());
                      toast.success(`Deleted: ${t.name}`);
                    }}
                    className="inline-flex min-h-11 w-10 items-center justify-center text-white/55 hover:text-red-400 transition-colors"
                    aria-label={`Delete ${t.name}`}
                  >
                    <X size={15} />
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
    <SetupStep step={4} title="Blind timer" icon={Timer} accent="yellow" ready={blindTimer > 0}>
      <label htmlFor="create-game-blind-timer" className={LABEL}>
        Blinds go up every
      </label>
      <div className="relative">
        <NumberBox
          id="create-game-blind-timer"
          value={blindTimer}
          onChange={setBlindTimer}
          className={`${FIELD} pr-14 focus:border-yellow-400 focus:ring-yellow-400`}
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-yellow-400/60">
          mins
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
                  ? "bg-yellow-400/15 border-yellow-400/60 text-yellow-300 shadow-[0_0_10px_rgba(232,201,143,0.2)]"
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
    <SetupStep step={5} title="Buy-in" icon={Coins} accent="green" ready={defaultBuyIn >= 0}>
      <label htmlFor="create-game-default-buyin" className={LABEL}>
        Everyone starts with
      </label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7DFF62]/50 font-bold text-sm">{symbolHere()}</span>
        <NumberBox
          id="create-game-default-buyin"
          money
          value={defaultBuyIn}
          onChange={setDefaultBuyIn}
          className={`${FIELD} pl-7 focus:border-[#7DFF62] focus:ring-[#7DFF62]`}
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
                  ? "bg-[#7DFF62]/15 border-[#7DFF62]/60 text-[#7DFF62] shadow-[0_0_10px_rgba(57,255,20,0.2)]"
                  : "bg-black/30 border-white/10 text-white/60 hover:border-[#7DFF62]/40 hover:text-[#7DFF62]"
              }`}
            >
              {b === 0 ? "None" : `${symbolHere()}${b}`}
            </button>
          );
        })}
      </div>
      <p className={HINT}>
        Leave at {symbolHere()}0 to start blank. You can still change buy-ins during the game.
      </p>
      {defaultBuyIn > 0 && (
        <button
          type="button"
          onClick={onHandOut}
          className={`${CHIP} mt-3 inline-flex min-h-11 items-center gap-1.5 bg-black/30 border-white/10 text-white/75 hover:border-[#7DFF62]/40 hover:text-[#7DFF62]`}
        >
          <Coins size={14} /> Which chips is that?
        </button>
      )}
    </SetupStep>
  );
}
