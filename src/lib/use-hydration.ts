"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};
const trueSnapshot = () => true;
const falseSnapshot = () => false;

// Returns false during SSR / first render, true once hydrated. Safe replacement
// for the `setIsMounted(true)` in useEffect pattern (which trips React 19's
// react-hooks/set-state-in-effect rule).
export function useIsMounted(): boolean {
  return useSyncExternalStore(noopSubscribe, trueSnapshot, falseSnapshot);
}

const SESSION_EVENT = "poker-tracker:sessionstorage";

export function setSessionItem(key: string, value: string | null) {
  if (typeof window === "undefined") return;
  if (value === null) sessionStorage.removeItem(key);
  else sessionStorage.setItem(key, value);
  window.dispatchEvent(new CustomEvent(SESSION_EVENT));
}
