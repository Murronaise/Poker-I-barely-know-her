"use client";

// The whole phone, on the felt, over the top bar and the tab bar.

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./tv-code.module.css";

export default function TvScreen({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  // What's covered is kept from keyboards and screen readers too. Toasts stay.
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const covered: HTMLElement[] = [];
    for (let node: HTMLElement = root.current!; node !== document.body && node.parentElement; node = node.parentElement) {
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
    <div ref={root} className={styles.stage}>
      <main className={`table-cloth ${styles.screen}`}>{children}</main>
    </div>
  );
}
