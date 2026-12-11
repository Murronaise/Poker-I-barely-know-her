-- STATUS: APPLIED - recorded in the live migration history as version 20261202174711.
-- ============================================================================
-- Push tokens for the companion phone app (Expo / React Native)
-- ----------------------------------------------------------------------------
-- One row per device. The token is the Expo push token string
-- ("ExponentPushToken[...]"), which is unique per app install, so it's the
-- primary key. If the same phone signs in to a different account, the row is
-- moved to the new user (register_push_token upserts on token).
--
-- Access model:
--   * Clients never write the table directly. The app calls
--     register_push_token / unregister_push_token (SECURITY DEFINER RPCs),
--     which pin user_id to auth.uid().
--   * Authenticated users may SELECT only their own rows.
--   * anon gets nothing.
--   * The server (service role) reads tokens to send notifications and
--     deletes tokens Expo reports as DeviceNotRegistered.
--
-- Run this in the Supabase SQL Editor. Idempotent — safe to re-run.
-- ============================================================================

-- ---- TABLE -----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.push_tokens (
  token       TEXT PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform    TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON public.push_tokens(user_id);

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_tokens_select_own" ON public.push_tokens;

CREATE POLICY "push_tokens_select_own"
  ON public.push_tokens FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- No INSERT / UPDATE / DELETE policies: writes go through the RPCs below.

-- ---- TABLE GRANTS ----------------------------------------------------------
-- Strip whatever default privileges the project hands out on new tables,
-- then grant back only what's needed. service_role is granted explicitly so
-- the server keeps working if the project's default grants are opt-in.

REVOKE ALL ON TABLE public.push_tokens FROM PUBLIC;
REVOKE ALL ON TABLE public.push_tokens FROM anon;
REVOKE ALL ON TABLE public.push_tokens FROM authenticated;

GRANT SELECT ON TABLE public.push_tokens TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_tokens TO service_role;

-- ---- RPC: register_push_token ----------------------------------------------
-- Called by the app after it obtains a push token. Upserts on token so a
-- phone that switches account moves to the new user.

CREATE OR REPLACE FUNCTION public.register_push_token(p_token TEXT, p_platform TEXT)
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

  IF p_platform IS NULL OR p_platform NOT IN ('ios', 'android') THEN
    RAISE EXCEPTION 'Invalid platform (expected ios or android)' USING ERRCODE = '22023';
  END IF;

  IF p_token IS NULL OR length(btrim(p_token)) = 0 THEN
    RAISE EXCEPTION 'Push token is required' USING ERRCODE = '22023';
  END IF;

  IF length(p_token) >= 256 THEN
    RAISE EXCEPTION 'Push token is too long' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.push_tokens (token, user_id, platform, created_at, updated_at)
  VALUES (p_token, v_uid, p_platform, NOW(), NOW())
  ON CONFLICT (token) DO UPDATE
    SET user_id    = EXCLUDED.user_id,
        platform   = EXCLUDED.platform,
        updated_at = NOW();
END;
$$;

-- ---- RPC: unregister_push_token --------------------------------------------
-- Called by the app before signing out. Only removes the caller's own row.

CREATE OR REPLACE FUNCTION public.unregister_push_token(p_token TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.push_tokens
  WHERE token = p_token
    AND user_id = auth.uid();
END;
$$;

-- ---- FUNCTION GRANTS -------------------------------------------------------
-- Supabase grants EXECUTE on new functions to anon/authenticated by default,
-- so revoke from anon explicitly as well as PUBLIC.

REVOKE EXECUTE ON FUNCTION public.register_push_token(TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.register_push_token(TEXT, TEXT) FROM anon;
GRANT  EXECUTE ON FUNCTION public.register_push_token(TEXT, TEXT) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.unregister_push_token(TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.unregister_push_token(TEXT) FROM anon;
GRANT  EXECUTE ON FUNCTION public.unregister_push_token(TEXT) TO authenticated;
