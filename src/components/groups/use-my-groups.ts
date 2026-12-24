"use client";

// The groups you're in, for the switcher and the notices at the top. Kept for
// as long as the app's open, so the bar doesn't jump on every page.

import { useEffect, useSyncExternalStore } from "react";
import type { MyGroup } from "@/lib/groups/joining-db";
import { askApp } from "./ask";

const KEPT = "my-groups";
const FRESH_MS = 60_000;
type Kept = { user: string; at: number; groups: MyGroup[] };

const listeners = new Set<() => void>();
let now: Kept | null | undefined;
let asking = false;

function read(): Kept | null {
  if (now === undefined) {
    try { now = JSON.parse(sessionStorage.getItem(KEPT) ?? "null"); } catch { now = null; }
  }
  return now ?? null;
}
function put(next: Kept | null) {
  now = next;
  try {
    if (next) sessionStorage.setItem(KEPT, JSON.stringify(next));
    else sessionStorage.removeItem(KEPT);
  } catch { /* private window */ }
  listeners.forEach((l) => l());
}
/** You've joined, left or changed one, or logged out. */
export const forgetMyGroups = () => put(null);

async function load(user: string) {
  if (asking) return;
  asking = true;
  const said = await askApp<{ groups: MyGroup[] }>("mine");
  asking = false;
  if (said.ok) put({ user, at: Date.now(), groups: said.groups });
}

/** Null until it's known. Nothing's asked while `userId` is null: they're not logged in. */
export function useMyGroups(userId: string | null): MyGroup[] | null {
  const kept = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), read, () => null);
  const mine = kept && kept.user === userId ? kept : null;
  const stale = !mine;
  useEffect(() => {
    if (!userId) return;
    if (stale || Date.now() - (read()?.at ?? 0) > FRESH_MS) void load(userId);
    const back = () => document.visibilityState === "visible" && Date.now() - (read()?.at ?? 0) > FRESH_MS && void load(userId);
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [userId, stale]);
  return mine?.groups ?? null;
}
