-- STATUS: APPLIED - recorded in the live migration history as version 20261203202048.
-- ============================================================================
-- RLS for public.players and public.game_records
-- ----------------------------------------------------------------------------
-- Resolves the Security Advisor ERROR "RLS Disabled in Public" on both
-- tables. With RLS off, anyone holding the public anon key (it ships in the
-- website's JS) could insert, rename, overwrite or delete roster rows.
--
-- harden_rls.sql already describes policies for these two tables, but it
-- was never applied to the live project — this file is the narrow, current
-- version of just that part. It uses the same policy names, so running
-- either file after the other leaves exactly one set of policies.
--
-- Who touches these tables (audited Dec 2026):
--
--   players  — read everywhere: dashboard, live game (/games/[id], incl. the
--              TV view), game create, games list, history detail, poll,
--              leaderboards, players roster, profile, recap, account,
--              NavBar, HistoryActions edit modal, and the phone app's
--              calendar. Many of these use the anon key with no session,
--              so SELECT has to stay public.
--            — written in exactly two places:
--              * /players/new   INSERT a new roster row       → admin
--              * /profile/[p]   UPSERT own avatar_url         → owner or admin
--                (UI gates this on "owner or admin"; owner = the signed-in
--                 user whose users.player_name matches players.name,
--                 case-insensitive — same rule harden_rls.sql used)
--            — never deleted by the app.
--
--   game_records — not referenced anywhere in the web app or phone app and
--              empty. Legacy table, superseded by games / game_players.
--              Locked to admins only, no public read.
--
-- Admin = public.current_user_is_admin() (see create_polls.sql), i.e.
-- users.is_admin = true for auth.uid(). The service-role client bypasses
-- RLS, so server routes / cron are unaffected.
--
-- Write policies are scoped TO authenticated so anonymous requests are
-- rejected without evaluating anything. Function calls are wrapped in
-- (SELECT …) so Postgres evaluates them once per statement, not per row.
--
-- Policies are created before RLS is switched on, so there's no moment
-- where RLS is on with no SELECT policy (which would blank every avatar).
--
-- Run in Supabase SQL Editor or via apply_migration. Idempotent — safe to
-- re-run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. public.players
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "players_select_all"            ON public.players;
DROP POLICY IF EXISTS "players_insert_admin_or_owner" ON public.players;
DROP POLICY IF EXISTS "players_update_admin_or_owner" ON public.players;
DROP POLICY IF EXISTS "players_delete_admin"          ON public.players;

-- Read: everyone, signed in or not.
CREATE POLICY "players_select_all"
  ON public.players FOR SELECT
  TO anon, authenticated
  USING (true);

-- Insert: admins (Add Player), or a signed-in user creating the row for
-- their own player name (first avatar upload on their profile — the upsert
-- takes the INSERT path when no row exists yet).
CREATE POLICY "players_insert_admin_or_owner"
  ON public.players FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT public.current_user_is_admin())
    OR EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = (SELECT auth.uid())
        AND lower(u.player_name) = lower(players.name)
    )
  );

-- Update: admins, or the owner changing their own row. WITH CHECK repeats
-- the rule so an owner can't rename their row onto someone else's name.
CREATE POLICY "players_update_admin_or_owner"
  ON public.players FOR UPDATE
  TO authenticated
  USING (
    (SELECT public.current_user_is_admin())
    OR EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = (SELECT auth.uid())
        AND lower(u.player_name) = lower(players.name)
    )
  )
  WITH CHECK (
    (SELECT public.current_user_is_admin())
    OR EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = (SELECT auth.uid())
        AND lower(u.player_name) = lower(players.name)
    )
  );

-- Delete: admins only. Nothing in the app deletes players today; this just
-- keeps the door shut for everyone else.
CREATE POLICY "players_delete_admin"
  ON public.players FOR DELETE
  TO authenticated
  USING ((SELECT public.current_user_is_admin()));

ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 2. public.game_records
-- ----------------------------------------------------------------------------
-- Unused legacy table: admins only, for everything (including reads).
DROP POLICY IF EXISTS "game_records_admin_all" ON public.game_records;

CREATE POLICY "game_records_admin_all"
  ON public.game_records FOR ALL
  TO authenticated
  USING ((SELECT public.current_user_is_admin()))
  WITH CHECK ((SELECT public.current_user_is_admin()));

ALTER TABLE public.game_records ENABLE ROW LEVEL SECURITY;
