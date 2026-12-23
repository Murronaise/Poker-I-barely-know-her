-- STATUS: APPLIED 22 Dec 2026 - recorded in the live migration history as version 20261222233229.
-- It went in before the code that uses it was pushed.
-- Drop-out alert (5.13). Votes go straight from people's phones to `rsvps`, so only the database can
-- notice someone pulling out of a locked-in night. It writes that down, and once a minute calls the
-- site if there's anything to look at. src/lib/drop-outs.ts decides who's told.
-- Adds a table, three functions, a trigger and a timer. Votes already there stay as they are.

-- Each time someone goes in or out of a locked-in night. No policies on purpose: only the server
-- (service role) may read or write it. It keeps the name, so it still says who once an account's gone.
CREATE TABLE IF NOT EXISTS public.night_changes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  night       date NOT NULL,
  user_id     uuid NOT NULL,
  player_name text NOT NULL,
  came_in     boolean NOT NULL,
  at          timestamptz NOT NULL DEFAULT now(),
  -- When to look at it next: a minute on, so a slip can be put right first. Empty once it's dealt with.
  due_at      timestamptz DEFAULT now() + interval '1 minute'
);
ALTER TABLE public.night_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.night_changes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.night_changes TO service_role;

-- Writes one down, if that night's locked in. The site calls this itself for the votes it saves.
CREATE OR REPLACE FUNCTION public.note_night_change(p_user_id uuid, p_option_id uuid, p_came_in boolean)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  INSERT INTO public.night_changes (night, user_id, player_name, came_in)
  SELECT o.game_date, u.user_id, u.player_name, p_came_in
  FROM public.poll_options o
  JOIN public.push_sends s ON s.kind = 'game-confirmed' AND s.ref = to_char(o.game_date, 'YYYY-MM-DD')
  JOIN public.users u ON u.user_id = p_user_id
  WHERE o.id = p_option_id;
$$;
REVOKE EXECUTE ON FUNCTION public.note_night_change(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.note_night_change(uuid, uuid, boolean) TO service_role;

-- Sees every vote, and notes the ones people change for themselves. The server has no user id, so an
-- answer a host adds or changes isn't noted. Whatever goes wrong in here, the vote still saves.
CREATE OR REPLACE FUNCTION public.rsvps_note_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  was_in boolean := TG_OP <> 'INSERT' AND OLD.response = 'yes';
  is_in  boolean := TG_OP <> 'DELETE' AND NEW.response = 'yes';
  person uuid := COALESCE(NEW.user_id, OLD.user_id);
BEGIN
  IF was_in <> is_in AND person = auth.uid() THEN
    PERFORM public.note_night_change(person, COALESCE(NEW.poll_option_id, OLD.poll_option_id), is_in);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'rsvps_note_change: %', SQLERRM;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.rsvps_note_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS rsvps_note_change ON public.rsvps;
CREATE TRIGGER rsvps_note_change
  AFTER INSERT OR UPDATE OR DELETE ON public.rsvps
  FOR EACH ROW EXECUTE FUNCTION public.rsvps_note_change();

-- The timer proves who it is with a key made up here, at random, so nobody ever sees or copies one.
-- It's kept in the Vault, and the site asks the database whether the key it's been given is right.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'drop_outs_timer') THEN
    PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'drop_outs_timer');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_drop_outs_timer(p_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets WHERE name = 'drop_outs_timer' AND decrypted_secret = p_key
  );
$$;
REVOKE EXECUTE ON FUNCTION public.is_drop_outs_timer(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_drop_outs_timer(text) TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
GRANT USAGE ON SCHEMA cron TO postgres;
GRANT ALL ON ALL TABLES IN SCHEMA cron TO postgres;

-- Every minute, but it only calls the site when there's something to look at.
SELECT cron.schedule('drop-outs', '* * * * *', $$
  SELECT net.http_post(
    url := 'https://poker-i-barely-know-her.vercel.app/api/cron/drop-outs',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'drop_outs_timer')
    ),
    timeout_milliseconds := 30000
  )
  WHERE EXISTS (SELECT 1 FROM public.night_changes WHERE due_at <= now())
$$);

-- Every night: forget nights over a week gone, and the timer's own log, which nothing else empties.
SELECT cron.schedule('drop-outs-tidy', '15 3 * * *', $$
  WITH gone AS (DELETE FROM public.night_changes WHERE night < current_date - 7)
  DELETE FROM cron.job_run_details WHERE end_time < now() - interval '2 days'
$$);

-- To stop the alerts straight away. (Votes still save, but the pop-up still says the host will be told.)
--   ALTER TABLE public.night_changes ALTER COLUMN due_at DROP DEFAULT;
--   UPDATE public.night_changes SET due_at = NULL;
-- To start them again:
--   ALTER TABLE public.night_changes ALTER COLUMN due_at SET DEFAULT now() + interval '1 minute';
-- Taking away the timer isn't enough: the 08:00 job would send whatever's waiting, and say it's broken.
-- To undo all of it:
--   SELECT cron.unschedule('drop-outs');
--   SELECT cron.unschedule('drop-outs-tidy');
--   DROP TRIGGER rsvps_note_change ON public.rsvps;
--   DROP FUNCTION public.rsvps_note_change();
--   DROP FUNCTION public.note_night_change(uuid, uuid, boolean);
--   DROP FUNCTION public.is_drop_outs_timer(text);
--   DROP TABLE public.night_changes;
--   DELETE FROM vault.secrets WHERE name = 'drop_outs_timer';
--   DROP EXTENSION pg_cron;
--   DROP EXTENSION pg_net;
