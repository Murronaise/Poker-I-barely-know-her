"use client";

import { useEffect, useRef, useState, type Dispatch } from "react";
import { Rolling, Scene, Stack } from "./bits";
import { calm, flyChip, pressed } from "./fx";
import { useNight } from "./NightContext";
import { BUY_IN, LEVELS, tableNow, type Move } from "./story";
import s from "./night.module.css";

const SEATS = [
  { name: "Jo", colour: "#22c55e", at: "left-1 top-3.5 min-[360px]:left-5" },
  { name: "Max", colour: "#ef4444", at: "right-1 top-3.5 min-[360px]:right-5" },
  { name: "Sam", colour: "#fbbf24", at: "bottom-3 right-1 min-[360px]:right-5" },
  { name: "You", colour: "#22d3ee", at: "bottom-3 left-1 min-[360px]:left-5" },
];
const LEVEL_SECONDS = 15 * 60;
const TOWER = 10;

/** Races through one blind level to show what happens, then keeps normal time. */
function Clock({ blinds, tell }: { blinds: string; tell: Dispatch<Move> }) {
  const box = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(LEVEL_SECONDS);
  useEffect(() => {
    if (!box.current) return;
    let seconds = LEVEL_SECONDS;
    let level = 0;
    let last = 0;
    let frame = 0;
    const tick = (now: number) => {
      if (last) seconds -= (now - last) * (level ? 0.001 : 0.045);
      last = now;
      if (seconds <= 0) {
        seconds = LEVEL_SECONDS;
        level += 1;
        tell({ blinds: LEVELS[level % LEVELS.length] });
      }
      setLeft(Math.ceil(seconds));
      frame = requestAnimationFrame(tick);
    };
    // Only runs while you can see it.
    const eye = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = 0;
      if (entry.isIntersecting && !calm()) frame = requestAnimationFrame(tick);
    });
    eye.observe(box.current);
    return () => {
      eye.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [tell]);
  return (
    <div ref={box} className="flex items-end justify-between">
      <div>
        <b className="block text-[34px] font-black leading-none tabular-nums">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </b>
        Blinds {blinds}
      </div>
      <span className="flex h-[76px] items-end">
        <Stack chips={TOWER} colour="#22d3ee" gone={TOWER - Math.ceil((left / LEVEL_SECONDS) * TOWER)} />
      </span>
    </div>
  );
}

export default function TableScene() {
  const [night, tell] = useNight();
  const [says, setSays] = useState(`Four players, £${BUY_IN} each. You’re the host: try a button.`);
  const { rebuys, samOut, pot } = tableNow(night);
  const rebuyButton = useRef<HTMLButtonElement>(null);
  const max = useRef<HTMLDivElement>(null);
  const middle = useRef<HTMLElement>(null);

  const rebuy = () => {
    tell({ act: "rebuy" });
    [0, 90, 180].forEach((delay) => flyChip(max.current, middle.current, SEATS[1].colour, delay));
    setSays(`Max is in for another £${BUY_IN}, and the pot goes up.`);
  };

  return (
    <Scene
      play={() => {
        pressed(rebuyButton.current);
        rebuy();
      }}
    >
      <Clock blinds={night.blinds} tell={tell} />
      <div className={s.oval}>
        <div className="absolute inset-0 grid place-content-center text-center font-semibold leading-tight">
          Pot
          <b ref={middle} className="text-4xl font-black leading-tight">
            <Rolling value={pot} format={(n) => `£${n}`} />
          </b>
        </div>
        {SEATS.map(({ name, colour, at }) => {
          const extra = name === "Max" ? rebuys : 0;
          return (
            <div
              key={name}
              ref={name === "Max" ? max : undefined}
              className={`${s.seat} ${at} ${name === "Sam" && samOut ? "opacity-35" : ""}`}
            >
              <Stack chips={Math.min(6, 3 + extra)} colour={colour} />
              {name}
              <span>
                <Rolling value={BUY_IN * (1 + extra)} format={(n) => `£${n}`} />
              </span>
            </div>
          );
        })}
      </div>
      <p className={s.say} aria-live="polite">
        {says}
      </p>
      <div className={`${s.btns} grid-cols-3`}>
        <button ref={rebuyButton} type="button" onClick={rebuy} className={`${s.btn} ${s.go}`}>
          Max rebuys
        </button>
        <button
          type="button"
          disabled={samOut}
          onClick={() => {
            tell({ act: "bust" });
            setSays("Sam’s out. Three still in.");
          }}
          className={s.btn}
        >
          Sam busts
        </button>
        <button
          type="button"
          disabled={night.log.length === 0}
          onClick={() => {
            tell({ undo: true });
            setSays("Undone. A slip is easy to fix.");
          }}
          className={s.btn}
        >
          Undo
        </button>
      </div>
    </Scene>
  );
}
