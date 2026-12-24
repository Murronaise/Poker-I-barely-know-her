// POST /api/push/test
//
// Sends a test notification to the caller's own registered devices. Called
// by the companion phone app right after it turns notifications on.
//
// Auth: the app has no site cookies, so it sends its Supabase access token
// as `Authorization: Bearer <access_token>`. We verify it with a plain
// anon-key supabase-js client (auth.getUser(token) round-trips to Supabase
// Auth, so expired / revoked tokens are rejected).
//
// Response: { ok: true, sent: <devices> } on success, otherwise
// { ok: false, error: "<message>" } with a non-2xx status.

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendPushToUsers } from "@/lib/push";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const header = req.headers.get("authorization") ?? "";
  const accessToken = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  if (!accessToken) {
    return NextResponse.json(
      { ok: false, error: "Missing bearer token" },
      { status: 401 },
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured on the server" },
      { status: 500 },
    );
  }

  const supabase = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { data: authData, error: authErr } = await supabase.auth.getUser(accessToken);
  const user = authData?.user;
  if (authErr || !user) {
    return NextResponse.json(
      { ok: false, error: "Invalid or expired session" },
      { status: 401 },
    );
  }

  const result = await sendPushToUsers([user.id], {
    title: "Notifications are on",
    body: "You'll get a heads-up before each game weekend.",
    url: "/",
    webUrl: "/account",
  }, createSupabaseServiceClient());

  if (result.sent === 0) {
    if (result.errors.length > 0) {
      console.error("[push/test] send failed", result.errors);
      return NextResponse.json(
        { ok: false, error: `Couldn't send the test notification: ${result.errors[0]}` },
        { status: 502 },
      );
    }
    return NextResponse.json(
      { ok: false, error: "No devices registered for this account" },
      { status: 404 },
    );
  }

  return NextResponse.json({
    ok: true,
    sent: result.sent,
    ...(result.errors.length > 0 ? { errors: result.errors } : {}),
  });
}
