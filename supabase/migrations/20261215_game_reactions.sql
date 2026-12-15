-- STATUS: NOT YET APPLIED to production. Waiting for Toby's go-ahead (M3).
--
-- Roadmap item M3: lightweight emoji reactions on a finished game
-- (👍 🔥 😂 💰 😅 under the results). Pure social glue, no moderation.
--
-- What it does, in plain English:
--   * Creates `game_reactions`, one row per (game, person, emoji): who reacted
--     (their account id and the name they play under), which emoji, and when.
--   * A person can react with several DIFFERENT emoji on a game, but never
--     twice with the same one: the primary key is (game_id, user_id, emoji).
--     Tapping an emoji again removes your own reaction (a delete).
--   * Only these five emoji are allowed; the database itself refuses anything
--     else, so the list can't be bypassed by a hand-made request.
--   * `game_id` is the same id used in the live URL / `games.id`. Like
--     `game_side_bets` it has NO foreign key to `games` on purpose (the
--     results screen appears before/while the game row is being written).
--     Trade-off: deleting a game doesn't cascade; the rows are tiny.
--   * RLS SELECT: open to everyone, like `games` (the history page renders
--     server-side with the anon key, and reactions are only emoji + a name).
--   * RLS INSERT: signed-in, only as yourself (user_id = auth.uid()), and only
--     if you are on that game's roster, via the existing
--     public.is_player_in_game(game_id) helper from the side-bets migration
--     (20261215_game_side_bets.sql, already applied).
--   * RLS DELETE: you can remove only your own reactions. No UPDATE at all:
--     nothing about a reaction can be edited, only added or removed.
--
-- DEPENDS ON: public.is_player_in_game (created by 20261215_game_side_bets.sql).
--
-- Until this migration is applied the table doesn't exist: the read helper
-- (src/lib/game-reactions-db.ts) reports "unavailable" and the reactions row
-- simply doesn't show, same fail-soft pattern as game_events and side-bets.
--
-- Safe to re-run: CREATE TABLE IF NOT EXISTS, and every policy is dropped
-- (IF EXISTS) before it's created. Runs as one transaction.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.game_reactions (
  game_id     TEXT NOT NULL,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Display name captured at reaction time, so the row needs no join.
  player_name TEXT NOT NULL,
  emoji       TEXT NOT NULL
              CHECK (emoji IN ('👍', '🔥', '😂', '💰', '😅')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (game_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_game_reactions_game_id
  ON public.game_reactions (game_id, created_at);

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.game_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_reactions_select_all"  ON public.game_reactions;
DROP POLICY IF EXISTS "game_reactions_insert_self" ON public.game_reactions;
DROP POLICY IF EXISTS "game_reactions_delete_self" ON public.game_reactions;

CREATE POLICY "game_reactions_select_all"
  ON public.game_reactions FOR SELECT
  USING (true);

-- Only as yourself, and only on a game you played in.
CREATE POLICY "game_reactions_insert_self"
  ON public.game_reactions FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (SELECT public.is_player_in_game(game_id))
  );

-- Take back your own reaction (and nobody else's).
CREATE POLICY "game_reactions_delete_self"
  ON public.game_reactions FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- ---- TABLE GRANTS ----------------------------------------------------------
-- Strip the project's default grants, then give back only what's needed.
-- RLS above still decides which rows/roles actually succeed.

REVOKE ALL ON TABLE public.game_reactions FROM PUBLIC;
REVOKE ALL ON TABLE public.game_reactions FROM anon;
REVOKE ALL ON TABLE public.game_reactions FROM authenticated;

GRANT SELECT ON TABLE public.game_reactions TO anon;
GRANT SELECT, INSERT, DELETE ON TABLE public.game_reactions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.game_reactions TO service_role;

-- Make the new table visible to PostgREST straight away.
NOTIFY pgrst, 'reload schema';

COMMIT;
