"use client";

import { useEffect, useRef, type ReactNode } from "react";
import StoryStage from "@/components/recap-story/StoryStage";
import { CHIP_LOGO } from "./card-back";
import styles from "./invite.module.css";

/** The green table every invite screen sits on: a card up top, words below. */
export default function InviteScreen({
  label,
  className = "",
  card,
  children,
}: {
  label: string;
  className?: string;
  card: ReactNode;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus({ preventScroll: true }), []);
  return (
    <StoryStage ref={root} label={label}>
      <div className={`${styles.deal} ${className}`}>
        <p className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a drawing, not a photo */}
          <img src={CHIP_LOGO} alt="" width={24} height={24} /> Poker Tracker
        </p>
        <div className={styles.rays} aria-hidden="true" />
        {card}
        <div className={styles.words} aria-live="polite">{children}</div>
      </div>
    </StoryStage>
  );
}
