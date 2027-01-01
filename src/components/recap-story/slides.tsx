"use client";

import { optimizedAvatarSrc } from "@/components/PlayerAvatar";
import styles from "./story.module.css";

// What the stories and the invites share.

/** Lower-case player name -> photo URL; players without one are left out. */
export type Photos = Record<string, string>;

export const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** "six nights", "12 nights". */
export const spelled = (n: number, one: string) => `${WORDS[n] ?? n} ${one}${n === 1 ? "" : "s"}`;

/** The photo at `width` real pixels. optimizedAvatarSrc doubles the size it is
 *  given, and its plain `src` is the double-density copy of that. */
export function photoSrc(photos: Photos, name: string, width: number): string | null {
  const url = photos[name.toLowerCase()];
  return url ? optimizedAvatarSrc(url, width / 4).src : null;
}

/** A player's picture filling its parent; their initial when there isn't one. */
export function Picture({ name, photos, width }: { name: string; photos: Photos; width: number }) {
  const src = photoSrc(photos, name, width);
  if (!src) {
    return (
      <svg viewBox="0 0 100 100" className={styles.initial} aria-hidden="true">
        <text x="50" y="50" dy="0.36em" textAnchor="middle" fontSize="46" fontWeight="700" fill="#E8C98F">
          {name.charAt(0).toUpperCase()}
        </text>
      </svg>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- already the optimised URL
  return <img src={src} alt="" draggable={false} />;
}
