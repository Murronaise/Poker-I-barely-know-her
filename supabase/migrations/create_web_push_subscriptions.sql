-- STATUS: APPLIED - recorded in the live migration history as version 20261202201635.
-- ============================================================================
-- Web push subscriptions for the website installed to a home screen (PWA)
-- ----------------------------------------------------------------------------
-- Sister table to push_tokens (which holds the native app's Expo tokens).
-- One row per browser/device subscription. The endpoint URL is unique per
-- subscription, so it's the primary key. If the same browser signs in as a
-- different user, the row moves to the new user (register upserts).
--
-- Access model (same as push_tokens):
--   * Clients never write the table directly; they call the SECURITY DEFINER
--     RPCs below, which pin user_id to auth.uid().
--   * Authenticated users may SELECT only their own rows.
--   * The server (service role) reads rows to send, and deletes expired ones.
--
-- Idempotent — safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.web_push_subscriptions (
  endpoint    TEXT PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_web_push_subscriptions_user
  ON public.web_push_subscriptions(user_id);

ALTER TABLE public.web_push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "web_push_subscriptions_select_own" ON public.web_push_subscriptions;
CREATE POLICY "web_push_subscriptions_select_own"
  ON public.web_push_subscriptions FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.web_push_subscriptions FROM PUBLIC;
REVOKE ALL ON TABLE public.web_push_subscriptions FROM anon;
REVOKE ALL ON TABLE public.web_push_subscriptions FROM authenticated;
GRANT SELECT ON TABLE public.web_push_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.web_push_subscriptions TO service_role;

CREATE OR REPLACE FUNCTION public.register_web_push(
  p_endpoint TEXT,
  p_p256dh TEXT,
  p_auth TEXT,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_endpoint IS NULL OR p_endpoint NOT LIKE 'https://%' OR length(p_endpoint) > 2048 THEN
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
$$;

CREATE OR REPLACE FUNCTION public.unregister_web_push(p_endpoint TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.web_push_subscriptions
  WHERE endpoint = p_endpoint AND user_id = auth.uid();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.register_web_push(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.register_web_push(TEXT, TEXT, TEXT, TEXT) FROM anon;
GRANT  EXECUTE ON FUNCTION public.register_web_push(TEXT, TEXT, TEXT, TEXT) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.unregister_web_push(TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.unregister_web_push(TEXT) FROM anon;
GRANT  EXECUTE ON FUNCTION public.unregister_web_push(TEXT) TO authenticated;
