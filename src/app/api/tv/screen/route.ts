// The TV's own route. No login: it has a secret key it made itself, sent only in
// the x-tv-key header.
//
// POST  deals five cards to a new key.
// GET   says what to show. Nothing about the group until a host has tapped the
//       same five (api/tv/screens).

import { NextRequest, NextResponse } from "next/server";
import { withGroup } from "@/lib/groups/now";
import { createGroupClient } from "@/lib/groups/service";
import { SITE_URL } from "@/lib/og";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { cardsOf, clothOf, startingLook } from "@/lib/table-looks";
import { drawnRank } from "@/lib/tv-code";
import { dealTv, isTvKey, lookUpTv } from "@/lib/tv-screens";
import { qrPath } from "@/lib/qr-path";
import { whatToShow } from "@/lib/tv-show";
import type { TvCode } from "@/lib/tv-types";
import { TV_VERSION } from "@/lib/tv-version";

export const dynamic = "force-dynamic";

const reply = (body: object, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json({ v: TV_VERSION, ...body }, { status, headers: { "Cache-Control": "no-store", ...headers } });
const FAILED = "Something went wrong. Trying again.";

/** This computer, or one on the same home network, where the live site's address would be no use. */
const HOME = /^(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|\[::1\]|[a-z0-9-]+\.local)(:\d+)?$/i;

/** Where the big card's QR code goes. */
function connectUrl(req: NextRequest, code: string): string {
  const host = req.headers.get("host") ?? "";
  const origin = HOME.test(host) ? `${req.headers.get("x-forwarded-proto") === "https" ? "https" : "http"}://${host}` : SITE_URL;
  return `${origin}/tv/${code}`;
}

function codeAnswer(req: NextRequest, code: string, expiresAt: string, now: Date): TvCode {
  const look = startingLook(now, null);
  return {
    show: "code",
    cards: [...code].map(drawnRank),
    left: Math.max(0, Date.parse(expiresAt) - now.getTime()),
    qr: qrPath(connectUrl(req, code)),
    look: { cloth: clothOf(look), cards: cardsOf(look) },
  };
}

export async function GET(req: NextRequest) {
  const key = req.headers.get("x-tv-key");
  if (!isTvKey(key)) return reply({ show: "deal" });
  try {
    const sb = createSupabaseServiceClient();
    const now = new Date();
    const tv = await lookUpTv(sb, key, now);
    if (tv.state === "neither") return reply({ show: "deal" });
    if (tv.state === "waiting") return reply(codeAnswer(req, tv.code, tv.expiresAt, now));
    const { groupId } = tv;
    return reply(await withGroup(groupId, () => whatToShow(createGroupClient(groupId), groupId, now)));
  } catch (err) {
    console.error("[tv/screen] couldn't say what to show", err);
    return reply({ error: FAILED }, 503);
  }
}

export async function POST(req: NextRequest) {
  const key = req.headers.get("x-tv-key");
  if (!isTvKey(key)) return reply({ error: "That TV didn't say who it is." }, 400);
  // Vercel sets these itself, over anything the caller sent.
  const address = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  try {
    const now = new Date();
    const dealt = await dealTv(createSupabaseServiceClient(), { key, address, userAgent: req.headers.get("user-agent"), now });
    if (dealt.ok) return reply(codeAnswer(req, dealt.code, dealt.expiresAt, now));
    return reply({ error: dealt.error }, dealt.status, dealt.status === 429 ? { "Retry-After": String(dealt.retryAfter) } : {});
  } catch (err) {
    console.error("[tv/screen] couldn't deal", err);
    return reply({ error: FAILED }, 503);
  }
}
