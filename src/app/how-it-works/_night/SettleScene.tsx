"use client";

import { useEffect, useRef, useState } from "react";
import { gain, Rolling, Scene } from "./bits";
import { flyChip, pressed } from "./fx";
import { RESULTS } from "./story";
import s from "./night.module.css";

const OWING = ["Jo", "Sam"] as const;
const OWED = ["Max", "You"] as const;
const ORDER = [...OWING, ...OWED];
type Name = (typeof ORDER)[number];

export default function SettleScene() {
  // How many have been settled, and whether the money's on its way for the next.
  const [paid, setPaid] = useState(0);
  const [paying, setPaying] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const people = useRef<Partial<Record<Name, HTMLDivElement | null>>>({});
  const done = paid === ORDER.length;

  // One person at a time: chips fly, then they're paid, then a breath.
  useEffect(() => {
    const next = ORDER[paid];
    if (!paying || !next) return;
    const person = people.current[next] ?? null;
    const owes = RESULTS[next] < 0;
    const start = setTimeout(
      () => {
        [0, 100, 200].forEach((delay) =>
          flyChip(owes ? person : host.current, owes ? host.current : person, owes ? "#ef4444" : "#16a34a", delay),
        );
      },
      paid === 0 ? 0 : 800,
    );
    const land = setTimeout(() => setPaid(paid + 1), paid === 0 ? 700 : 1500);
    return () => {
      clearTimeout(start);
      clearTimeout(land);
    };
  }, [paying, paid]);

  const settle = () => {
    setPaying(!done);
    if (done) setPaid(0);
  };

  const next = ORDER[paid];
  const says = done
    ? "All square. The app did the sums."
    : !paying
      ? "Jo and Sam are down. You and Max are up."
      : RESULTS[next] < 0
        ? `${next} pays the host £${-RESULTS[next]}.`
        : `The host pays ${next === "You" ? "you" : next} £${RESULTS[next]}.`;

  const side = (names: readonly Name[]) => (
    <div className="grid gap-4">
      {names.map((name) => {
        const settled = ORDER.indexOf(name) < paid;
        const tone = settled ? "text-(--ink)" : RESULTS[name] < 0 ? "text-(--red)" : "text-(--neon)";
        return (
          <div
            key={name}
            ref={(el) => {
              people.current[name] = el;
            }}
            className={s.who}
            data-i={name[0]}
            data-v={RESULTS[name] < 0 ? "no" : "yes"}
          >
            {name}
            <span className={`text-[17px] font-black leading-tight ${tone}`}>
              <Rolling value={settled ? 0 : RESULTS[name]} format={(n) => (n === 0 ? "Paid ✓" : gain(n))} />
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <Scene
      play={() => {
        pressed(button.current);
        settle();
      }}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {side(OWING)}
        <div ref={host} className={`${s.who} ${s.host}`} data-i="Host" data-v="maybe" />
        {side(OWED)}
      </div>
      <p className={s.say} aria-live="polite">
        {says}
      </p>
      <div className={s.btns}>
        <button ref={button} type="button" disabled={paying && !done} onClick={settle} className={`${s.btn} ${s.go}`}>
          {done ? "Start again" : "Settle up"}
        </button>
      </div>
    </Scene>
  );
}
