-- STATUS: NOT YET APPLIED (Q5, 15 Dec 2026) — needs Toby's go-ahead first.
--
-- What it does, in plain English:
--   * Creates `app_settings`, a tiny "settings drawer": one row per setting
--     name, holding its value. The first (and so far only) setting is
--     'auto_confirm' — how many "yes" votes lock a game night in, and how many
--     days ahead the daily job looks. The Admin > Auto-confirm page edits it
--     and the daily poll-housekeeping job reads it.
--   * RLS: admins can read it; nobody can write from the browser. Saving goes
--     through the server (service-role key), which bypasses RLS — same
--     pattern as `cron_runs`.
--
-- Until this is applied nothing breaks: the app falls back to the built-in
-- defaults (4 yes votes, 7 days) and the Admin page says the settings drawer
-- isn't set up yet.
--
-- Safe to re-run. Runs as one transaction.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.app_settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_select_admin" ON public.app_settings;

CREATE POLICY "app_settings_select_admin"
  ON public.app_settings FOR SELECT TO authenticated
  USING ((SELECT public.current_user_is_admin()));

REVOKE ALL ON TABLE public.app_settings FROM PUBLIC;
REVOKE ALL ON TABLE public.app_settings FROM anon;
REVOKE ALL ON TABLE public.app_settings FROM authenticated;

GRANT SELECT ON TABLE public.app_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.app_settings TO service_role;

COMMIT;
