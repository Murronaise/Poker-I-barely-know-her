"use client";

// The last group whose page you were on. What's New and the other pages that
// are the same for everybody have no group in their address, so this is how
// their links know which one to take you back to.

import { useSyncExternalStore } from "react";
import { codeIn, isGroupPage } from "./address";

const KEPT = "last-group";
const listeners = new Set<() => void>();

const read = (): string | null => {
  try { return codeIn(`/g/${sessionStorage.getItem(KEPT) ?? ""}`); } catch { return null; }
};

/** Call with every page's address. */
export function noteGroup(path: string) {
  const code = codeIn(path);
  if (!code && !isGroupPage(path)) return;
  if (code !== read()) keep(code);
}
function keep(code: string | null) {
  try {
    if (code) sessionStorage.setItem(KEPT, code);
    else sessionStorage.removeItem(KEPT);
  } catch { /* private window: links go to the short addresses */ }
  listeners.forEach((l) => l());
}
/** You've logged out, or left it. */
export const forgetGroup = () => keep(null);

/** Which group this address's links belong to. Null is Toby's. */
export function useGroupOf(path: string): string | null {
  const last = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), read, () => null);
  return codeIn(path) ?? (isGroupPage(path) ? null : last);
}
