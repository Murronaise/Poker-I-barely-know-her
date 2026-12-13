// Shared helper for recording cron job outcomes — backlog F5 ("Last run: OK,
// 08:00" on Admin).
//
// Writes one row per job name to `cron_runs` (see
// supabase/migrations/20261213_cron_runs.sql — STATUS: NOT YET APPLIED, same
// as A4's backups-bucket migration). Until that migration is applied in a
// given environment, the table doesn't exist, so this must never throw:
// recording run history is a nice-to-have, never something that should break
// a cron job that otherwise succeeded, or mask the real error of one that
// failed.

import { createSupabaseServiceClient } from "@/lib/supabase/service";
import type { SupabaseClient } from "@supabase/supabase-js";

export type CronRunResult = { ok: boolean; error?: string };

/**
 * createSupabaseServiceClient(), but never throws — for the outer
 * try/catch safety net in a cron route, where failing to get a client for
 * bookkeeping must not stop the error response it's reported alongside.
 */
export function tryCreateServiceClient(): SupabaseClient | null {
  try {
    return createSupabaseServiceClient();
  } catch (err) {
    console.error("[cron-run] service client unavailable:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Upserts the single row for `job` (one row per job name, keyed by `job`).
 * Pass the service-role client — cron routes run with no logged-in user, and
 * RLS on `cron_runs` only grants SELECT to admins, nobody writes.
 */
export async function recordCronRun(
  sb: SupabaseClient,
  job: string,
  result: CronRunResult,
): Promise<void> {
  try {
    const { error } = await sb.from("cron_runs").upsert(
      {
        job,
        last_run_at: new Date().toISOString(),
        ok: result.ok,
        // Cap length: this is a nice-to-have status line, not a log store.
        error: result.ok ? null : (result.error ?? "unknown error").slice(0, 2000),
      },
      { onConflict: "job" },
    );
    if (error) {
      // Most likely cause in any environment today: the migration hasn't
      // been applied yet, so the table doesn't exist. Log and move on.
      console.error(`[cron-run] recording "${job}" failed (migration applied?):`, error.message);
    }
  } catch (err) {
    console.error(`[cron-run] recording "${job}" failed:`, err instanceof Error ? err.message : err);
  }
}
