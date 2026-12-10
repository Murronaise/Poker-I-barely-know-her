// POST /api/push/vote-reminder   body: { dryRun?: boolean, force?: boolean }
//
// Admin "Send push reminder" on /games/poll: a general "go vote" push to
// everyone who has the app (phone-app token or website push subscription)
// and has NOT voted (yes/maybe) on any upcoming date of a still-open poll.
//
// dryRun returns the counts without sending or recording anything.
// Double-send guard: refuses with 409 if one went out in the last 12 hours,
// unless force:true. Each send is a push_sends row (kind "vote-reminder",
// ref = send timestamp, since (kind, ref) is the primary key); sent_at is
// what the guard reads.
//
// Auth: the caller's cookie session, admin only.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { sendPushToUsers } from "@/lib/push";
import { claimPushSend, releasePushSend, reachablePushUserIds, todayIsoLondon } from "@/lib/push-sends";
import { DEFAULT_MIN_PLAYERS } from "@/lib/polls";
import {
  VOTE_REMINDER_TITLE,
  collectVoters,
  splitByVoted,
  voteReminderPushBody,
} from "@/lib/poll-reminder";

export const dynamic = "force-dynamic";

const COOLDOWN_MS = 12 * 60 * 60 * 1000;

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(req: NextRequest) {
  const userClient = await createSupabaseServerClient();
  const { data: authData } = await userClient.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(userClient, user.email))) return fail(403, "admin only");

  const body = (await req.json().catch(() => null)) as { dryRun?: unknown; force?: unknown } | null;
  const dryRun = body?.dryRun === true;
  const force = body?.force === true;

  let sb: ReturnType<typeof createSupabaseServiceClient>;
  try {
    sb = createSupabaseServiceClient();
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }

  // ---- Last send (double-send guard) ---------------------------------------------
  const { data: lastRows, error: lastErr } = await sb
    .from("push_sends")
    .select("sent_at")
    .eq("kind", "vote-reminder")
    .gte("sent_at", new Date(Date.now() - COOLDOWN_MS).toISOString())
    .order("sent_at", { ascending: false })
    .limit(1);
  if (lastErr) return fail(500, `last send check: ${lastErr.message}`);
  const recentlySentAt = (lastRows?.[0] as { sent_at: string } | undefined)?.sent_at ?? null;

  // ---- Upcoming options in open polls ---------------------------------------------
  const { data: openPolls, error: pollsErr } = await sb.from("polls").select("id").eq("status", "open");
  if (pollsErr) return fail(500, `polls fetch: ${pollsErr.message}`);
  const pollIds = ((openPolls ?? []) as { id: string }[]).map((p) => p.id);

  let upcomingIds = new Set<string>();
  if (pollIds.length > 0) {
    const { data: opts, error: optsErr } = await sb
      .from("poll_options")
      .select("id")
      .in("poll_id", pollIds)
      .gte("game_date", todayIsoLondon());
    if (optsErr) return fail(500, `options fetch: ${optsErr.message}`);
    upcomingIds = new Set(((opts ?? []) as { id: string }[]).map((o) => o.id));
  }

  let voted = new Set<string>();
  if (upcomingIds.size > 0) {
    const { data: rsvpRows, error: rsvpErr } = await sb
      .from("rsvps")
      .select("poll_option_id, user_id, response")
      .in("poll_option_id", Array.from(upcomingIds));
    if (rsvpErr) return fail(500, `rsvps fetch: ${rsvpErr.message}`);
    voted = collectVoters(
      (rsvpRows ?? []) as { poll_option_id: string; user_id: string; response: string }[],
      upcomingIds,
    );
  }

  // ---- Who has the app, minus voters ----------------------------------------------
  let reachable: string[];
  try {
    reachable = await reachablePushUserIds(sb);
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }
  const { recipients, skippedVoted } = splitByVoted(reachable, voted);

  // Registered players with no app can only be reached on WhatsApp.
  const { count: playerCount } = await sb
    .from("user_directory")
    .select("user_id", { count: "exact", head: true });
  const noApp = Math.max(0, (playerCount ?? 0) - reachable.length);

  if (dryRun) {
    return NextResponse.json({
      ok: true,
      dryRun: true,
      sent: 0,
      toSend: recipients.length,
      skippedVoted,
      noApp,
      recentlySentAt,
    });
  }

  if (recentlySentAt && !force) {
    return NextResponse.json(
      {
        ok: false,
        error: "A vote reminder already went out in the last 12 hours. Send again anyway?",
        recentlySentAt,
        canForce: true,
      },
      { status: 409 },
    );
  }

  if (recipients.length === 0) {
    return NextResponse.json({ ok: true, sent: 0, skippedVoted, noApp });
  }

  const ref = new Date().toISOString();
  const claim = await claimPushSend(sb, "vote-reminder", ref);
  if (claim.status !== "claimed") {
    return fail(claim.status === "duplicate" ? 409 : 503, claim.status === "error" ? claim.error : "already sending");
  }

  const result = await sendPushToUsers(recipients, {
    title: VOTE_REMINDER_TITLE,
    body: voteReminderPushBody(DEFAULT_MIN_PLAYERS),
    url: "/",
    webUrl: "/games/poll",
    type: "rsvp-reminder",
  });
  if (result.errors.length > 0) console.error("[push/vote-reminder] send errors", result.errors);
  // Nothing delivered at all: free the guard so the admin can retry.
  if (result.sent === 0 && result.errors.length > 0) await releasePushSend(sb, "vote-reminder", ref);

  return NextResponse.json({
    ok: true,
    sent: result.sent,
    skippedVoted,
    noApp,
    ...(result.errors.length > 0 ? { errors: result.errors } : {}),
  });
}
