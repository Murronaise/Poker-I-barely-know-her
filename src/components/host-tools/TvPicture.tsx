"use client";

// The little picture of the TV: the same drawing the TV does (public/tv-art/
// draw.js), so it's the real thing. A plain dark screen until it's loaded, or
// if it can't be.

import { useEffect, useRef, useState } from "react";
import type { TvShow } from "@/lib/tv-types";
import { TV_VERSION } from "@/lib/tv-version";
import styles from "./tv-cast.module.css";

type Drawer = { still: (el: HTMLElement, show: TvShow) => void };
const drawer = () => (window as unknown as { PokerTV?: Drawer }).PokerTV;

let loading: Promise<Drawer> | null = null;

/** Loaded once; asked for again next time if it failed. */
function loadDrawer(): Promise<Drawer> {
  loading ??= new Promise<Drawer>((ok, no) => {
    const ready = drawer();
    if (ready) return ok(ready);
    const script = document.createElement("script");
    script.src = `/tv-art/draw.js?v=${encodeURIComponent(TV_VERSION)}`;
    const fail = () => {
      script.remove();
      loading = null;
      no(new Error("The TV drawing didn't load"));
    };
    script.onload = () => {
      const loaded = drawer();
      if (loaded) ok(loaded);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

export default function TvPicture({ showing }: { showing: TvShow | null }) {
  const screen = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // Turning the phone changes the width it's drawn to.
  useEffect(() => {
    if (!screen.current) return;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    watch.observe(screen.current);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const el = screen.current;
    if (!el || !width) return;
    if (!showing) return el.replaceChildren();
    let gone = false;
    loadDrawer()
      .then((tv) => {
        if (gone) return;
        // Drawn on top, then the last one is taken away, so it never blinks.
        const fresh = document.createElement("div");
        el.appendChild(fresh);
        try {
          tv.still(fresh, showing);
          while (el.firstChild !== fresh) el.firstChild?.remove();
        } catch (err) {
          console.error("[tv] couldn't draw the picture:", err);
          el.replaceChildren();
        }
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [showing, width]);

  return (
    <div className={styles.tv} role="img" aria-label="What's on the TV now">
      <div ref={screen} className={styles.screen} aria-hidden="true" />
    </div>
  );
}
