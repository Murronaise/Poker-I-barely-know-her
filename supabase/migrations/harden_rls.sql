-- STATUS: RETIRED — NEVER APPLIED. DO NOT RUN.
--   * Sections 1-5 (table RLS, search_path, function grants) are covered,
--     in their current form, by later migrations such as
--     harden_players_game_records_rls.sql and harden_trigger_functions.sql.
--   * Section 6 (storage.objects) was removed on 11 Dec 2026: it would have
--     let any signed-in user replace any profile photo. Storage rules now
--     live in 20261211_storage_lockdown.sql (review item A1).
--   Kept only as a record of the original plan.
--
-- ============================================================================
-- Security advisor fixes — RLS, function search_path, SECURITY DEFINER perms
-- ----------------------------------------------------------------------------
-- Resolves the issues flagged by Supabase's Security Advisor:
--   * RLS disabled on public.players, public.games, public.game_records
--   * Function search_path mutable on touch_users_updated_at / touch_updated_at
--   * SECURITY DEFINER functions executable by PUBLIC / authenticated
--
-- The "leaked password protection disabled" warning is a Supabase Auth
-- setting (Authentication → Providers → Email → "Leaked password
-- protection") — toggle it on in the dashboard, no SQL fix.
--
-- The site_visits "RLS Always True" warning on INSERT is intentional:
-- anonymous visitors need to be able to log their visit. We're not loosening
-- any other access — SELECT remains admin-only, and the visitor identity
-- is server-derived from cookie/auth.uid() in the API route, not from
-- anything the client can spoof.
--
-- Run this in Supabase SQL Editor. Idempotent — safe to re-run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. public.players — RLS
-- ----------------------------------------------------------------------------
-- Read: public (every page renders names + avatars).
-- Write: admins, OR a signed-in user mutating *their own* player row
--        (matched by users.player_name = players.name, case-insensitive).
--        This is what the profile-page avatar upsert relies on.
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "players_select_all"             ON public.players;
DROP POLICY IF EXISTS "players_insert_admin_or_owner"  ON public.players;
DROP POLICY IF EXISTS "players_update_admin_or_owner"  ON public.players;
DROP POLICY IF EXISTS "players_delete_admin"           ON public.players;

CREATE POLICY "players_select_all"
  ON public.players FOR SELECT
  USING (true);

CREATE POLICY "players_insert_admin_or_owner"
  ON public.players FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = auth.uid()
        AND (u.is_admin = true OR lower(u.player_name) = lower(public.players.name))
    )
  );

CREATE POLICY "players_update_admin_or_owner"
  ON public.players FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = auth.uid()
        AND (u.is_admin = true OR lower(u.player_name) = lower(public.players.name))
    )
  );

CREATE POLICY "players_delete_admin"
  ON public.players FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = auth.uid() AND u.is_admin = true
    )
  );

-- ----------------------------------------------------------------------------
-- 2. public.games — RLS
-- ----------------------------------------------------------------------------
-- Currently unused by the app (game data lives in lib/historical-games.ts).
-- Lock down completely: admins only for everything. If the table is later
-- wired up for live use, these policies can be loosened.
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "games_admin_all" ON public.games;

CREATE POLICY "games_admin_all"
  ON public.games FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = auth.uid() AND u.is_admin = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = auth.uid() AND u.is_admin = true
    )
  );

-- ----------------------------------------------------------------------------
-- 3. public.game_records — RLS
-- ----------------------------------------------------------------------------
-- Same story as games: dormant for now, admin-only.
ALTER TABLE public.game_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_records_admin_all" ON public.game_records;

CREATE POLICY "game_records_admin_all"
  ON public.game_records FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = auth.uid() AND u.is_admin = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = auth.uid() AND u.is_admin = true
    )
  );

-- ----------------------------------------------------------------------------
-- 4. Trigger functions — pin search_path
-- ----------------------------------------------------------------------------
-- A function with a mutable search_path can be hijacked by a malicious
-- temp-schema function with the same name as a referenced object. Pinning
-- to public + pg_temp closes that vector. ALTER FUNCTION ... SET only
-- updates the metadata, no behavioural change.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'touch_users_updated_at'
  ) THEN
    EXECUTE 'ALTER FUNCTION public.touch_users_updated_at() SET search_path = public, pg_temp';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'touch_updated_at'
  ) THEN
    EXECUTE 'ALTER FUNCTION public.touch_updated_at() SET search_path = public, pg_temp';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. SECURITY DEFINER functions — restrict EXECUTE
-- ----------------------------------------------------------------------------
-- handle_new_auth_user() is invoked by the auth.users INSERT trigger; nothing
--   else should be calling it. Revoke direct execution.
-- current_user_is_admin() is used by RLS policies, which evaluate as the
--   calling user — so authenticated users still need EXECUTE on it. Just
--   strip PUBLIC's blanket execute and grant to authenticated explicitly.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'handle_new_auth_user'
  ) THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM authenticated';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM anon';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_is_admin'
  ) THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.current_user_is_admin() FROM PUBLIC';
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.current_user_is_admin() FROM anon';
    -- authenticated keeps EXECUTE because RLS policies that reference this
    -- function evaluate as the calling user.
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.current_user_is_admin() TO authenticated';
  END IF;
END $$;


-- ----------------------------------------------------------------------------
-- 6. storage.objects — REMOVED (see the RETIRED note at the top of the file
--    and 20261211_storage_lockdown.sql).
-- ----------------------------------------------------------------------------
