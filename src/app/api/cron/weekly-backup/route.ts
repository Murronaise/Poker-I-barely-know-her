// Weekly backup cron — backlog A4.
//
// What it does: builds the same "export everything" zip as the admin
// button (src/lib/export-everything.ts — one CSV per table, every row,
// every column, plus profile photos up to a size cap) and uploads it to the private `backups` Supabase Storage
// bucket, named `poker-tracker-backup-<ISO-date>.zip`. Keeps only the last
// 8 weekly backups: when the 9th upload lands, the oldest is deleted so
// storage doesn't grow forever.
//
// Why Storage and not, say, email: there's no outbound-email setup in this
// app, and Storage gives Toby (or any admin) a place to pull a past backup
// from directly if the live database is ever lost. The `backups` bucket is
// NOT public (see supabase/migrations for the not-yet-applied lockdown
// migration) — only the service role (this cron) and an admin's own SELECT
// can read it.
//
// Trigger: Vercel Cron, Sundays at 02:00 UTC (before the poll-housekeeping
// 08:00 run) — see vercel.json. Accepts GET too so curl-driven testing is
// trivial, same as the other cron routes.
//
// Auth: same shared-secret gate as every other cron route — see
// src/lib/cron-auth.ts. Missing secret = 500, mismatched token = 401.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { requireCronAuth } from "@/lib/cron-auth";
import { buildBackupZip, backupFileName } from "@/lib/export-everything";
import { recordCronRun, tryCreateServiceClient } from "@/lib/cron-run";
import { alertAdmins } from "@/lib/admin-alert";

export const dynamic = "force-dynamic";

const JOB_NAME = "weekly-backup";

const BUCKET = "backups";
const KEEP = 8;

async function runBackup() {
  const sb = createSupabaseServiceClient();
  const fileName = backupFileName();

  const upload = async (avatars: boolean) =>
    sb.storage.from(BUCKET).upload(fileName, await buildBackupZip(sb, { avatars }), {
      contentType: "application/zip",
      upsert: true, // a second run on the same UTC day replaces, doesn't duplicate
    });

  let { error: uploadErr } = await upload(true);
  // The photos must never cost us the data: retry without them.
  if (uploadErr) {
    console.error("[weekly-backup] upload with photos failed, retrying without", uploadErr);
    ({ error: uploadErr } = await upload(false));
  }
  if (uploadErr) {
    throw new Error(`upload ${fileName}: ${uploadErr.message}`);
  }

  // Prune down to the last KEEP backups by filename — the ISO-date prefix
  // means lexical order is chronological order.
  const { data: listing, error: listErr } = await sb.storage.from(BUCKET).list("", {
    limit: 1000,
    sortBy: { column: "name", order: "asc" },
  });
  if (listErr) {
    throw new Error(`list ${BUCKET}: ${listErr.message}`);
  }
  const names = (listing ?? [])
    .map((f) => f.name)
    .filter((name) => name.startsWith("poker-tracker-backup-") && name.endsWith(".zip"))
    .sort();
  const toDelete = names.slice(0, Math.max(0, names.length - KEEP));
  let deleted: string[] = [];
  if (toDelete.length > 0) {
    const { error: removeErr } = await sb.storage.from(BUCKET).remove(toDelete);
    if (removeErr) {
      throw new Error(`prune ${BUCKET}: ${removeErr.message}`);
    }
    deleted = toDelete;
  }

  return { uploaded: fileName, kept: names.length - deleted.length, deleted };
}

async function handle(req: NextRequest) {
  const auth = requireCronAuth(req);
  if (auth) return auth;
  try {
    const summary = await runBackup();
    const sb = tryCreateServiceClient();
    if (sb) await recordCronRun(sb, JOB_NAME, { ok: true });
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[weekly-backup] failed", err);
    const sb = tryCreateServiceClient();
    if (sb) await recordCronRun(sb, JOB_NAME, { ok: false, error: message });
    try {
      await alertAdmins("Scheduled job failed", `${JOB_NAME}: ${message}`);
    } catch (alertErr) {
      console.error("[weekly-backup] admin alert failed", alertErr);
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
