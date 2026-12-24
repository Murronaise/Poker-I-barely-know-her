// POST /api/rsvp/quick   body: { token, response: "yes" | "no", date? }
//
// One-tap RSVP from a notification's "I'm in" / "I'm out" buttons. Called by
// the service worker (public/sw.js), which has no session cookie, so the auth
// is the signed token the push carried (src/lib/rsvp-action-token.ts): it
// names the user and the calendar options (poll_options ids) it may answer,
// and expires after the game date (8 days at most).
//
// `date` (YYYY-MM-DD) narrows the answer to the token's options on that night
// (the /rsvp page, when a link covers several). Without it every date in the
// token is answered, which is what the notification's buttons want.
//
// Writes the same rsvps rows the calendar page does (one per option, upsert
// on (poll_option_id, user_id)). Options whose date has passed are skipped.
// Replies { ok, response, dates, inCount, told } so the worker can confirm. `told` is "Toby will be
// told." when they've just pulled out of a locked-in night, or null.

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEXT_GAME_TAG } from "@/lib/shared-data-tag";
import { groupOfAnswerLink } from "@/lib/groups/who";
import { noteChanges } from "@/lib/night-changes";
import { verifyRsvpActionToken } from "@/lib/rsvp-action-token";
import { whoWillBeTold } from "@/lib/rsvp-client";
import { todayIsoLondon } from "@/lib/push-sends";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { token?: unknown; response?: unknown; date?: unknown }
    | null;
  const response = body?.response;
  if (response !== "yes" && response !== "no") return fail(400, "response must be yes or no");
  if (typeof body?.token !== "string") return fail(400, "token is required");
  const date = body.date;
  if (date !== undefined && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
    return fail(400, "date must be YYYY-MM-DD");
  }

  let verified: ReturnType<typeof verifyRsvpActionToken>;
  try {
    verified = verifyRsvpActionToken(body.token);
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }
  if (!verified.ok) {
    return fail(verified.error === "expired" ? 410 : 401, verified.error);
  }
  const { u: userId, o: optionIds } = verified.claims;

  let theirs: Awaited<ReturnType<typeof groupOfAnswerLink>>;
  try {
    theirs = await groupOfAnswerLink(userId, optionIds);
  } catch (err) {
    console.error("[rsvp/quick] couldn't check the link", err);
    return fail(503, "couldn't check that link, try again");
  }
  if (!theirs) return fail(410, "that link doesn't work any more");
  const { sb } = theirs;

  const { data: optionRows, error: optionsErr } = await sb
    .from("poll_options")
    .select("id, poll_id, game_date, start_time")
    .in("id", optionIds);
  if (optionsErr) return fail(500, `options fetch: ${optionsErr.message}`);
  const today = todayIsoLondon();
  let tokenOptions = (optionRows ?? []) as { id: string; poll_id: string; game_date: string; start_time: string }[];
  if (date !== undefined) {
    tokenOptions = tokenOptions.filter((o) => o.game_date === date);
    if (tokenOptions.length === 0) return fail(400, "that date isn't part of this link");
  }
  const options = tokenOptions.filter((o) => o.game_date >= today);
  if (options.length === 0) return fail(410, "those dates have passed");

  const { data: beforeRows, error: beforeErr } = await sb
    .from("rsvps")
    .select("poll_option_id, response")
    .eq("user_id", userId)
    .in(
      "poll_option_id",
      options.map((o) => o.id),
    );

  const { error: upsertErr } = await sb.from("rsvps").upsert(
    options.map((o) => ({
      poll_id: o.poll_id,
      poll_option_id: o.id,
      user_id: userId,
      response,
      // The server's saving this for them, so say it's their own vote.
      added_by: null,
    })),
    { onConflict: "poll_option_id,user_id" },
  );
  if (upsertErr) return fail(500, `rsvp save: ${upsertErr.message}`);
  revalidateTag(NEXT_GAME_TAG, { expire: 0 });

  let told: string | null = null;
  if (!beforeErr) {
    const before = new Map(((beforeRows ?? []) as { poll_option_id: string; response: string }[]).map((r) => [r.poll_option_id, r.response]));
    await noteChanges(sb, userId, options.map((o) => ({ optionId: o.id, before: before.get(o.id), after: response })));
    const pulledOutOf = response === "no" ? options.filter((o) => before.get(o.id) === "yes") : [];
    told = await whoWillBeTold(sb, userId, pulledOutOf);
  }

  // Head count for the confirmation: distinct users in on any of the dates answered.
  const dates = Array.from(new Set(options.map((o) => o.game_date))).sort();
  let inCount: number | null = null;
  const { data: yesRows, error: yesErr } = await sb
    .from("rsvps")
    .select("user_id")
    .in(
      "poll_option_id",
      options.map((o) => o.id),
    )
    .eq("response", "yes");
  if (!yesErr) {
    inCount = new Set(((yesRows ?? []) as { user_id: string }[]).map((r) => r.user_id)).size;
  }

  return NextResponse.json({ ok: true, response, dates, inCount, told });
}
