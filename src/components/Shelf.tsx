import type { CSSProperties, ReactNode } from "react";
import { Lock } from "@/components/icons";
import Picture from "@/components/Picture";
import { NEON, type Neon } from "@/lib/neon";
import type { PictureName } from "@/lib/pictures";
import styles from "./Shelf.module.css";

/** Rows of things on show: three across on a phone, up to seven on a computer. */
export function Shelves({ children }: { children: ReactNode }) {
  return <ul className={styles.shelves}>{children}</ul>;
}

/** One of them: its picture standing on a shelf, with its name and a line under it. */
export function OnShelf({
  picture,
  colour,
  name,
  line,
  progress,
}: {
  picture: PictureName;
  colour: Neon;
  name: string;
  line: string;
  /** How close they are to it, 0 to 1. Leave it out for something already won. */
  progress?: number;
}) {
  const locked = progress !== undefined;
  return (
    <span
      className={`${styles.item} ${locked ? styles.locked : ""}`}
      style={{ "--c": NEON[colour], "--progress": progress } as CSSProperties}
    >
      <span className={styles.picture}>
        <Picture name={picture} small />
        {locked && (
          <span className={styles.lock}>
            <Lock size={12} strokeWidth={2.6} aria-hidden="true" />
          </span>
        )}
      </span>
      <span className={styles.shelf} />
      <span className={styles.name}>{name}</span>
      <span className={styles.line}>{line}</span>
    </span>
  );
}
