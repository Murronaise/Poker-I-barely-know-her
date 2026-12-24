"use client";

import { useEffect, useRef } from "react";

/** While `waiting`, does `again` when the signal's back or the phone comes out of a pocket. */
export function useBackOnline(waiting: boolean, again: () => void): void {
  const latest = useRef(again);
  useEffect(() => {
    latest.current = again;
  });
  useEffect(() => {
    if (!waiting) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A moment's grace: phones say they're online slightly before they are.
    const go = () => {
      if (!navigator.onLine || document.visibilityState !== "visible") return;
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), 1200);
    };
    window.addEventListener("online", go);
    document.addEventListener("visibilitychange", go);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", go);
      document.removeEventListener("visibilitychange", go);
    };
  }, [waiting]);
}
