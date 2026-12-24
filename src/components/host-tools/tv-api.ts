// What the host's phone asks /api/tv/screens, and the small rules both screens
// (the sheet and the page behind the TV's QR code) share.

import { askSite } from "@/lib/groups/ask-site";
import type { HostConnected, HostTvError, HostTvs } from "@/lib/tv-types";
import { TV_RANKS, drawnRank } from "@/lib/tv-code";

/** `status` 0 = it never got an answer, so it was the signal. */
export type Reply<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

export const NO_SIGNAL = "No signal. Check your connection and try again.";

/** What to make of an answer. `body` is null when it wasn't ours (a gateway's error page, say). */
export function readReply<T>(status: number, body: unknown): Reply<T> {
  const answer = body as { ok?: unknown; error?: unknown } | null;
  if (status >= 200 && status < 300 && answer?.ok === true) return { ok: true, data: answer as T };
  if (status === 401) return { ok: false, status, error: "Log in again to use the TV." };
  const error = (answer as HostTvError | null)?.error;
  if (typeof error === "string" && error) return { ok: false, status, error };
  return { ok: false, status: 0, error: NO_SIGNAL };
}

async function ask<T>(method: "GET" | "POST" | "DELETE", body?: object): Promise<Reply<T>> {
  try {
    const res = await askSite("/api/tv/screens", {
      method,
      cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout?.(12_000),
    });
    return readReply<T>(res.status, await res.json().catch(() => null));
  } catch {
    return { ok: false, status: 0, error: NO_SIGNAL };
  }
}

export const listTvs = () => ask<HostTvs>("GET");
export const connectTv = (cards: string) => ask<HostConnected>("POST", { cards });
export const forgetTv = (id: string) => ask<{ ok: true }>("DELETE", { id });

/** The card a key on a keyboard means: 2 to 9, 1 or T for the ten, J Q K A. Null for anything else. */
export function rankFromKey(key: string): string | null {
  const rank = key === "1" ? "T" : key.toUpperCase();
  return rank.length === 1 && TV_RANKS.includes(rank) ? rank : null;
}

const SPOKEN: Record<string, string> = { J: "Jack", Q: "Queen", K: "King", A: "Ace" };

/** "7 of spades", for screen readers. */
export const spokenCard = (rank: string): string => `${SPOKEN[rank] ?? drawnRank(rank)} of spades`;
