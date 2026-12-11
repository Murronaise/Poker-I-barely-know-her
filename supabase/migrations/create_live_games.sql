-- STATUS: APPLIED - recorded in the live migration history as version 20261203180649.
-- ============================================================================
-- Live games: cloud autosave for in-progress sessions
-- ----------------------------------------------------------------------------
-- Until now an in-progress game (`/games/<id>`) only lived in the browser
-- tab's sessionStorage until "End Game" wrote it to `games` + `game_players`.
-- Closing the tab, or iOS killing the home-screen web app in the background,
-- lost the whole night.
--
-- This table holds one row per running game: the full live snapshot
-- (players, buy-ins, rebuys, busts, cash-outs, food, blind level, timer
-- position, event log) as JSONB. The live page autosaves to it a couple of
-- seconds after every change and when the page is hidden, restores from it
-- when the tab has nothing local, and deletes the row once the finalized
-- game has been saved to `games`.
--
-- `updated_at` is written by the client and records when the change was
-- made, not when it reached the server. An offline edit at 21:00 that syncs
-- at 21:10 still counts as 21:00 when two devices are compared ("newest
-- wins" on restore). `device_id` is a random per-tab id, so a device can
-- tell its own writes apart from another device's when checking for
-- conflicts.
--
-- Access:
--   * SELECT: signed-in users (the admin resumes from any device; players
--     never write).
--   * INSERT / UPDATE / DELETE: admins only, via public.current_user_is_admin()
--     (defined in create_polls.sql, so apply that one first).
--   * anon: nothing.
--
-- Run in the Supabase SQL Editor. Idempotent, safe to re-run.
-- ============================================================================

-- ---- TABLE -----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.live_games (
  -- Same opaque id as the live URL and, once finalized, games.id.
  id          TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  -- LiveGameSnapshot (see src/lib/live-game-store.ts). Capped so a runaway
  -- client can't park megabytes in a row.
  state       JSONB NOT NULL
                CHECK (jsonb_typeof(state) = 'object')
                CHECK (pg_column_size(state) < 512000),
  device_id   TEXT CHECK (device_id IS NULL OR length(device_id) <= 64),
  created_by  UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- "Is there a game running?" lookups (navbar LIVE badge) read the newest row.
CREATE INDEX IF NOT EXISTS idx_live_games_updated_at
  ON public.live_games (updated_at DESC);

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.live_games ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "live_games_select_authenticated" ON public.live_games;
DROP POLICY IF EXISTS "live_games_insert_admin"         ON public.live_games;
DROP POLICY IF EXISTS "live_games_update_admin"         ON public.live_games;
DROP POLICY IF EXISTS "live_games_delete_admin"         ON public.live_games;

CREATE POLICY "live_games_select_authenticated"
  ON public.live_games FOR SELECT TO authenticated
  USING (true);

-- `(SELECT ...)` lets Postgres evaluate the admin check once per statement
-- instead of once per row.
CREATE POLICY "live_games_insert_admin"
  ON public.live_games FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_user_is_admin()));

CREATE POLICY "live_games_update_admin"
  ON public.live_games FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_is_admin()))
  WITH CHECK ((SELECT public.current_user_is_admin()));

CREATE POLICY "live_games_delete_admin"
  ON public.live_games FOR DELETE TO authenticated
  USING ((SELECT public.current_user_is_admin()));

-- ---- TABLE GRANTS ----------------------------------------------------------
-- Strip the project's default grants, then give back only what's needed.
-- RLS above still decides which authenticated users may write.

REVOKE ALL ON TABLE public.live_games FROM PUBLIC;
REVOKE ALL ON TABLE public.live_games FROM anon;
REVOKE ALL ON TABLE public.live_games FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.live_games TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.live_games TO service_role;
