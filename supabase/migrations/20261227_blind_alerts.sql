-- STATUS: APPLIED 24 Dec 2026 (approved by Toby)
-- Blinds alert: a buzz when the blinds go up, for anyone who asks for it at a game, even with every phone
-- locked. Nobody's phone is awake to notice, so the database looks every 15 seconds and calls the site, only
-- when a followed game has changed or a level has run out. src/lib/blind-alerts.ts works out the rest.
-- Adds a table, a function and a timer. Changes nothing that's already there. Safe to run twice.

-- Who's asked, for which game. Goes when the live game does. No policies on purpose: only the server
-- (service role) may read or write it.
CREATE TABLE IF NOT EXISTS public.blind_alerts (
  game_id   text NOT NULL REFERENCES public.live_games(id) ON DELETE CASCADE,
  user_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The level they last knew about, so each one buzzes once.
  last_key  text NOT NULL,
  -- When this level runs out. Empty while the clock's stopped.
  due_at    timestamptz,
  -- The live game's updated_at when we last looked.
  seen_at   timestamptz,
  asked_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_blind_alerts_user_id ON public.blind_alerts (user_id);
ALTER TABLE public.blind_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.blind_alerts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blind_alerts TO service_role;

-- The timer's own key, made up here so nobody ever sees or copies one (same as the drop-out alert).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'blind_alerts_timer') THEN
    PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'blind_alerts_timer');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_blind_alerts_timer(p_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets WHERE name = 'blind_alerts_timer' AND decrypted_secret = p_key
  );
$$;
REVOKE EXECUTE ON FUNCTION public.is_blind_alerts_timer(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_blind_alerts_timer(text) TO service_role;

-- A game left open for over a day has been forgotten, so it's left alone.
SELECT cron.schedule('blind-alerts', '15 seconds', $$
  SELECT net.http_post(
    url := 'https://poker-i-barely-know-her.vercel.app/api/cron/blind-alerts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'blind_alerts_timer')
    ),
    timeout_milliseconds := 14000
  )
  WHERE EXISTS (
    SELECT 1 FROM public.blind_alerts a JOIN public.live_games g ON g.id = a.game_id
    WHERE a.asked_at > now() - interval '1 day'
      AND (a.due_at <= now() OR a.seen_at IS DISTINCT FROM g.updated_at)
  )
$$);

-- To stop it: SELECT cron.unschedule('blind-alerts');
-- To undo it all, after that:
--   DROP TABLE public.blind_alerts; DROP FUNCTION public.is_blind_alerts_timer(text);
--   DELETE FROM vault.secrets WHERE name = 'blind_alerts_timer';
