// Every morning (vercel.json): takes away the groups whose week is up, and hands over the ones
// whose host has disappeared. See removeClosedGroups and handOverGroups.

import { NextRequest, NextResponse } from "next/server";
import { alertAdmins } from "@/lib/admin-alert";
import { requireCronAuth } from "@/lib/cron-auth";
import { recordCronRun, tryCreateServiceClient } from "@/lib/cron-run";
import { handOverGroups, removeClosedGroups } from "@/lib/groups/joining-db";

export const dynamic = "force-dynamic";
const JOB = "closed-groups";

export async function GET(req: NextRequest) {
  const no = requireCronAuth(req);
  if (no) return no;
  const sb = tryCreateServiceClient();
  try {
    // One going wrong doesn't stop the other.
    const [closed, handed] = await Promise.allSettled([removeClosedGroups(), handOverGroups()]);
    if (closed.status === "rejected") throw closed.reason;
    if (handed.status === "rejected") throw handed.reason;
    if (sb) await recordCronRun(sb, JOB, { ok: true });
    return NextResponse.json({ ok: true, removed: closed.value, handedOver: handed.value });
  } catch (err) {
    const message = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
    console.error("[closed-groups] failed", err);
    if (sb) await recordCronRun(sb, JOB, { ok: false, error: message });
    await alertAdmins("Scheduled job failed", `${JOB}: ${message}`);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
