-- STATUS: NOT YET APPLIED — needs Toby's approval
--
-- Review item A8, database parts only (findings SEC-13, SEC-10, SEC-12).
-- Each part is low risk on its own; they are grouped to save a round trip.
-- The non-database parts of A8 (cron secret in the URL, login page
-- message) are app changes and are not in this file.
--
-- What it does, in plain English:
--   1. Activity log (SEC-13): a signed-in player could write log entries
--      "as Toby" (no actor, any actor name). Now every entry must carry the
--      writer's own id, and the actor name is filled in by the database from
--      that account's player name. The app (src/lib/audit-log.ts) already
--      sends its own id, so nothing changes for it.
--   2. Player photo links (SEC-10): players.avatar_url must be empty or a
--      file in this project's own "avatars" storage folder. Both places the
--      app saves a photo link (profile page, Add player page) save exactly
--      such a link. Existing rows are not checked (NOT VALID), so an odd old
--      link can't block this change; the database tries to check them and,
--      if any fail, just leaves a warning. The new rule applies to every new
--      or changed row.
--   3. Notification sign-up (SEC-12): register_web_push now accepts only
--      the real browser push services (Google/Chrome/Edge/Samsung via FCM,
--      Apple, Mozilla, Microsoft) instead of any https address, so the
--      server can't be made to send requests to arbitrary sites. Existing
--      subscriptions are untouched.
--      NOT done: SEC-12's second idea (refusing to move an endpoint that
--      another account registered in the last day). It would silently stop
--      alerts on a shared phone or browser for a day, and endpoints are
--      secret anyway, so it is left for Toby to decide.
--
-- Safe to re-run: policies, triggers and constraints are dropped (IF EXISTS)
-- before being created; functions use CREATE OR REPLACE. One transaction.
-- ============================================================================

BEGIN;

-- 1. audit_log: own identity on every entry. ----------------------------------
DROP POLICY IF EXISTS "audit_log_insert_authenticated" ON public.audit_log;
DROP POLICY IF EXISTS "audit_log_insert_own" ON public.audit_log;
CREATE POLICY "audit_log_insert_own"
  ON public.audit_log FOR INSERT TO authenticated
  WITH CHECK (actor_id IS NOT NULL AND actor_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.audit_log_set_actor_name()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.actor_id IS NOT NULL THEN
    NEW.actor_name := (SELECT u.player_name FROM public.users u
                       WHERE u.user_id = NEW.actor_id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.audit_log_set_actor_name() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS audit_log_set_actor_name ON public.audit_log;
CREATE TRIGGER audit_log_set_actor_name
  BEFORE INSERT ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_set_actor_name();

-- 2. players.avatar_url: only our own avatars storage. ------------------------
ALTER TABLE public.players DROP CONSTRAINT IF EXISTS players_avatar_url_own_storage;
ALTER TABLE public.players ADD CONSTRAINT players_avatar_url_own_storage CHECK (
  avatar_url IS NULL
  OR avatar_url LIKE 'https://xoieumkfbuslquqgkeox.supabase.co/storage/v1/object/public/avatars/%'
) NOT VALID;

DO $$
BEGIN
  ALTER TABLE public.players VALIDATE CONSTRAINT players_avatar_url_own_storage;
EXCEPTION WHEN check_violation THEN
  RAISE WARNING 'Some existing players.avatar_url values point elsewhere; they are kept, and the rule applies to new or changed rows only.';
END $$;

-- 3. register_web_push: known push services only. -----------------------------
-- Same signature and behaviour as before apart from the host check, so the
-- existing EXECUTE grants (authenticated only) are kept.
CREATE OR REPLACE FUNCTION public.register_web_push(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_endpoint IS NULL OR length(p_endpoint) > 2048
     OR p_endpoint COLLATE "C" !~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' THEN
    RAISE EXCEPTION 'Invalid push endpoint' USING ERRCODE = '22023';
  END IF;
  IF coalesce(length(p_p256dh), 0) NOT BETWEEN 1 AND 255
     OR coalesce(length(p_auth), 0) NOT BETWEEN 1 AND 255 THEN
    RAISE EXCEPTION 'Invalid push keys' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.web_push_subscriptions (endpoint, user_id, p256dh, auth, user_agent)
  VALUES (p_endpoint, v_uid, p_p256dh, p_auth, left(p_user_agent, 300))
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id    = EXCLUDED.user_id,
        p256dh     = EXCLUDED.p256dh,
        auth       = EXCLUDED.auth,
        user_agent = EXCLUDED.user_agent,
        updated_at = NOW();
END;
$function$;

COMMIT;
