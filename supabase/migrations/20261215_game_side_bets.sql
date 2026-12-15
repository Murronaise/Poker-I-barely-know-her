-- STATUS: NOT YET APPLIED. Do not run against production without Toby's go-ahead.
--
-- Roadmap item R6: informal side-bets for the night ("first to bust buys
-- pizza"). Deliberately lightweight: free text, no odds, NO MONEY attached.
-- This is a social feature, not a wagering one.
--
-- What it does, in plain English:
--   * Creates `game_side_bets`, one row per bet: the game it belongs to, a
--     short free-text description, who proposed it, and (once the night is
--     over) who won it, set by the host.
--   * `game_id` is the same id used in the live URL (`/games/<id>`). It has
--     NO foreign key to `games` ON PURPOSE: a game only gets its `games` row
--     when the host finishes it (see saveFinalizedGame), but bets are set
--     BEFORE and DURING the night, so the row they point at doesn't exist
--     yet. The id is the same one the game is later saved under, so the
--     history page finds them. Trade-off: deleting a game doesn't cascade
--     to its bets; they are tiny and harmless, and the host can delete them.
--   * RLS SELECT: open to everyone, like `games` / `game_events` (the history
--     page renders server-side with the anon key).
--   * RLS INSERT: only a player who is actually in that game, and only as
--     themselves (proposed_by = auth.uid()). "In the game" is decided by the
--     new helper public.is_player_in_game(game_id) below: the caller's roster
--     name (or an alias of it, same matching as payment_claims) must be on
--     the game's roster - in the live game's saved state while it's being
--     played (live_games.state -> players), or in game_players once the
--     game has been saved. (game_events can't be copied here: its INSERT is
--     admin-only and does no per-player check.)
--   * RLS UPDATE / DELETE: admins (the host) only, and column-level grants
--     limit UPDATE to the three "resolution" columns, so nobody can rewrite
--     what a bet says after the fact.
--
-- Until this migration is applied the table doesn't exist: the read helper
-- (src/lib/side-bets-db.ts) fails soft to an empty list and the card simply
-- doesn't show, same pattern as game_events and cron_runs.
--
-- Safe to re-run: CREATE TABLE IF NOT EXISTS, and every policy is dropped
-- (IF EXISTS) before it's created. Runs as one transaction.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.game_side_bets (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Same id as the live URL / the later `games.id`. No FK, see note above.
  game_id          TEXT NOT NULL,
  description      TEXT NOT NULL
                   CHECK (char_length(btrim(description)) BETWEEN 3 AND 140),
  proposed_by      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Display name captured at proposal time, so the card needs no join.
  proposed_by_name TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Resolution, set by the host afterwards. NULL winner + set resolved_at
  -- means "resolved with no winner" (void / nobody).
  winner_name      TEXT,
  resolved_at      TIMESTAMPTZ,
  resolved_by      UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_game_side_bets_game_id
  ON public.game_side_bets (game_id, created_at);

-- ---- "Is the caller a player in this game?" --------------------------------
-- SECURITY DEFINER so the check can read the roster tables regardless of the
-- caller's own access; it only ever answers yes/no about the caller (it uses
-- auth.uid(), never a passed-in user), so it leaks nothing.
CREATE OR REPLACE FUNCTION public.is_player_in_game(p_game_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (
    SELECT lower(u.player_name) AS name_lower
    FROM public.users u
    WHERE u.user_id = auth.uid() AND u.player_name IS NOT NULL
  ),
  mine AS (  -- my name plus every alias that points at me
    SELECT name_lower FROM me
    UNION
    SELECT a.alias_lower
    FROM public.player_aliases a
    JOIN me ON lower(a.canonical_name) = me.name_lower
  )
  SELECT
    EXISTS (
      SELECT 1
      FROM public.live_games g, jsonb_array_elements(g.state -> 'players') AS p
      WHERE g.id = p_game_id
        AND jsonb_typeof(g.state -> 'players') = 'array'
        AND lower(btrim(p ->> 'name')) IN (SELECT name_lower FROM mine)
    )
    OR EXISTS (
      SELECT 1
      FROM public.game_players gp
      WHERE gp.game_id = p_game_id
        AND lower(btrim(gp.player_name)) IN (SELECT name_lower FROM mine)
    );
$$;

REVOKE ALL ON FUNCTION public.is_player_in_game(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_player_in_game(TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_player_in_game(TEXT) TO authenticated;

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.game_side_bets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_side_bets_select_all"   ON public.game_side_bets;
DROP POLICY IF EXISTS "game_side_bets_insert_self"  ON public.game_side_bets;
DROP POLICY IF EXISTS "game_side_bets_update_admin" ON public.game_side_bets;
DROP POLICY IF EXISTS "game_side_bets_delete_admin" ON public.game_side_bets;

CREATE POLICY "game_side_bets_select_all"
  ON public.game_side_bets FOR SELECT
  USING (true);

-- Only a player in that game, only as themselves, and only a not-yet-resolved bet.
CREATE POLICY "game_side_bets_insert_self"
  ON public.game_side_bets FOR INSERT TO authenticated
  WITH CHECK (
    proposed_by = (SELECT auth.uid())
    AND (SELECT public.is_player_in_game(game_id))
    AND winner_name IS NULL
    AND resolved_at IS NULL
    AND resolved_by IS NULL
  );

CREATE POLICY "game_side_bets_update_admin"
  ON public.game_side_bets FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_is_admin()))
  WITH CHECK ((SELECT public.current_user_is_admin()));

CREATE POLICY "game_side_bets_delete_admin"
  ON public.game_side_bets FOR DELETE TO authenticated
  USING ((SELECT public.current_user_is_admin()));

-- ---- TABLE GRANTS ----------------------------------------------------------
-- Strip the project's default grants, then give back only what's needed.
-- RLS above still decides which rows/roles actually succeed.

REVOKE ALL ON TABLE public.game_side_bets FROM PUBLIC;
REVOKE ALL ON TABLE public.game_side_bets FROM anon;
REVOKE ALL ON TABLE public.game_side_bets FROM authenticated;

GRANT SELECT ON TABLE public.game_side_bets TO anon;
GRANT SELECT, INSERT, DELETE ON TABLE public.game_side_bets TO authenticated;
-- Column-level: the host can only ever change the resolution columns.
GRANT UPDATE (winner_name, resolved_at, resolved_by)
  ON TABLE public.game_side_bets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.game_side_bets TO service_role;

-- Make the new table visible to PostgREST straight away.
NOTIFY pgrst, 'reload schema';

COMMIT;
