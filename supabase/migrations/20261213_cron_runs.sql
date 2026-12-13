-- STATUS: NOT YET APPLIED — review before running.
--
-- Backlog item F5: alert Toby when a scheduled job fails. Auto-confirm and
-- payment reminders run on their own; if one fails, nobody finds out until
-- a game doesn't get confirmed.
--
-- What it does, in plain English:
--   * Creates `cron_runs`, a tiny table with exactly one row per cron job
--     name, recording the last time it ran and whether it succeeded. The
--     Admin page reads it to show "Last run: OK, 08:00" (or "FAILED, 08:00
--     — <error>").
--   * The three cron routes (poll-housekeeping, settlement-reminders,
--     weekly-backup — see src/app/api/cron/*/route.ts) upsert their own row
--     after every run, success or failure, via the shared helper
--     src/lib/cron-run.ts. The write always goes through the service-role
--     client, which bypasses RLS, so no ordinary account ever needs write
--     access.
--   * RLS: admin-only SELECT, same pattern as payment_claims / live_games
--     (`public.current_user_is_admin()`, defined in create_polls.sql — apply
--     that one first if it hasn't been already). No INSERT/UPDATE/DELETE
--     policy is added for `authenticated` or `anon` — RLS defaults to deny
--     when no policy matches, and the only writer (the cron routes, via the
--     service-role key) bypasses RLS entirely, same reasoning as A4's
--     `backups` bucket migration.
--
-- Until this migration is applied, `cron_runs` doesn't exist anywhere: the
-- cron routes' recordCronRun() catches that and logs it rather than
-- throwing (recording run history is a nice-to-have, never something that
-- should break an otherwise-successful cron job), and the Admin page's
-- "Last run" section fails soft to a neutral note instead of crashing.
--
-- Safe to re-run: CREATE TABLE IF NOT EXISTS, and every policy is dropped
-- (IF EXISTS) before it's created. Runs as one transaction.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.cron_runs (
  job         TEXT PRIMARY KEY,
  last_run_at TIMESTAMPTZ NOT NULL,
  ok          BOOLEAN NOT NULL,
  error       TEXT
);

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.cron_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cron_runs_select_admin" ON public.cron_runs;

CREATE POLICY "cron_runs_select_admin"
  ON public.cron_runs FOR SELECT TO authenticated
  USING ((SELECT public.current_user_is_admin()));

-- No INSERT/UPDATE/DELETE policy for `authenticated` or `anon` on purpose —
-- only the service-role key (used server-side by the cron routes
-- themselves) ever writes to this table.

-- ---- TABLE GRANTS ----------------------------------------------------------
-- Strip the project's default grants, then give back only what's needed.
-- RLS above still decides which authenticated users may read.

REVOKE ALL ON TABLE public.cron_runs FROM PUBLIC;
REVOKE ALL ON TABLE public.cron_runs FROM anon;
REVOKE ALL ON TABLE public.cron_runs FROM authenticated;

GRANT SELECT ON TABLE public.cron_runs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cron_runs TO service_role;

COMMIT;
