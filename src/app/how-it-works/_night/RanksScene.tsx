"use client";

import { useState } from "react";
import { Hand, Scene } from "./bits";
import { RANKS } from "./hands";
import { vars } from "./vars";
import s from "./night.module.css";

export default function RanksScene() {
  const [reached, setReached] = useState(false);
  return (
    <Scene play={() => setReached(true)} className="!py-1.5">
      <ol className={`${s.ladder} ${reached ? s.climb : ""}`}>
        {RANKS.map((r, i) => (
          <li key={r.name} style={vars({ "--k": RANKS.length - 1 - i })}>
            <span>
              <b className="block font-black leading-tight">{r.name}</b>
              <span className="block text-sm leading-tight text-(--dim)">{r.is}</span>
            </span>
            <Hand cards={r.cards} />
          </li>
        ))}
      </ol>
    </Scene>
  );
}
