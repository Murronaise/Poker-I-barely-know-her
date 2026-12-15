-- STATUS: NOT YET APPLIED. Waiting for Toby's explicit go-ahead (HANDOFF rule 4).
--
-- FB1 (in-app "Send feedback"): a player writes a short message from the
-- More menu, and the host reads it in an inbox on the Admin page.
--
-- What it does, in plain English:
--   * One table, `public.feedback`, one row per message sent.
--   * Feedback is NAMED, not anonymous (Toby's call, 15 Dec 2026): every row
--     records which account sent it (`user_id`) and the player name they
--     had at the time (`player_name`), so the host can follow up
--     ("what did you mean by X?").
--   * `category` is optional: bug, idea or other. NULL means "didn't say".
--   * `status` is a small three-step flag the host moves by hand:
--       new  -> nobody has looked at it yet (what every row starts as)
--       seen -> the host has read it
--       done -> dealt with (fixed, built, or answered)
--     Kept deliberately simple so a later "coming up" list on the What's New
--     page can build on it (CH1).
--
-- Who can do what (row-level security):
--   * INSERT: any signed-in player, only as themselves (`user_id` = their own
--     id), only starting as `new`, and only with the player name that is
--     already on record for their own account. Nobody can send feedback "as"
--     someone else.
--   * SELECT: admins only. A player cannot read back what they (or anyone)
--     sent; feedback is private to the hosts.
--   * UPDATE: admins only, and only the `status` column (the table grant
--     below leaves every other column out, so an admin can't rewrite what a
--     player said).
--   * DELETE: nobody through the app. Only the service role (database
--     maintenance) can delete. Deleting a player's account removes their
--     feedback with it (ON DELETE CASCADE), same as their other personal
--     rows (see src/lib/delete-account.ts).
--
-- The app also sends all submissions through POST /api/feedback, which
-- throttles (5 an hour per player) and pushes a notification to the admins.
-- Until this migration is applied nothing breaks: the Send feedback sheet
-- tells the player feedback isn't switched on yet, and the admin inbox shows
-- a neutral note.
--
-- Depends on: public.users, public.current_user_is_admin() (both already
-- defined by earlier migrations). Safe to re-run. Runs as one transaction.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.feedback (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Snapshot of the sender's player name, so the inbox needs no join and
  -- still reads correctly later.
  player_name TEXT NOT NULL CHECK (char_length(player_name) BETWEEN 1 AND 64),
  message     TEXT NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 2000),
  category    TEXT CHECK (category IS NULL OR category IN ('bug', 'idea', 'other')),
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'seen', 'done')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The inbox reads newest-first; the "new" count filters on status.
CREATE INDEX IF NOT EXISTS idx_feedback_created ON public.feedback (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON public.feedback (status, created_at DESC);
-- Also serves the FK cascade on account deletion and the per-player throttle.
CREATE INDEX IF NOT EXISTS idx_feedback_user ON public.feedback (user_id, created_at DESC);

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "feedback_insert_own"    ON public.feedback;
DROP POLICY IF EXISTS "feedback_select_admin"  ON public.feedback;
DROP POLICY IF EXISTS "feedback_update_admin"  ON public.feedback;

CREATE POLICY "feedback_insert_own"
  ON public.feedback FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'new'
    -- The name on the row must be exactly the caller's own, on-record player
    -- name, never a client-supplied name for someone else.
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = (SELECT auth.uid())
        AND u.player_name IS NOT NULL
        AND u.player_name = feedback.player_name
    )
  );

CREATE POLICY "feedback_select_admin"
  ON public.feedback FOR SELECT
  TO authenticated
  USING ((SELECT public.current_user_is_admin()));

CREATE POLICY "feedback_update_admin"
  ON public.feedback FOR UPDATE
  TO authenticated
  USING ((SELECT public.current_user_is_admin()))
  WITH CHECK ((SELECT public.current_user_is_admin()));

-- ---- TABLE GRANTS ------------------------------------------------------
-- Strip the project's default grants, then give back only what's needed.
-- RLS above still decides which rows/roles actually succeed. No anon access.

REVOKE ALL ON TABLE public.feedback FROM PUBLIC;
REVOKE ALL ON TABLE public.feedback FROM anon;
REVOKE ALL ON TABLE public.feedback FROM authenticated;

GRANT SELECT, INSERT ON TABLE public.feedback TO authenticated;
-- Column-level: the only thing anyone may change after the fact is status.
GRANT UPDATE (status) ON TABLE public.feedback TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.feedback TO service_role;

-- Make the new table visible to PostgREST straight away.
NOTIFY pgrst, 'reload schema';

COMMIT;
