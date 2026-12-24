// Every morning (vercel.json): takes away the groups whose week is up. See removeClosedGroups.

import { NextRequest, NextResponse } from "next/server";
import { alertAdmins } from "@/lib/admin-alert";
import { requireCronAuth } from "@/lib/cron-auth";
import { recordCronRun, tryCreateServiceClient } from "@/lib/cron-run";
import { removeClosedGroups } from "@/lib/groups/joining-db";

export const dynamic = "force-dynamic";
const JOB = "closed-groups";

export async function GET(req: NextRequest) {
  const no = requireCronAuth(req);
  if (no) return no;
  const sb = tryCreateServiceClient();
  try {
    const removed = await removeClosedGroups();
    if (sb) await recordCronRun(sb, JOB, { ok: true });
    return NextResponse.json({ ok: true, removed });
  } catch (err) {
    const message = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
    console.error("[closed-groups] failed", err);
    if (sb) await recordCronRun(sb, JOB, { ok: false, error: message });
    await alertAdmins("Scheduled job failed", `${JOB}: ${message}`);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
