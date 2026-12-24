// POST /api/feedback   body: { message: string, category?: "bug" | "idea" | "other" | null }
//
// "Send feedback" (FB1). A signed-in player sends a short message to the
// hosts. The row is named: it carries the sender's account and their player
// name, read from their own `users` row on the server (never taken from the
// request body).
//
// The insert uses the caller's own cookie session, so the row-level security
// rule on `feedback` (insert only as yourself, only as "new") is the real
// guard. The per-player throttle and the notification need the service-role
// client, because players can't read the table.
//
// After the row is saved, every admin gets a push ("New feedback from X").
// The push is best effort: if it fails the feedback is still saved and the
// player still sees success.
//
// Until supabase/migrations/20261215_feedback.sql is applied the table doesn't
// exist; that returns a friendly 503 rather than a raw database error.
//
// Responses: { ok: true } or { ok: false, error } with a 4xx/5xx status.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { OWN_LOGIN } from "@/lib/groups/here";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { resolveAdminUserIds } from "@/lib/admin-alert";
import { sendPushToUsers } from "@/lib/push";
import {
  FEEDBACK_HOURLY_LIMIT,
  feedbackPushCopy,
  isMissingFeedbackTable,
  validateFeedback,
} from "@/lib/feedback";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "Log in to send feedback.");

  const input = validateFeedback(await req.json().catch(() => null));
  if (!input) return fail(400, "Write a message first (up to 2,000 characters).");

  // The sender's name always comes from their own account row.
  const { data: profile } = await sb
    .from("users")
    .select("player_name")
    .eq("user_id", user.id)
    .setHeader(...OWN_LOGIN)
    .maybeSingle();
  const playerName = typeof profile?.player_name === "string" ? profile.player_name : "";
  if (!playerName) return fail(403, "Your account isn't linked to a player name yet, so feedback can't be sent.");

  // Throttle: players can't read the table, so count with the service client.
  let svc: ReturnType<typeof createSupabaseServiceClient> | null = null;
  try {
    svc = createSupabaseServiceClient();
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count, error } = await svc
      .from("feedback")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", since);
    if (isMissingFeedbackTable(error)) {
      return fail(503, "Feedback isn't switched on yet. Please try again soon.");
    }
    if (!error && (count ?? 0) >= FEEDBACK_HOURLY_LIMIT) {
      return fail(429, "You've sent a few messages already. Give it a little while, then try again.");
    }
  } catch (err) {
    // No service key: skip the throttle, the insert below is still protected by RLS.
    console.error("[feedback] throttle check skipped", err);
  }

  const { error: insertError } = await sb.from("feedback").insert({
    user_id: user.id,
    player_name: playerName,
    message: input.message,
    category: input.category,
  });
  if (insertError) {
    if (isMissingFeedbackTable(insertError)) {
      return fail(503, "Feedback isn't switched on yet. Please try again soon.");
    }
    console.error("[feedback] insert failed", insertError);
    return fail(500, "Couldn't send that. Nothing was sent, so please try again.");
  }

  // Tell the admins. Never lets a push problem turn a saved message into an error.
  try {
    const adminIds = (await resolveAdminUserIds()).filter((id) => id !== user.id);
    if (adminIds.length > 0) {
      const { title, body } = feedbackPushCopy(playerName, input.message, input.category);
      const result = await sendPushToUsers(adminIds, {
        title,
        body,
        url: "/admin",
        webUrl: "/admin/feedback",
      }, svc ?? createSupabaseServiceClient());
      if (result.sent === 0 && result.errors.length > 0) {
        console.error("[feedback] push failed", result.errors);
      }
    }
  } catch (err) {
    console.error("[feedback] push failed", err);
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
