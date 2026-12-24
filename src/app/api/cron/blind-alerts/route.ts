// The blinds alert's timer. The database calls this, at most every 15 seconds, when a game somebody's
// following has changed or a level has run out (supabase/migrations/20261227_blind_alerts.sql).
//
// It isn't one of the jobs in vercel.json, so it doesn't use CRON_SECRET. The database made its own
// key, and is asked whether the one we've been sent is right.

import { NextRequest, NextResponse } from "next/server";
import { checkBlindAlerts } from "@/lib/blind-alerts";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const key = /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!key) return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });
  try {
    const sb = createSupabaseServiceClient();
    const { data: right, error } = await sb.rpc("is_blind_alerts_timer", { p_key: key });
    if (error) throw new Error(`checking the key: ${error.message}`);
    if (right !== true) return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });

    const { told, errors } = await checkBlindAlerts(sb);
    if (errors.length > 0) console.error("[blind-alerts] some didn't go:", errors.join("; "));
    return NextResponse.json({ ok: errors.length === 0, told });
  } catch (err) {
    console.error("[blind-alerts] failed", err);
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }
}
