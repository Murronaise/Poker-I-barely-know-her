"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { gain, Rolling, Scene } from "./bits";
import { pressed } from "./fx";
import { BEFORE, NIGHTS, PLAYERS } from "./story";
import s from "./night.module.css";

const PLACES = ["1st", "2nd", "3rd", "4th"];

export default function BragScene() {
  const [played, setPlayed] = useState(0);
  const button = useRef<HTMLButtonElement>(null);

  const after = (nights: number) =>
    PLAYERS.map((name) => {
      let total = BEFORE[name];
      for (let i = 0; i < nights; i++) total += NIGHTS[i % NIGHTS.length][name];
      return { name, total };
    }).sort((a, b) => b.total - a.total);
  const place = (nights: number) => after(nights).findIndex((p) => p.name === "You");

  const now = place(played);
  const was = place(played - 1);
  const says =
    played === 0
      ? "How it stood before Friday."
      : `${played === 1 ? "Friday’s results are in." : "Another night done."} ${
          now < was ? "You’re up to" : now > was ? "You’ve slipped to" : "You’re still"
        } ${PLACES[now]}.`;

  const play = () => setPlayed(played + 1);
  return (
    <Scene
      play={() => {
        pressed(button.current);
        play();
      }}
    >
      <ol className="grid gap-[7px]">
        {after(played).map(({ name, total }, i) => (
          <motion.li
            key={name}
            layout="position"
            transition={{ type: "spring", bounce: 0.3, duration: 0.7 }}
            className={`flex items-center gap-3 rounded-[14px] bg-white/[0.06] px-3 py-2 font-bold ${name === "You" ? "ring-1 ring-inset ring-[#39FF14]/50" : ""}`}
          >
            <span className={s.medal} data-place={i + 1}>
              {i + 1}
            </span>
            {name}
            <span className={`ml-auto text-lg font-black tabular-nums ${total < 0 ? "text-(--red)" : "text-(--neon)"}`}>
              <Rolling value={total} format={gain} />
            </span>
          </motion.li>
        ))}
      </ol>
      <p className={s.say} aria-live="polite">
        {says}
      </p>
      <div className={s.btns}>
        <button ref={button} type="button" onClick={play} className={`${s.btn} ${s.go}`}>
          Play another night
        </button>
      </div>
    </Scene>
  );
}
