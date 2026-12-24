// POST /api/signup/check-existing-player   body: none
//
// Alerts Toby when a signed-in account's player name matches a real player
// in existing game history (backlog A3). The signup page's own uniqueness
// pre-check (user_directory) only stops two ACCOUNTS racing for the same
// name — it says nothing about a brand-new account being first to claim a
// real player's pre-existing, account-less identity (someone who played
// before but never signed up). Question I6 answered "just alert Toby, no
// approval gate", so this only alerts — it never blocks the signup.
//
// Called fire-and-forget, right after a successful signup or login, from a
// page that already has a session: the user id comes from that session's
// own cookie, never a client-supplied name, so it can't be spoofed into
// alerting about someone else.
//
// Idempotent per user (push_sends "player-claim-alert", ref = user id):
// player_name is locked at signup (20261211_lock_player_names.sql) and
// never changes, so once a user's name has been checked there's nothing new
// to find later — later calls (e.g. every subsequent login) short-circuit
// on the duplicate claim without re-querying game history.

import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createGroupClient, GROUP_ONE } from "@/lib/groups/service";
import { alertAdmins } from "@/lib/admin-alert";
import { claimPushSend } from "@/lib/push-sends";
import { SHARED_DATA_TAG } from "@/lib/shared-data-tag";
import { escapeIlike } from "@/lib/sql-escape";

export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest) {
  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user) {
    return NextResponse.json({ ok: false, error: "Please log in first." }, { status: 401 });
  }

  const { data: me } = await sb
    .from("users")
    .select("player_name")
    .eq("user_id", user.id)
    // Made to join another group: nothing to do with a player here of the same name.
    .eq("outside", false)
    .maybeSingle();
  const playerName = (me as { player_name: string | null } | null)?.player_name?.trim();
  if (!playerName) return NextResponse.json({ ok: true, alerted: false });

  // Claim before looking anything up: a duplicate means this user was
  // already checked (name is locked, so the answer can't have changed).
  // Only Toby's group needs this. Anywhere else, a name that's played before waits for the host's yes.
  const svc = createGroupClient(GROUP_ONE);
  const claim = await claimPushSend(svc, "player-claim-alert", user.id);
  if (claim.status !== "claimed") {
    return NextResponse.json({ ok: true, alerted: false });
  }
  // Their first time in: they count as being on the app from now on.
  revalidateTag(SHARED_DATA_TAG, { expire: 0 });

  // A one-night guest isn't an existing player: someone signing up with a
  // guest's name hasn't claimed any history. (Before the is_guest column
  // exists the filter errors with 42703, so ask again without it.)
  const lookup = (excludeGuests: boolean) => {
    const q = sb
      .from("game_players")
      .select("game_id")
      .ilike("player_name", escapeIlike(playerName))
      .limit(50);
    return excludeGuests ? q.eq("is_guest", false) : q;
  };
  let { data: matches, error } = await lookup(true);
  if (error?.code === "42703") ({ data: matches, error } = await lookup(false));
  if (error) {
    console.warn("[check-existing-player] game_players lookup failed:", error.message);
    return NextResponse.json({ ok: true, alerted: false });
  }

  const gameCount = new Set((matches ?? []).map((r) => (r as { game_id: string }).game_id)).size;
  if (gameCount === 0) return NextResponse.json({ ok: true, alerted: false });

  await alertAdmins(
    "New signup claimed an existing player",
    `"${playerName}" has played ${gameCount} night${gameCount === 1 ? "" : "s"}. If this isn't the same person, ask them to pick a different name.`,
  );

  return NextResponse.json({ ok: true, alerted: true });
}
