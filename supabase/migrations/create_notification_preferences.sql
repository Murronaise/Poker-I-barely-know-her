-- STATUS: APPLIED - recorded in the live migration history as version 20261206192844.
-- ============================================================================
-- notification_preferences: which push notification types each player gets
-- ----------------------------------------------------------------------------
-- One row per user, created the first time they change a switch on the
-- Account page (NotificationSettings card). No row = everything on, so the
-- senders treat a missing row (or a missing table) as "send".
--
--   column           push it controls
--   ---------------  ----------------------------------------------------------
--   rsvp_reminders   "Poker weekend coming up" (Monday before a game weekend)
--   game_confirmed   "Game on" when the admin locks in a date
--   results          "Results are in" after a game is settled
--   money_owed       weekly "Poker settle-up" while you owe money
--   game_day         "Poker tonight" on the morning of a confirmed game
--
-- Access model:
--   * A signed-in user may read, insert and update only their own row.
--   * The server (service role) reads every row when sending.
--
-- Idempotent — safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  rsvp_reminders  BOOLEAN NOT NULL DEFAULT TRUE,
  game_confirmed  BOOLEAN NOT NULL DEFAULT TRUE,
  results         BOOLEAN NOT NULL DEFAULT TRUE,
  money_owed      BOOLEAN NOT NULL DEFAULT TRUE,
  game_day        BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS notification_preferences_set_updated_at ON public.notification_preferences;
CREATE TRIGGER notification_preferences_set_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notification_preferences_select_own" ON public.notification_preferences;
DROP POLICY IF EXISTS "notification_preferences_insert_own" ON public.notification_preferences;
DROP POLICY IF EXISTS "notification_preferences_update_own" ON public.notification_preferences;

CREATE POLICY "notification_preferences_select_own"
  ON public.notification_preferences FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "notification_preferences_insert_own"
  ON public.notification_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "notification_preferences_update_own"
  ON public.notification_preferences FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- No DELETE policy: switching everything back on is an update.

-- ---- TABLE GRANTS ----------------------------------------------------------

REVOKE ALL ON TABLE public.notification_preferences FROM PUBLIC;
REVOKE ALL ON TABLE public.notification_preferences FROM anon;
REVOKE ALL ON TABLE public.notification_preferences FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.notification_preferences TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notification_preferences TO service_role;
