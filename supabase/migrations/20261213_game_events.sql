-- STATUS: NOT YET APPLIED — review before running.
--
-- Backlog item B10: keep the rebuy and bust log after a game. Every rebuy
-- and bust is already logged with a timestamp during a live game (the
-- `events` array built up in src/app/games/[id]/_live/types.ts and
-- LiveGameBoard.tsx), but today that log lives only in sessionStorage and
-- is thrown away the moment End Game finishes — so "I only rebought once"
-- can't be checked afterwards, and the "Most rebuys" award
-- (src/lib/awards.ts, rebuysFor/estimateRebuys) has to estimate rebuys from
-- the final buy-in total instead of counting them from what actually
-- happened.
--
-- What it does, in plain English:
--   * Creates `game_events`, one row per event from a finished game's live
--     event log (buy-in, rebuy, bust, undo, etc.) — close to the shape of
--     `GameEvent` in types.ts, so the game history page can show a
--     read-only "Rebuy & bust log" card without guessing. See
--     src/lib/game-events-db.ts for the write/read helpers.
--   * `reverts_event_id` links an "undo" row back to the row it corrects,
--     via THIS TABLE's own bigserial `id` — not the in-game `GameEvent.id`
--     the live table uses, which is only unique within one game's own
--     array and would collide across games in a shared table. The write
--     helper inserts rows one at a time in event order and keeps a map of
--     each original event's new `id` here, so by the time it reaches an
--     "undo" row it already knows the real id to link to.
--   * RLS SELECT: open to everyone, exactly like `games` / `game_players`
--     (see `games_select_all` in create_games_tables.sql) — game history
--     pages render server-side with the anon key before any auth cookie
--     resolves, and non-admin players still need to read it too.
--   * RLS INSERT: admins only. `saveFinalizedGame()` (src/lib/games-db.ts)
--     writes this log with the signed-in admin's own browser client — the
--     same session the `save_game` RPC itself runs under (see
--     save_game_rpc.sql: SECURITY INVOKER, gated by its own
--     `public.current_user_is_admin()` check). So this table's INSERT
--     policy checks the same thing, the same reasoning as
--     `games_insert_admin` in create_games_tables.sql, just written with
--     the newer `public.current_user_is_admin()` helper (defined in
--     create_polls.sql) that the other NOT YET APPLIED sibling migrations
--     already use (20261213_cron_runs.sql, chip_discrepancy.sql's
--     save_game rewrite). No UPDATE/DELETE policy for any role — the log
--     is append-only; a game's rows are only ever removed via the
--     `ON DELETE CASCADE` from `games` when the whole game goes.
--
-- Until this migration is applied, `game_events` doesn't exist anywhere:
-- saveGameEventLog() catches that and logs a warning instead of throwing
-- (saving this log is a nice-to-have, never something that should break
-- the money-critical game save it runs right after), and
-- fetchGameEventLog() fails soft to an empty list, so the history page
-- simply doesn't show the card instead of crashing — same pattern as A4's
-- backups bucket and F5's cron_runs.
--
-- Safe to re-run: CREATE TABLE IF NOT EXISTS, and every policy is dropped
-- (IF EXISTS) before it's created. Runs as one transaction.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.game_events (
  id                BIGSERIAL PRIMARY KEY,
  game_id           TEXT NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  event_type        TEXT NOT NULL,
  player_name       TEXT,
  amount_pence      INTEGER,
  -- This table's own `id` of the row being corrected (see note above) —
  -- NOT the live GameEvent.id, which only makes sense within one game.
  reverts_event_id  BIGINT REFERENCES public.game_events(id) ON DELETE SET NULL,
  delta_pence       INTEGER,
  label             TEXT NOT NULL,
  occurred_at       TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_game_events_game_id
  ON public.game_events (game_id, occurred_at);

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.game_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_events_select_all"   ON public.game_events;
DROP POLICY IF EXISTS "game_events_insert_admin" ON public.game_events;

-- No `TO` clause, same as games_select_all — applies to anon too, since
-- history pages read server-side before the auth cookie resolves.
CREATE POLICY "game_events_select_all"
  ON public.game_events FOR SELECT
  USING (true);

CREATE POLICY "game_events_insert_admin"
  ON public.game_events FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_user_is_admin()));

-- No UPDATE/DELETE policy for any role on purpose — see note above.

-- ---- TABLE GRANTS ----------------------------------------------------------
-- Strip the project's default grants, then give back only what's needed.
-- RLS above still decides which rows/roles actually succeed.

REVOKE ALL ON TABLE public.game_events FROM PUBLIC;
REVOKE ALL ON TABLE public.game_events FROM anon;
REVOKE ALL ON TABLE public.game_events FROM authenticated;

GRANT SELECT ON TABLE public.game_events TO anon;
GRANT SELECT, INSERT ON TABLE public.game_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.game_events TO service_role;

-- Make the new table visible to PostgREST straight away.
NOTIFY pgrst, 'reload schema';

COMMIT;
