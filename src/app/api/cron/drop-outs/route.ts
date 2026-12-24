// The drop-out alert's timer (5.13). The database calls this once a minute, but only when someone's
// gone in or out of a locked-in night and it's time to look (supabase/migrations/20261222_drop_out_alerts.sql).
//
// It isn't one of the jobs in vercel.json, so it doesn't use CRON_SECRET. The database made its own
// key, and is asked whether the one we've been sent is right.

import { NextRequest, NextResponse } from "next/server";
import { checkDropOuts } from "@/lib/drop-outs";
import { forEachGroup, groupsWaiting } from "@/lib/groups/every";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const key = /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!key) return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });
  try {
    const sb = createSupabaseServiceClient();
    const { data: right, error } = await sb.rpc("is_drop_outs_timer", { p_key: key });
    if (error) throw new Error(`checking the key: ${error.message}`);
    if (right !== true) return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });

    // Each group's hosts hear about their own nights and nobody else's.
    const done = await forEachGroup((group) => checkDropOuts(group), { only: await groupsWaiting("drop-outs") });
    const errors = done.flatMap((d) => (d.error ? [d.error] : d.result!.errors));
    const nights = done.reduce((n, d) => n + (d.result?.nights ?? 0), 0);
    if (errors.length > 0) console.error("[drop-outs] some nights will be tried again:", errors.join("; "));
    return NextResponse.json({ ok: errors.length === 0, nights });
  } catch (err) {
    console.error("[drop-outs] failed", err);
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }
}
