// Weekly visit-cleanup cron — backlog G4 ("Visit records kept forever, no
// auto-delete").
//
// What it does: deletes rows from `site_visits` older than 6 months. This
// table is an analytics/visit log (see supabase/migrations/create_site_visits.sql)
// — it never holds game, player, or payment data, so pruning it carries no
// money or history risk, only trims what Site Activity has to read.
//
// Trigger: Vercel Cron, Sundays at 03:00 UTC — see vercel.json. Accepts GET
// too so curl-driven testing is trivial, same as the other cron routes.
//
// Auth: same shared-secret gate as every other cron route — see
// src/lib/cron-auth.ts. Missing secret = 500, mismatched token = 401.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { requireCronAuth } from "@/lib/cron-auth";
import { recordCronRun, tryCreateServiceClient } from "@/lib/cron-run";
import { alertAdmins } from "@/lib/admin-alert";

export const dynamic = "force-dynamic";

const JOB_NAME = "visit-cleanup";

const MAX_AGE_MONTHS = 6;

async function runCleanup() {
  const sb = createSupabaseServiceClient();

  const cutoff = new Date();
  cutoff.setUTCMonth(cutoff.getUTCMonth() - MAX_AGE_MONTHS);
  const cutoffIso = cutoff.toISOString();

  const { data, error } = await sb
    .from("site_visits")
    .delete()
    .lt("visited_at", cutoffIso)
    .select("id");
  if (error) {
    throw new Error(`delete site_visits: ${error.message}`);
  }

  return { cutoff: cutoffIso, deleted: data?.length ?? 0 };
}

async function handle(req: NextRequest) {
  const auth = requireCronAuth(req);
  if (auth) return auth;
  try {
    const summary = await runCleanup();
    const sb = tryCreateServiceClient();
    if (sb) await recordCronRun(sb, JOB_NAME, { ok: true });
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[visit-cleanup] failed", err);
    const sb = tryCreateServiceClient();
    if (sb) await recordCronRun(sb, JOB_NAME, { ok: false, error: message });
    try {
      await alertAdmins("Scheduled job failed", `${JOB_NAME}: ${message}`);
    } catch (alertErr) {
      console.error("[visit-cleanup] admin alert failed", alertErr);
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}

export async function POST(req: NextRequest) {
  return handle(req);
}
