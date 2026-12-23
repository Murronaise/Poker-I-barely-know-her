"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

// What parts of a page last showed. They're loaded by the phone, so without this
// a page you come back to fills in again bit by bit, pushing things down while
// it slides in. What people owe stays hidden until it's been checked again (only
// its space is kept): an old figure could mislead.
const last = new Map<string, unknown>();

/** `useState`, but it starts from what it was when you were last on this page. */
export function useRemembered<T>(key: string, first: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => (last.has(key) ? (last.get(key) as T) : first));
  useEffect(() => {
    last.set(key, value);
  }, [key, value]);
  return [value, setValue];
}

/** For when someone signs out, so whoever's next doesn't start from their pages. */
export function forgetPages() {
  last.clear();
}
