-- STATUS: APPLIED to production on 24 December 2026.
--
-- Points nights: an evening played for no money. Everyone starts with the same
-- chips, and where they finish counts towards Top of the League.
--
-- They get a table of their own instead of a flag on `games` ON PURPOSE. Every
-- balance, payment, chart and money board reads `games` and `game_players`, so
-- a night that isn't in them can't be mistaken for money, not even by an old
-- copy of the app still open on somebody's phone.
--
-- What it does:
--   * Creates `points_nights`, one row per night, with the players in one
--     column: name, stacks taken, chips at the end, and when they went out.
--   * Anyone can read it, like `games`. Only the host can add, change or
--     delete a night.
--
-- Until this is applied the app doesn't offer points nights at all.
-- Safe to re-run. To undo: DROP TABLE public.points_nights;

BEGIN;

CREATE TABLE IF NOT EXISTS public.points_nights (
  -- The same id as the live game's web address.
  id             TEXT PRIMARY KEY CHECK (char_length(btrim(id)) BETWEEN 1 AND 100),
  played_at      TIMESTAMPTZ NOT NULL,
  minutes        INTEGER NOT NULL DEFAULT 0 CHECK (minutes BETWEEN 0 AND 2880),
  location       TEXT NOT NULL DEFAULT '' CHECK (char_length(location) <= 200),
  starting_chips INTEGER NOT NULL CHECK (starting_chips BETWEEN 1 AND 1000000),
  players        JSONB NOT NULL CHECK (
    CASE WHEN jsonb_typeof(players) = 'array' THEN jsonb_array_length(players) BETWEEN 2 AND 50 ELSE FALSE END
  ),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by     UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_points_nights_played_at ON public.points_nights (played_at DESC);

ALTER TABLE public.points_nights ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.points_nights FROM anon, authenticated;
GRANT SELECT ON public.points_nights TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.points_nights TO authenticated;
-- The app's own server: reminders, the TV and the calendar read them too.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.points_nights TO service_role;

DROP POLICY IF EXISTS "points_nights_read" ON public.points_nights;
CREATE POLICY "points_nights_read" ON public.points_nights
  FOR SELECT TO anon, authenticated USING (TRUE);

DROP POLICY IF EXISTS "points_nights_host_adds" ON public.points_nights;
CREATE POLICY "points_nights_host_adds" ON public.points_nights
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.current_user_is_admin()));

DROP POLICY IF EXISTS "points_nights_host_changes" ON public.points_nights;
CREATE POLICY "points_nights_host_changes" ON public.points_nights
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_is_admin()))
  WITH CHECK ((SELECT public.current_user_is_admin()));

DROP POLICY IF EXISTS "points_nights_host_deletes" ON public.points_nights;
CREATE POLICY "points_nights_host_deletes" ON public.points_nights
  FOR DELETE TO authenticated USING ((SELECT public.current_user_is_admin()));

COMMIT;
