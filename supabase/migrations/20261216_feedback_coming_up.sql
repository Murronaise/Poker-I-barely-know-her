-- STATUS: NOT YET APPLIED to production. Waiting for Toby's go-ahead.
--
-- CH1 ("Coming up" on the What's New page): extends the feedback table that
-- FB1 created (20261215_feedback.sql).
--
-- What it does, in plain English:
--   * Widens the status flag from three steps to five:
--       new -> seen -> planned -> in_progress -> done
--     "planned" and "in_progress" are the two that can show on the public
--     "Coming up" list. Existing rows keep whatever status they have.
--   * Adds `public_note`: an optional short blurb the host writes in his own
--     words (e.g. "Working on letting you reposition your profile picture").
--     It is the ONLY thing players ever see of a feedback item. The message the
--     player actually wrote stays private to the admins, exactly as before.
--   * Lets admins edit `public_note` (the column-level UPDATE grant FB1 gave
--     for `status` is extended to this one column; nothing else is editable).
--   * Adds `public.coming_up()`: a read-only function any signed-in player can
--     call. It returns ONLY the public notes of items that are currently
--     planned or in progress and have a note written, in progress first. It
--     returns no message, no player name, no id and no dates, so the private
--     inbox stays private. (A security-definer function is needed because
--     players can't read the feedback table at all, by design.)
--
-- Safe to re-run. Runs as one transaction. Depends on 20261215_feedback.sql.
-- ============================================================================

BEGIN;

-- ---- Status: five steps ----------------------------------------------------
-- The FB1 constraint was created inline, so Postgres named it
-- feedback_status_check. Drop it (if present) and put the wider one back.
ALTER TABLE public.feedback DROP CONSTRAINT IF EXISTS feedback_status_check;
ALTER TABLE public.feedback
  ADD CONSTRAINT feedback_status_check
  CHECK (status IN ('new', 'seen', 'planned', 'in_progress', 'done'));

-- ---- Public note -----------------------------------------------------------
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS public_note TEXT;
ALTER TABLE public.feedback DROP CONSTRAINT IF EXISTS feedback_public_note_check;
ALTER TABLE public.feedback
  ADD CONSTRAINT feedback_public_note_check
  CHECK (public_note IS NULL OR char_length(btrim(public_note)) BETWEEN 1 AND 200);

-- Admins may now edit the note as well as the status (still nothing else).
-- The existing "feedback_update_admin" policy already limits UPDATE to admins.
GRANT UPDATE (status, public_note) ON TABLE public.feedback TO authenticated;

-- ---- The public "Coming up" list ------------------------------------------
CREATE OR REPLACE FUNCTION public.coming_up()
RETURNS TABLE (status TEXT, public_note TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT f.status, btrim(f.public_note)
  FROM public.feedback f
  WHERE f.status IN ('planned', 'in_progress')
    AND f.public_note IS NOT NULL
    AND btrim(f.public_note) <> ''
  ORDER BY (f.status = 'in_progress') DESC, f.created_at ASC
  LIMIT 50;
$$;

REVOKE ALL ON FUNCTION public.coming_up() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.coming_up() FROM anon;
GRANT EXECUTE ON FUNCTION public.coming_up() TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
