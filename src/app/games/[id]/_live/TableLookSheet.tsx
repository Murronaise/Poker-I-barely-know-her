"use client";

// "Table look": the host picks the felt, the card backs and the special nights.
// It covers the bottom half of a phone without dimming the rest, so every tap
// shows up on the real table. What each choice means is in
// src/lib/table-looks.ts, and the colours are in src/app/table-looks.css.

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { DEAL_TARGET_ATTR } from "@/lib/deal-animation";
import {
  BACKS,
  FELTS,
  NIGHTS,
  cardsOf,
  withBack,
  withFelt,
  withNight,
  withNightCards,
  withStar,
  type Back,
  type Felt,
  type Night,
  type TableLook,
} from "@/lib/table-looks";
import styles from "./table-look.module.css";

const FELT_LIST = Object.keys(FELTS) as Felt[];
const BACK_LIST = Object.keys(BACKS) as Back[];
const NIGHT_LIST = Object.keys(NIGHTS) as Night[];

/** Tablets and computers get a panel in the corner, which leaves the table in view. */
const inTheCorner = () => window.matchMedia("(min-width: 768px)").matches;

function Pick({ title, value, children }: { title: string; value?: string; children: ReactNode }) {
  return (
    <div className={styles.pick}>
      <p>
        <b>{title}</b>
        <span>{value}</span>
      </p>
      {children}
    </div>
  );
}

export default function TableLookSheet({
  look,
  names,
  onPick,
  onDeal,
  onClose,
}: {
  look: TableLook;
  /** Everyone at the table, for picking whose birthday it is. */
  names: string[];
  onPick: (look: TableLook) => void;
  /** New card backs: deal a round of them. `clearTo` is where this sheet starts. */
  onDeal: (clearTo?: number) => void;
  onClose: () => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const sheet = useRef<HTMLElement>(null);
  const cards = cardsOf(look);
  const { night } = look;

  // Keyboards and screen readers start in the sheet, and go back where they were.
  useEffect(() => {
    const from = document.activeElement;
    sheet.current?.focus({ preventScroll: true });
    return () => {
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  }, []);

  const pickCards = (next: TableLook) => {
    onPick(next);
    onDeal(inTheCorner() ? undefined : sheet.current?.getBoundingClientRect().top);
  };

  const pickStar = (name: string) => {
    onPick(withStar(look, name));
    if (look.star === name) return;
    // Bring their seat out from under the sheet, to show off the gold.
    const seat = [...document.querySelectorAll<HTMLElement>(`[${DEAL_TARGET_ATTR}]`)].find(
      (el) => el.getAttribute(DEAL_TARGET_ATTR) === name && el.offsetParent,
    );
    if (!seat || !sheet.current) return;
    const behavior = reduceMotion ? "auto" : "smooth";
    if (inTheCorner()) return seat.scrollIntoView({ block: "nearest", behavior });
    const { top, bottom } = seat.getBoundingClientRect();
    const limit = sheet.current.getBoundingClientRect().top - 16;
    if (bottom > limit || top < 84) window.scrollBy({ top: bottom - limit, behavior });
  };

  return createPortal(
    <motion.section
      ref={sheet}
      role="dialog"
      aria-label="Table look"
      tabIndex={-1}
      initial={reduceMotion ? { opacity: 0 } : { y: "105%" }}
      animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { y: "105%" }}
      transition={{ duration: reduceMotion ? 0 : 0.32, ease: [0.22, 0.8, 0.3, 1] }}
      className={`bg-[linear-gradient(#1b1f22,#0c0e10_120px)] shadow-[0_0_0_1px_#59636b,0_20px_60px_#000] ${styles.sheet}`}
    >
      <header>
        <h2>Table look</h2>
        <p>Players and the TV see it too</p>
        <button type="button" className={styles.done} onClick={onClose}>
          <span>Done</span>
        </button>
      </header>

      <Pick title="Felt" value={night ? NIGHTS[night].name : FELTS[look.felt]}>
        <div role="group" aria-label="Felt" className={styles.row}>
          {FELT_LIST.map((felt) => (
            <button
              key={felt}
              type="button"
              aria-label={FELTS[felt]}
              aria-pressed={!night && look.felt === felt}
              data-table-look={felt}
              className={styles.felt}
              onClick={() => onPick(withFelt(look, felt))}
            />
          ))}
        </div>
      </Pick>

      <Pick title="Card backs" value={cards === night ? NIGHTS[night].cards : BACKS[look.back]}>
        <div role="group" aria-label="Card backs" className={`${styles.row} ${night ? styles.seven : ""}`}>
          {/* A special night's own cards come first. */}
          {night && (
            <button
              type="button"
              aria-label={NIGHTS[night].cards}
              aria-pressed={cards === night}
              data-card-back={night}
              className={`card-back ${styles.card}`}
              onClick={() => pickCards(withNightCards(look))}
            />
          )}
          {BACK_LIST.map((back) => (
            <button
              key={back}
              type="button"
              aria-label={BACKS[back]}
              aria-pressed={cards === back}
              data-card-back={back}
              className={`card-back ${styles.card}`}
              onClick={() => pickCards(withBack(look, back))}
            />
          ))}
        </div>
      </Pick>

      <Pick title="Special nights" value={night && NIGHTS[night].when}>
        <div role="group" aria-label="Special nights" className={`${styles.row} ${styles.nights}`}>
          {NIGHT_LIST.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={night === id}
              data-table-look={id}
              className={`${styles.felt} ${styles[id]}`}
              onClick={() => onPick(withNight(look, id))}
            >
              <i aria-hidden="true" />
              <span>{NIGHTS[id].name}</span>
            </button>
          ))}
        </div>
        {night === "birthday" && (
          <div role="group" aria-label="Whose birthday is it?" className={styles.who}>
            {names.map((name) => (
              <button key={name} type="button" aria-pressed={look.star === name} onClick={() => pickStar(name)}>
                {name}
              </button>
            ))}
          </div>
        )}
      </Pick>
    </motion.section>,
    document.body,
  );
}
