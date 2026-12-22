"use client";

// One lookup, shared by every component on the page that needs it.
//
// The bar at the bottom, the bar at the top and Home all want to know "is a
// game on?" and "who's logged in?". Asking separately meant three database
// calls and three live connections per phone, and three answers that could
// disagree for a moment. Here the work starts with the first component that
// asks, everyone reads the same answer, and it stops when the last one goes.

import { useSyncExternalStore } from "react";

/**
 * `start` does the work: it calls `set` with each new answer and returns a
 * function that stops it. `initial` is the answer until the first `set` (and
 * always on the server).
 */
export function createSharedLookup<T>(initial: T, start: (set: (value: T) => void) => () => void) {
  let value = initial;
  let stop: (() => void) | null = null;
  const listeners = new Set<() => void>();

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (!stop) {
      let live = true;
      const end = start((next) => {
        // A slow answer that lands after we've stopped is out of date.
        if (!live || Object.is(next, value)) return;
        value = next;
        listeners.forEach((l) => l());
      });
      stop = () => {
        live = false;
        end();
      };
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        stop?.();
        stop = null;
      }
    };
  };

  return {
    subscribe,
    get: () => value,
    use: () => useSyncExternalStore(subscribe, () => value, () => initial),
  };
}
