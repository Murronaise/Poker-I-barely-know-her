-- STATUS: APPLIED to the live database on 22 December 2026, before the code that
-- uses it was pushed: the buttons on alerts write this column (api/rsvp/quick).
-- Saying who's in for people (5.10): remembers when a host added an answer.
-- Adds one empty column and one trigger. Every vote already there stays as it is.

-- Empty = their own vote. If the host's login is ever deleted, this empties too.
ALTER TABLE public.rsvps
  ADD COLUMN IF NOT EXISTS added_by uuid REFERENCES auth.users (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS rsvps_added_by_idx
  ON public.rsvps (added_by) WHERE added_by IS NOT NULL;

-- People write their own votes straight to this table. A vote saved by a person
-- is always theirs, whatever they send: only the server, which has no user id,
-- can say a host added it. So it can't be faked, and it goes when they vote.
CREATE OR REPLACE FUNCTION public.rsvps_own_vote()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.added_by := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.rsvps_own_vote() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS rsvps_own_vote ON public.rsvps;
CREATE TRIGGER rsvps_own_vote
  BEFORE INSERT OR UPDATE ON public.rsvps
  FOR EACH ROW EXECUTE FUNCTION public.rsvps_own_vote();

-- To undo:
--   DROP TRIGGER rsvps_own_vote ON public.rsvps;
--   DROP FUNCTION public.rsvps_own_vote();
--   ALTER TABLE public.rsvps DROP COLUMN added_by;
