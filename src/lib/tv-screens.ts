// Connecting a TV: it deals five cards, a host taps the same five, and from then
// on its secret key gets it the game. Server only: every function here takes the
// service-role client, and tv_screens is closed to everyone else.

import { createHash, createHmac, randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import QRCode from "qrcode";
import { claimPushSend, fetchPushSendRefs, releasePushSend } from "./push-sends";
import { TV_RANKS } from "./tv-code";
import type { HostTv } from "./tv-types";

export const CODE_MS = 10 * 60_000;
export const DEALS_PER_HOUR = 30;
/** So few that five cards tapped wrong are never likely to be on a stranger's screen. */
export const MOST_WAITING = 200;
export const TRIES_PER_WINDOW = 10;
const TRY_WINDOW_MS = 10 * 60_000;
const HOUR_MS = 60 * 60_000;
/** Cards nobody tapped are cleared away after this. */
const UNUSED_MS = 2 * HOUR_MS;
const SEEN_EVERY_MS = 60_000;
/** A TV asks at least once a minute, so this long without a word means it's off. */
const ON_MS = 150_000;
const TABLE = "tv_screens";

type DbError = { code?: string; message: string };

export class TvDbError extends Error {
  code?: string;
  constructor(what: string, error: DbError) {
    super(`${what} failed: ${error.message}`);
    this.code = error.code;
  }
}

/** The migration hasn't been applied yet. */
export const isMissingTable = (err: unknown): boolean => err instanceof TvDbError && (err.code === "42P01" || err.code === "PGRST205");

export const isTvKey = (key: unknown): key is string => typeof key === "string" && /^[0-9a-f]{64}$/.test(key);

export const hashTvKey = (key: string): string => createHash("sha256").update(key).digest("hex");

/** One home gets a whole block of IPv6 addresses (its first four groups), so they count as one. */
function homeOf(address: string): string {
  if (!address.includes(":")) return address;
  if (address.includes(".")) return address.slice(address.lastIndexOf(":") + 1); // ::ffff:203.0.113.7
  const [start, end] = address.toLowerCase().split("::").map((half) => (half ? half.split(":") : []));
  const zeros = end ? Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0") : [];
  return [...start, ...zeros, ...(end ?? [])].slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}

/** An address can't be worked back out of this without the server's key. */
export function hashTvAddress(address: string): string {
  const secret = process.env.TV_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("no secret for TV addresses (TV_TOKEN_SECRET / SUPABASE_SERVICE_ROLE_KEY)");
  return createHmac("sha256", secret).update(`poker-tracker:tv-address:v1:${homeOf(address)}`).digest("hex");
}

/** Five different ranks, in the order dealt. */
export function dealCards(): string {
  const deck = [...TV_RANKS];
  let cards = "";
  for (let i = 0; i < 5; i++) cards += deck.splice(randomInt(deck.length), 1)[0];
  return cards;
}

/** What to call it in the host's list, from its browser. */
export function tvName(userAgent: string | null): string {
  const ua = userAgent ?? "";
  const makers: [RegExp, string][] = [
    [/TCL|BrowseHere/i, "TCL TV"],
    [/Tizen|SMART-TV.*Samsung/i, "Samsung TV"],
    [/Web0S|webOS|NetCast|LG Browser/i, "LG TV"],
    [/BRAVIA|Sony/i, "Sony TV"],
    [/Philips|NETTV/i, "Philips TV"],
    [/Hisense|VIDAA/i, "Hisense TV"],
    [/\bAFT[A-Z0-9]{1,6}\b|Fire ?TV/, "Fire TV"],
  ];
  const maker = makers.find(([mark]) => mark.test(ua));
  if (maker) return maker[1];
  // Android and most TVs say "Linux" too.
  return /Windows NT|Macintosh|X11/.test(ua) && !/Android|\bTV\b/i.test(ua) ? "Laptop" : "TV";
}

/** The QR code's dark squares as one SVG path of horizontal runs, with no quiet zone. */
export function qrPath(text: string): { size: number; path: string } {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
  let path = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!data[y * size + x]) continue;
      let run = 1;
      while (x + run < size && data[y * size + x + run]) run++;
      path += `M${x} ${y}h${run}v1h-${run}z`;
      x += run;
    }
  }
  return { size, path };
}

type KeyRow = {
  id: string;
  code: string;
  code_expires_at: string;
  confirmed_at: string | null;
  forgotten_at: string | null;
  last_seen_at: string | null;
};

async function rowForKey(sb: SupabaseClient, keyHash: string): Promise<KeyRow | null> {
  const { data, error } = await sb.from(TABLE).select("id, code, code_expires_at, confirmed_at, forgotten_at, last_seen_at").eq("key_hash", keyHash).maybeSingle();
  if (error) throw new TvDbError("reading the TV", error);
  return data as KeyRow | null;
}

const isWaiting = (row: KeyRow, now: Date) => !row.confirmed_at && !row.forgotten_at && Date.parse(row.code_expires_at) > now.getTime();

export type Dealt =
  | { ok: true; code: string; expiresAt: string }
  | { ok: false; status: 409 | 503; error: string }
  | { ok: false; status: 429; error: string; retryAfter: number };

const USED_KEY: Dealt = { ok: false, status: 409, error: "That key's been used." };
const again = (row: KeyRow, now: Date): Dealt => (isWaiting(row, now) ? { ok: true, code: row.code, expiresAt: row.code_expires_at } : USED_KEY);

/** When the deals this address has made in the last hour were, oldest first. */
async function recentDeals(sb: SupabaseClient, addressHash: string, now: Date): Promise<number[]> {
  const { data, error } = await sb.from(TABLE).select("created_at").eq("address_hash", addressHash)
    .gt("created_at", new Date(now.getTime() - HOUR_MS).toISOString())
    .order("created_at", { ascending: true }).limit(DEALS_PER_HOUR + 1);
  if (error) throw new TvDbError("counting deals", error);
  return (data as { created_at: string }[]).map((r) => Date.parse(r.created_at));
}

const tooMany = (deals: number[], now: Date): Dealt => ({
  ok: false, status: 429, error: "Too many goes. Try again later.",
  retryAfter: Math.max(1, Math.ceil(((deals[0] ?? now.getTime()) + HOUR_MS - now.getTime()) / 1000)),
});

/** Five cards for a TV with a new key. Asking again with the same key gets the same five. */
export async function dealTv(
  sb: SupabaseClient,
  { key, address, userAgent, now }: { key: string; address: string; userAgent: string | null; now: Date },
): Promise<Dealt> {
  const keyHash = hashTvKey(key);
  const known = await rowForKey(sb, keyHash);
  if (known) return again(known, now);

  const tidied = await sb.from(TABLE).delete().is("confirmed_at", null).lt("created_at", new Date(now.getTime() - UNUSED_MS).toISOString());
  if (tidied.error) throw new TvDbError("tidying old cards", tidied.error);

  const addressHash = hashTvAddress(address);
  const before = await recentDeals(sb, addressHash, now);
  if (before.length >= DEALS_PER_HOUR) return tooMany(before, now);

  const at = now.toISOString();
  const waiting = await sb.from(TABLE).select("id").is("confirmed_at", null).is("forgotten_at", null).gt("code_expires_at", at).limit(MOST_WAITING);
  if (waiting.error) throw new TvDbError("counting waiting TVs", waiting.error);
  if (waiting.data.length >= MOST_WAITING) return { ok: false, status: 429, error: "Too many goes. Try again later.", retryAfter: CODE_MS / 1000 };

  const expiresAt = new Date(now.getTime() + CODE_MS).toISOString();
  for (let go = 0; go < 5; go++) {
    const code = dealCards();
    const cleared = await sb.from(TABLE).delete().eq("code", code).is("confirmed_at", null).lte("code_expires_at", at);
    if (cleared.error) throw new TvDbError("clearing old cards", cleared.error);
    const { error } = await sb.from(TABLE).insert({
      key_hash: keyHash, code, code_expires_at: expiresAt, address_hash: addressHash, name: tvName(userAgent), created_at: at,
    });
    if (!error) {
      // Counted again now it's in, so a burst all at once can't get past the limit.
      const after = await recentDeals(sb, addressHash, now);
      if (after.length <= DEALS_PER_HOUR) return { ok: true, code, expiresAt };
      const removed = await sb.from(TABLE).delete().eq("key_hash", keyHash).is("confirmed_at", null);
      if (removed.error) throw new TvDbError("taking a deal back", removed.error);
      return tooMany(after, now);
    }
    if (error.code !== "23505") throw new TvDbError("dealing", error);
    // Either those cards are on another TV, or this key asked twice at once.
    const twin = await rowForKey(sb, keyHash);
    if (twin) return again(twin, now);
  }
  return { ok: false, status: 503, error: "Couldn't deal. Trying again." };
}

export type TvState = { state: "waiting"; code: string; expiresAt: string } | { state: "connected" } | { state: "neither" };

/** What a TV's key is good for, noting that it's still there. */
export async function lookUpTv(sb: SupabaseClient, key: string, now: Date): Promise<TvState> {
  const row = await rowForKey(sb, hashTvKey(key));
  if (!row || row.forgotten_at || (!row.confirmed_at && !isWaiting(row, now))) return { state: "neither" };
  if (!row.last_seen_at || now.getTime() - Date.parse(row.last_seen_at) >= SEEN_EVERY_MS) {
    const { error } = await sb.from(TABLE).update({ last_seen_at: now.toISOString() }).eq("id", row.id);
    // Only the "On now" in the host's list would be out, so the TV carries on.
    if (error) console.error("[tv] couldn't note a TV", error.message);
  }
  return row.confirmed_at ? { state: "connected" } : { state: "waiting", code: row.code, expiresAt: row.code_expires_at };
}

type ScreenRow = { id: string; name: string; last_seen_at: string | null; confirmed_at: string };
const SCREEN = "id, name, last_seen_at, confirmed_at";
const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "long" });

function hostTv(row: ScreenRow, now: Date): HostTv {
  const seen = Date.parse(row.last_seen_at ?? row.confirmed_at);
  const on = now.getTime() - seen <= ON_MS;
  return { id: row.id, name: row.name, on, seen: on ? "On now" : `Last on ${day.format(seen)}` };
}

/**
 * Connect whichever TV is holding these five. The update only matches cards
 * still waiting and in date, so two taps at once can't both win. Null = no TV.
 */
export async function connectTv(sb: SupabaseClient, { code, userId, now }: { code: string; userId: string; now: Date }): Promise<HostTv | null> {
  const at = now.toISOString();
  const { data, error } = await sb.from(TABLE).update({ confirmed_by: userId, confirmed_at: at, address_hash: null })
    .eq("code", code).is("confirmed_at", null).is("forgotten_at", null).gt("code_expires_at", at).select(SCREEN).maybeSingle();
  if (error) throw new TvDbError("connecting", error);
  return data ? hostTv(data as ScreenRow, now) : null;
}

export async function listTvs(sb: SupabaseClient, now: Date): Promise<HostTv[]> {
  const { data, error } = await sb.from(TABLE).select(SCREEN).not("confirmed_at", "is", null).is("forgotten_at", null)
    .order("confirmed_at", { ascending: false });
  if (error) throw new TvDbError("listing TVs", error);
  return (data as ScreenRow[]).map((row) => hostTv(row, now));
}

export async function forgetTv(sb: SupabaseClient, id: string, now: Date): Promise<void> {
  const { error } = await sb.from(TABLE).update({ forgotten_at: now.toISOString() }).eq("id", id).is("forgotten_at", null);
  if (error) throw new TvDbError("forgetting the TV", error);
}

/**
 * One of a host's ten goes in ten minutes, taken before the cards are checked so
 * that lots of guesses at once can't slip past. Hand it back if the cards were
 * right: only wrong ones count. "limited" = none left; "unknown" = couldn't
 * tell, which must be treated as no.
 */
export async function takeTry(sb: SupabaseClient, userId: string, now: Date): Promise<{ handBack: () => Promise<void> } | "limited" | "unknown"> {
  const window = Math.floor(now.getTime() / TRY_WINDOW_MS);
  const slots = Array.from({ length: TRIES_PER_WINDOW }, (_, i) => `${userId}:${window}#${i + 1}`);
  const used = await fetchPushSendRefs(sb, "tv-try", slots);
  if (used.error) return "unknown";
  for (const slot of slots.filter((s) => !used.refs.has(s))) {
    const claim = await claimPushSend(sb, "tv-try", slot);
    if (claim.status === "error") return "unknown";
    if (claim.status === "claimed") {
      return {
        handBack: async () => {
          const problem = await releasePushSend(sb, "tv-try", slot);
          if (problem) console.error("[tv] couldn't hand a try back", problem);
        },
      };
    }
  }
  return "limited";
}
