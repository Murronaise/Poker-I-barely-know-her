"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import styles from "./story.module.css";

/** Takes over the whole screen, for the stories and for invites. */
export default function StoryStage({
  ref,
  label,
  onKeyDown,
  children,
}: {
  ref: RefObject<HTMLDivElement | null>;
  /** What a screen reader calls it. */
  label: string;
  onKeyDown?: (e: KeyboardEvent) => void;
  children: ReactNode;
}) {
  const screen = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = screen.current?.parentElement;
    if (!el) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // The nav, tab bar and footer are covered: keep the keyboard and screen
    // readers out of them too. Toasts stay live.
    const covered: HTMLElement[] = [];
    for (let node: HTMLElement = el; node !== document.body && node.parentElement; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling === node || !(sibling instanceof HTMLElement) || sibling.inert) continue;
        if (sibling.matches("script, style, section[aria-label^='Notifications']")) continue;
        sibling.inert = true;
        covered.push(sibling);
      }
    }
    return () => {
      document.body.style.overflow = overflow;
      for (const c of covered) c.inert = false;
    };
  }, []);

  return (
    <div
      ref={ref}
      className={styles.stage}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div ref={screen} className={styles.screen}>{children}</div>
    </div>
  );
}
