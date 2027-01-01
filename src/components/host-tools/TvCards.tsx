"use client";

// "Tap the five cards": five slots and a pad. It connects on the fifth tap.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Delete } from "@/components/icons";
import { useReducedMotion } from "framer-motion";
import { TV_RANKS, drawnRank } from "@/lib/tv-code";
import type { HostConnected } from "@/lib/tv-types";
import TvCard from "./TvCard";
import { connectTv, rankFromKey, spokenCard } from "./tv-api";
import styles from "./tv-cast.module.css";

const EMPTY: (string | null)[] = [null, null, null, null, null];
export const WRONG_FIVE = "No TV's holding those five. Check the cards and tap them again.";

/** The site's own address, in the two lines the sheet prints it in. */
function useAddress(): [string, string] {
  const host = useSyncExternalStore(() => () => {}, () => window.location.host, () => "");
  const dot = host.indexOf(".");
  return dot > 0 ? [host.slice(0, dot), host.slice(dot)] : ["", host];
}

export default function TvCards({
  onConnected,
  onBack,
  still = false,
}: {
  onConnected: (answer: HostConnected) => void;
  /** Set when there's already a TV, to go back to it. */
  onBack?: () => void;
  /** Drawn only to hold the sheet's height while it loads. */
  still?: boolean;
}) {
  const reduceMotion = !!useReducedMotion();
  const [slots, setSlots] = useState(EMPTY);
  const [state, setState] = useState<"tapping" | "sending" | "wrong">("tapping");
  const [problem, setProblem] = useState<{ words: string; retry: boolean } | null>(null);
  const [said, setSaid] = useState("");
  const [first, rest] = useAddress();
  const busy = state !== "tapping";
  const next = slots.indexOf(null);
  const clear = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(clear.current), []);

  const send = async (cards: string) => {
    setState("sending");
    setProblem(null);
    setSaid("Connecting");
    const reply = await connectTv(cards);
    if (reply.ok) return onConnected(reply.data);
    setSaid("");
    // Only the signal: keep the five, so they can just be sent again.
    if (reply.status === 0) {
      setProblem({ words: reply.error, retry: true });
      return setState("tapping");
    }
    setProblem({ words: reply.status === 404 ? WRONG_FIVE : reply.error, retry: false });
    setState("wrong");
    clear.current = setTimeout(() => {
      setSlots(EMPTY);
      setState("tapping");
    }, reduceMotion ? 0 : 450);
  };

  const tap = (rank: string) => {
    if (busy || next < 0 || slots.includes(rank)) return;
    const filled = slots.map((s, i) => (i === next ? rank : s));
    setSlots(filled);
    setProblem(null);
    setSaid(`${spokenCard(rank)}, ${filled.filter(Boolean).length} of 5`);
    if (filled.every(Boolean)) void send(filled.join(""));
  };

  const takeBack = (at: number) => {
    if (busy || at < 0 || !slots[at]) return;
    setSaid(`Took back the ${spokenCard(slots[at])}`);
    setSlots(slots.map((s, i) => (i === at ? null : s)));
    setProblem(null);
  };

  const takeBackLast = () => takeBack(slots.findLastIndex(Boolean));

  // A keyboard works too. (The sheet keeps these keys from the table behind it.)
  useEffect(() => {
    if (still) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (document.querySelector('[role="alertdialog"]')) return;
      const rank = rankFromKey(e.key);
      if (rank) tap(rank);
      else if (e.key === "Backspace") takeBackLast();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return (
    <>
      <div className={styles.plate}>
        <p className={styles.step}><i>1</i>On the TV, open its web browser at</p>
        <p className={styles.address}>
          {first}
          {first && <br />}
          {rest}/<b>tv</b>
        </p>
        <p className={styles.small}>On a TCL the browser is an app called BrowseHere. You only type this once.</p>
      </div>

      <div className={styles.plate}>
        <p className={styles.step}><i>2</i>It deals five cards. Tap them here.</p>

        {/* Above the cards: the sheet grows upwards, so the pad stays under the thumb. */}
        {problem && (
          <div className={styles.problem} role="alert">
            <p>{problem.words}</p>
            {problem.retry && (
              <button type="button" onClick={() => void send(slots.join(""))}>Try again</button>
            )}
          </div>
        )}

        <div role="group" aria-label="Your five cards" className={`${styles.slots} ${state === "wrong" ? styles.shake : ""} ${state === "sending" ? styles.sending : ""}`}>
          {slots.map((rank, i) =>
            rank ? (
              <button
                key={`${i}${rank}`}
                type="button"
                className={styles.filled}
                aria-label={`${spokenCard(rank)}. Take it back`}
                aria-disabled={busy}
                onClick={() => takeBack(i)}
              >
                <TvCard rank={rank} />
              </button>
            ) : (
              <span key={i} role="img" aria-label={`Card ${i + 1}, empty`} className={`${styles.slot} ${i === next ? styles.next : ""}`} />
            ),
          )}
        </div>

        <div className={styles.padBox}>
          <div role="group" aria-label="Spades" className={styles.pad}>
            {[...TV_RANKS].map((rank) => {
              const used = slots.includes(rank);
              return (
                <button
                  key={rank}
                  type="button"
                  className={`${styles.key} ${rank === "T" ? styles.ten : ""} ${used ? styles.used : ""}`}
                  aria-label={spokenCard(rank)}
                  aria-disabled={used || busy}
                  onClick={() => tap(rank)}
                >
                  {drawnRank(rank)}
                </button>
              );
            })}
            <button
              type="button"
              className={`${styles.key} ${styles.backspace}`}
              aria-label="Take back the last card"
              aria-disabled={busy || !slots.some(Boolean)}
              onClick={takeBackLast}
            >
              <Delete size={25} aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">{said}</p>
      </div>

      <div className={`${styles.plate} ${styles.scan}`}>
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#7DFF62" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
          <rect x="8" y="8" width="8" height="8" rx="1" />
        </svg>
        <p>Or point your phone&rsquo;s camera at the big card on the TV.</p>
      </div>

      {onBack && (
        <button type="button" className={`${styles.quiet} ${styles.backToTv}`} onClick={onBack}>Back to your TV</button>
      )}
    </>
  );
}
