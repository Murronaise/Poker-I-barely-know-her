"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cardKey, type Card } from "@/lib/poker-hand";
import { Hand, Scene, type Mark } from "./bits";
import { burstChips, calm } from "./fx";
import { answerTo, QUESTIONS } from "./hands";
import s from "./night.module.css";

export default function OmahaScene() {
  const [n, setN] = useState(0);
  const [right, setRight] = useState(0);
  // null: not answered. "wrong": showing the five that break the rule. "told": the real hand.
  const [told, setTold] = useState<{ correct: boolean; step: "wrong" | "told" } | null>(null);
  const ask = useRef<HTMLHeadingElement>(null);
  const question = QUESTIONS[n];
  const { yes, best, tempting } = useMemo(() => answerTo(QUESTIONS[n]), [n]);
  const last = n === QUESTIONS.length - 1;

  const answer = (said: boolean) => {
    const correct = said === yes;
    if (correct) setRight(right + 1);
    setTold({ correct, step: tempting && !calm() ? "wrong" : "told" });
  };
  // Hold on the five it's easy to think you have, then show the real hand.
  useEffect(() => {
    if (told?.step !== "wrong") return;
    const timer = setTimeout(() => setTold({ ...told, step: "told" }), 1100);
    return () => clearTimeout(timer);
  }, [told]);
  useEffect(() => {
    if (told?.step === "told" && told.correct) burstChips(ask.current);
  }, [told]);

  const shown = !told ? null : told.step === "wrong" ? tempting : best;
  const mark = (card: Card): Mark | null => {
    if (!shown) return null;
    if (!shown.some((c) => cardKey(c) === cardKey(card))) return "off";
    return told?.step === "wrong" ? "bad" : "use";
  };

  return (
    <Scene>
      <div key={n} className={s.arrive}>
        <p className={s.lab}>Your four cards</p>
        <div className="mb-3">
          <Hand cards={question.own} mark={mark} />
        </div>
        <p className={s.lab}>On the table</p>
        <div className="mb-3">
          <Hand cards={question.table} mark={mark} from={question.own.length} />
        </div>
      </div>
      <h3 ref={ask}>{question.ask}</h3>
      <p className={`${s.say} !mt-1.5 !min-h-[6em]`} aria-live="polite">
        {!told ? (
          `Question ${n + 1} of ${QUESTIONS.length}. Remember: two of yours, three from the table.`
        ) : (
          <>
            <b className={told.correct ? "text-[#39FF14]" : "text-yellow-400"}>
              {told.correct ? "Right." : yes ? "You have, actually." : "Not this time."}
            </b>
            {told.step === "told" && ` ${question.why}`}
            {told.step === "told" && last && ` You got ${right} out of ${QUESTIONS.length}.`}
          </>
        )}
      </p>
      <div className={`${s.btns} grid-cols-2`}>
        {told?.step === "told" ? (
          <button
            type="button"
            onClick={() => {
              setTold(null);
              setN(last ? 0 : n + 1);
              if (last) setRight(0);
            }}
            className={`${s.btn} ${s.go} col-span-2`}
          >
            {last ? "Start again" : "Next question"}
          </button>
        ) : (
          [true, false].map((said) => (
            <button key={String(said)} type="button" disabled={!!told} onClick={() => answer(said)} className={s.btn}>
              {said ? "Yes" : "No"}
            </button>
          ))
        )}
      </div>
    </Scene>
  );
}
