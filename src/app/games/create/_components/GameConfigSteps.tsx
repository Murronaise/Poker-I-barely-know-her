"use client";

// What's inside the boxes for the venue, the blinds, the timer and the buy-in. The page owns every value; these
// only show them and hand back changes.

import { symbolHere, venueHere } from "@/lib/groups/settings";
import NumberBox from "@/components/NumberBox";
import { BookmarkPlus, Coins, X } from "@/components/icons";
import { toast } from "sonner";
import { saveBlindTemplate, getBlindTemplates, deleteBlindTemplate, type BlindTemplate } from "@/lib/local-store";
import { formatMoney } from "@/lib/money";
import MoneySlider from "@/components/MoneySlider";
import { choice, FIELD, HINT, LABEL } from "./parts";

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
    <>
      <input
        type="text"
        aria-label="Venue"
        value={venue}
        onChange={(e) => onVenueChange(e.target.value)}
        placeholder={venueHere()}
        className={FIELD}
      />
      <p className={HINT}>
        Where you&apos;re playing. It&apos;s remembered for next time.
      </p>
    </>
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
    <>
      <div className="flex items-end gap-2">
        <div className="flex-1 min-w-0">
          <label htmlFor="create-game-sb" className={LABEL}>Small blind ({symbolHere()})</label>
          <NumberBox
            id="create-game-sb"
            money
            value={smallBlind}
            onChange={setSmallBlind}
            className={FIELD}
          />
        </div>
        <span aria-hidden className="pb-3 text-lg font-bold text-[#C9C4B8]">/</span>
        <div className="flex-1 min-w-0">
          <label htmlFor="create-game-bb" className={LABEL}>Big blind ({symbolHere()})</label>
          <NumberBox
            id="create-game-bb"
            money
            value={bigBlind}
            onChange={setBigBlind}
            className={FIELD}
          />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {blindPresets().map((p) => {
          const active = smallBlind === p.sb && bigBlind === p.bb;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => applyBlindPreset(p.sb, p.bb)}
              className={choice(active)}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Save Template Button */}
      <div className="mt-4 pt-3 border-t border-white/[0.08]">
        <button
          type="button"
          onClick={() => {
            const templateName = `${formatMoney(smallBlind)} / ${formatMoney(bigBlind)}, ${blindTimer ? `${blindTimer} minutes` : "no timer"}`;
            saveBlindTemplate({ name: templateName, sb: smallBlind, bb: bigBlind, timerMinutes: blindTimer });
            setTemplates(getBlindTemplates());
            toast.success(`Saved: ${templateName}`);
          }}
          className="inline-flex min-h-11 items-center gap-2 text-[15px] font-bold text-[#7DFF62]"
        >
          <BookmarkPlus size={15} /> Save this set-up
        </button>
      </div>

      {/* Saved Templates */}
      {templates.length > 0 && (
        <div className="mt-4 pt-3 border-t border-white/[0.08]">
          <p className={`${LABEL} mb-2`}>Saved set-ups</p>
          <div className="flex flex-wrap gap-2">
            {templates.map((t) => {
              const active = smallBlind === t.sb && bigBlind === t.bb && blindTimer === t.timerMinutes;
              return (
                <div
                  key={t.name}
                  className={`${choice(active)} px-0!`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      applyBlindPreset(t.sb, t.bb);
                      setBlindTimer(t.timerMinutes);
                    }}
                    className="min-h-11 pl-3.5 pr-1 text-left"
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
                    className="inline-flex min-h-11 w-11 items-center justify-center text-[#C9C4B8] hover:text-[#FF6F61]"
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
    </>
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
    <>
      <label htmlFor="create-game-blind-timer" className={LABEL}>
        Blinds go up every
      </label>
      <div className="relative">
        <NumberBox
          id="create-game-blind-timer"
          value={blindTimer}
          onChange={setBlindTimer}
          className={`${FIELD} pr-14`}
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-[#C9C4B8]">
          mins
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {timerPresets.map((t) => {
          const active = blindTimer === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setBlindTimer(t)}
              className={choice(active)}
            >
              {t} min
            </button>
          );
        })}
      </div>
    </>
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
    <>
      <label htmlFor="create-game-default-buyin" className={LABEL}>
        Everyone starts with
      </label>
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[17px] font-bold text-[#C9C4B8]">{symbolHere()}</span>
        <NumberBox
          id="create-game-default-buyin"
          money
          value={defaultBuyIn}
          onChange={setDefaultBuyIn}
          className={`${FIELD} pl-7`}
        />
      </div>
      <MoneySlider
        label="Buy-in for every player"
        value={defaultBuyIn}
        onChange={setDefaultBuyIn}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {buyInPresets.map((b) => {
          const active = defaultBuyIn === b;
          return (
            <button
              key={b}
              type="button"
              onClick={() => setDefaultBuyIn(b)}
              className={choice(active)}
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
          className={`${choice(false)} mt-4 w-full gap-2`}
        >
          <Coins size={18} /> Which chips is that?
        </button>
      )}
    </>
  );
}
