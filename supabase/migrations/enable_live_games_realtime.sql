-- STATUS: APPLIED - recorded in the live migration history as version 20261205213454.
-- ============================================================================
-- Live games: Realtime for spectators
-- ----------------------------------------------------------------------------
-- The host's live screen already autosaves the whole game to
-- `public.live_games` (see create_live_games.sql) a couple of seconds after
-- every change. This adds the table to Supabase Realtime so the read-only
-- spectator page (`/games/<id>/watch`) and the dashboard's "Watch live"
-- banner update the moment the host writes, instead of on a slow poll.
--
-- No policy changes: Realtime `postgres_changes` checks the existing RLS
-- SELECT policy for each subscriber, so signed-in users get the rows and
-- anon gets nothing. Writes stay admin-only. DELETE events carry only the
-- primary key (replica identity default), which is all the client needs to
-- notice a game has ended.
--
-- Apply create_live_games.sql first. Idempotent, safe to re-run.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'live_games'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.live_games;
  END IF;
END
$$;
