"use client";

// Room, on Home, Games, Players and profiles, for what only this phone knows about: the host's button, open
// balances, "Your game". They can't be in the page the server sends, so they
// turned up late and pushed everything down under your thumb. The phone
// remembers how tall each one was, and a script in the page opens that much
// room before anything's drawn. Only heights are kept, never what was in them.

import { useEffect, useRef, type ReactNode } from "react";
import InlineScript from "@/components/InlineScript";
import { useSignedInUserCtx } from "./SignedInUserContext";

const KEY = "poker-tracker:home-space";
/** Everything's in by then, even on a slow phone. */
const LET_GO_MS = 4000;

/** How tall it was last time, for a page that's only ever drawn on the phone. 0 if that's not known. */
export function lastHeight(id: string): number {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>;
    return kept.width === window.innerWidth ? kept[id] || 0 : 0;
  } catch {
    return 0;
  }
}

export function remember(id: string, height: number) {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>;
    // Another width means another layout: start again.
    const same = kept.width === window.innerWidth ? kept : {};
    if (same[id] !== height) localStorage.setItem(KEY, JSON.stringify({ ...same, width: window.innerWidth, [id]: height }));
  } catch {
    // Blocked storage: it arrives late and pushes the page down, as it used to.
  }
}

/** Only for a phone that's logged in, and turned the same way round as last time. */
const openUp = (id: string) =>
  `try{const k=JSON.parse(localStorage.getItem("${KEY}")||"{}"),e=document.getElementById("keep-${id}");` +
  `if(e&&k.width===innerWidth&&k["${id}"]>0&&/(^|; )sb-[^=;]+-auth-token/.test(document.cookie)){` +
  `e.style.minHeight=k["${id}"]+"px";e.dataset.kept=""}}catch{}`;

export default function KeepSpace({
  id,
  notNow = false,
  className = "",
  children,
}: {
  id: string;
  /** Known not to be showing this time. Closes the room, and keeps what was remembered. */
  notNow?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { user, loading } = useSignedInUserCtx();
  const signedIn = !!user;

  useEffect(() => {
    const el = box.current;
    if (loading || !el) return;
    let watcher: ResizeObserver | undefined;
    const letGo = () => {
      el.style.minHeight = "";
      delete el.dataset.kept;
      if (notNow) return;
      if (!signedIn) return remember(id, 0);
      watcher = new ResizeObserver(() => {
        // No boxes at all: the page itself is hidden, so there's nothing to measure.
        if (el.getClientRects().length) remember(id, el.offsetHeight);
      });
      watcher.observe(el);
    };
    const timer = setTimeout(letGo, signedIn && !notNow ? LET_GO_MS : 0);
    return () => {
      clearTimeout(timer);
      watcher?.disconnect();
    };
  }, [id, loading, signedIn, notNow]);

  return (
    <>
      <div ref={box} id={`keep-${id}`} className={`keep-space ${className}`} suppressHydrationWarning>
        {children}
      </div>
      <InlineScript code={openUp(id)} />
    </>
  );
}
