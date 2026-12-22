"use client";

import { useEffect, useRef, useState } from "react";
import type { RsvpResponse } from "@/lib/polls";
import { Scene } from "./bits";
import { burstChips, calm, pressed } from "./fx";
import s from "./night.module.css";

const OTHERS: { name: string; vote?: RsvpResponse }[] = [
  { name: "Jo", vote: "yes" },
  { name: "Max", vote: "yes" },
  { name: "Sam", vote: "yes" },
  { name: "Ali" },
];
const ANSWERS: { vote: RsvpResponse; label: string; on: string; says: string }[] = [
  { vote: "yes", label: "Yes", on: s.go, says: "You’re in. That makes four." },
  { vote: "maybe", label: "Maybe", on: s.maybe, says: "Noted, but a Maybe doesn’t count towards the four." },
  { vote: "no", label: "No", on: s.no, says: "No problem. Everyone can see who’s in." },
];

export default function VoteScene() {
  // undefined until they've tapped something.
  const [mine, setMine] = useState<RsvpResponse | null | undefined>(undefined);
  const [locked, setLocked] = useState(false);
  const yes = useRef<HTMLButtonElement>(null);
  const lock = useRef<SVGSVGElement>(null);

  const answer = (vote: RsvpResponse) => {
    setLocked(false);
    setMine(mine === vote ? null : vote);
  };

  // Four Yeses: overnight passes, and it's locked in.
  useEffect(() => {
    if (mine !== "yes") return;
    const morning = setTimeout(
      () => {
        setLocked(true);
        burstChips(lock.current);
      },
      calm() ? 0 : 1500,
    );
    return () => clearTimeout(morning);
  }, [mine]);

  const says =
    mine === undefined
      ? "Your turn. Can you make it?"
      : mine === null
        ? "Cleared. Tap an answer when you know."
        : locked
          ? "Next morning: it’s locked in, and a message goes out."
          : ANSWERS.find((a) => a.vote === mine)!.says;

  return (
    <Scene
      play={() => {
        pressed(yes.current);
        answer("yes");
      }}
    >
      <div className="flex items-center justify-between text-lg font-black">
        Friday 8 January
        <svg ref={lock} viewBox="0 0 24 24" width="36" height="36" aria-hidden="true" className={`${s.lock} ${locked ? s.shut : ""}`}>
          <path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="4.5" y="11" width="15" height="10" rx="2.6" fill="currentColor" />
        </svg>
      </div>
      <div className="my-3.5 flex justify-between">
        {[...OTHERS, { name: "You", vote: mine ?? undefined }].map(({ name, vote }) => (
          <span key={name} className={s.who} data-i={name[0]} data-v={vote}>
            {name}
          </span>
        ))}
      </div>
      <div className="flex items-center gap-1.5 font-semibold">
        {[1, 2, 3].map((n) => (
          <i key={n} aria-hidden="true" className={`${s.chip} ${s.greenChip}`} />
        ))}
        <i aria-hidden="true" className={`${s.chip} ${s.greenChip} ${mine === "yes" ? s.dropped : s.lastChip}`} />
        <p className="ml-2">
          <b>{mine === "yes" ? 4 : 3}</b> of 4 Yeses
        </p>
      </div>
      <div className={`${s.btns} grid-cols-3`}>
        {ANSWERS.map((a) => (
          <button
            key={a.vote}
            ref={a.vote === "yes" ? yes : undefined}
            type="button"
            aria-pressed={mine === a.vote}
            onClick={() => answer(a.vote)}
            className={`${s.btn} ${mine === a.vote ? a.on : ""}`}
          >
            {a.label}
          </button>
        ))}
      </div>
      <p className={s.say} aria-live="polite">
        {says}
      </p>
    </Scene>
  );
}
