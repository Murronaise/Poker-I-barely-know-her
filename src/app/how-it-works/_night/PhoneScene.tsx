"use client";

// "Your phone at the table": the same Friday as the table above it, so what
// the host taps there turns up here.

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { DEFAULT_CHIP_SET, formatPence, type ChipDenom } from "@/lib/chip-count";
import { cardKey } from "@/lib/poker-hand";
import { Hand, Rolling, Scene } from "./bits";
import { flyChip } from "./fx";
import { HELPER, helperSays } from "./hands";
import { useNight } from "./NightContext";
import { PLAYERS, START, tableNow } from "./story";
import { vars } from "./vars";
import s from "./night.module.css";

const worth = (pence: number) => (pence < 100 ? `${pence}p` : `£${pence / 100}`);

function Watch() {
  const [night] = useNight();
  const { pot, stillIn } = tableNow(night);
  return (
    <>
      <div className="flex justify-between gap-2 text-sm text-(--dim) [&_b]:block [&_b]:text-[clamp(18px,5.1vw,21px)] [&_b]:font-black [&_b]:leading-tight [&_b]:text-(--ink)">
        <span>
          Still in
          <b>
            {stillIn} of {PLAYERS.length}
          </b>
        </span>
        <span>
          Pot
          <b>
            <Rolling value={pot} format={(n) => `£${n}`} />
          </b>
        </span>
        <span>
          Blinds
          <b>{night.blinds}</b>
        </span>
      </div>
      <ul className={`${s.feed} mt-3.5 border-t border-(--line)`}>
        {night.news.slice(0, 4).map((n) => (
          <li key={n.id} className={n.id > START.news[0].id ? s.fresh : undefined}>
            {n.text}
          </li>
        ))}
      </ul>
    </>
  );
}

function CountChips() {
  const [pence, setPence] = useState(0);
  const [sent, setSent] = useState(false);
  const total = useRef<HTMLDivElement>(null);
  const add = (chip: ChipDenom, from: Element) => {
    flyChip(from, total.current, chip.color);
    setPence(pence + chip.pence);
    setSent(false);
  };
  return (
    <>
      <div className={`${s.tray} flex justify-between`}>
        {DEFAULT_CHIP_SET.map((chip) => (
          <button key={chip.id} type="button" aria-label={`Add a ${worth(chip.pence)} chip`} onClick={(e) => add(chip, e.currentTarget)}>
            <i className={s.chip} style={vars({ "--c": chip.color, "--e": chip.id === "white" ? "#6b7280" : "#fff" })} />
            {worth(chip.pence)}
          </button>
        ))}
      </div>
      <div ref={total} className="mt-4 w-fit text-[40px] font-black leading-none tabular-nums">
        <Rolling value={pence} format={formatPence} />
      </div>
      <p className={`${s.say} !mt-2`} aria-live="polite">
        {sent
          ? `Sent. The host counts them too, and you both need to get ${formatPence(pence)}.`
          : pence > 0
            ? "Keep going until the pile is gone."
            : "Tap the chips in front of you."}
      </p>
      <div className={`${s.btns} grid-cols-2`}>
        <button type="button" disabled={pence === 0 || sent} onClick={() => setSent(true)} className={`${s.btn} ${s.go}`}>
          Send to the host
        </button>
        <button
          type="button"
          disabled={pence === 0}
          onClick={() => {
            setPence(0);
            setSent(false);
          }}
          className={s.btn}
        >
          Start again
        </button>
      </div>
    </>
  );
}

function HandHelper() {
  const [covered, setCovered] = useState(false);
  return (
    <>
      <p className={s.lab}>Your cards</p>
      <div className={`${covered ? s.covered : ""} mb-3 mt-1 flex gap-[5px]`}>
        {HELPER.own.map((card) => (
          <span key={cardKey(card)} className="relative">
            <span className={covered ? "invisible" : undefined}>
              <Hand cards={[card]} />
            </span>
            <i aria-hidden="true" className={`${s.back} ${s.cover}`} />
          </span>
        ))}
      </div>
      <p className={s.lab}>On the table</p>
      <Hand cards={HELPER.table} />
      <div className={covered ? "invisible" : undefined}>
        <h3 className="!mt-3.5 !text-[22px]">{helperSays}</h3>
        <p className="mt-2 rounded-xl border border-amber-400/45 bg-amber-400/10 px-3 py-2 text-[15px] leading-snug text-white/85">
          <b className="font-black text-amber-300">Looks like a full house, but isn’t.</b> It would use three of your own
          cards.
        </p>
      </div>
      <div className={s.btns}>
        <button type="button" aria-pressed={covered} onClick={() => setCovered(!covered)} className={s.btn}>
          {covered ? "Show my cards" : "Cover my cards"}
        </button>
      </div>
    </>
  );
}

const TABS = [
  { name: "Watch", Pane: Watch },
  { name: "Count chips", Pane: CountChips },
  { name: "Hand Helper", Pane: HandHelper },
];

export default function PhoneScene() {
  const [, tell] = useNight();
  const [open, setOpen] = useState(0);
  const id = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const arrows = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (open + step + TABS.length) % TABS.length;
    setOpen(next);
    tabs.current[next]?.focus();
  };
  const { Pane } = TABS[open];
  return (
    <Scene play={() => tell({ act: "bust" })}>
      <div role="tablist" aria-label="On your phone" onKeyDown={arrows} className="grid grid-cols-3 gap-1 rounded-[15px] bg-black/50 p-1">
        {TABS.map(({ name }, i) => (
          <button
            key={name}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-controls={`${id}-pane`}
            aria-selected={i === open}
            tabIndex={i === open ? 0 : -1}
            onClick={() => setOpen(i)}
            className={`min-h-11 rounded-xl text-[15px] font-bold leading-tight transition-colors ${i === open ? "bg-[#39FF14]/15 text-[#39FF14]" : "text-(--dim)"}`}
          >
            {name}
          </button>
        ))}
      </div>
      <div key={open} role="tabpanel" id={`${id}-pane`} aria-labelledby={`${id}-tab-${open}`} className={s.pane}>
        <Pane />
      </div>
    </Scene>
  );
}
