-- STATUS: APPLIED 14 Dec 2026.
-- ============================================================================
-- live_games: a version column + an atomic "save only if unchanged" RPC
-- ----------------------------------------------------------------------------
-- Backlog B5: two admin devices on the same live table (e.g. the host's
-- phone and a second phone/tablet also signed in as admin) can both
-- autosave. Today's write (src/lib/live-games-db.ts's upsertLiveGame) is a
-- blind `upsert` — there IS a pre-write conflict probe
-- (fetchLiveGameMeta + detectConflict) that compares (device_id,
-- updated_at) and warns the user before most conflicts even reach a write,
-- but the probe and the write are two separate network round trips. In the
-- narrow window between them, another device's write can land, and the
-- blind upsert then silently overwrites it — exactly the "phone A's
-- screen-lock save wipes phone B's rebuy" scenario the backlog describes.
--
-- This migration adds a `version` column (separate from `updated_at`, which
-- is deliberately client-clock-driven for "newest wins" restore logic
-- elsewhere and must keep that meaning) and a Postgres function that checks
-- and writes in the SAME transaction, closing the race the two-step
-- probe-then-upsert can't.
--
-- Until the app is updated to call it, `version` just sits there unused
-- (default 1, incremented only by the new function) — applying this
-- migration alone changes no behavior. The app falls back to today's exact
-- upsert-based save when the function isn't found yet (PGRST202 / 42883),
-- same pattern as save_game_rpc.sql.
--
-- Run in the Supabase SQL Editor. Idempotent, safe to re-run.
-- ============================================================================

-- ---- COLUMN ------------------------------------------------------------

ALTER TABLE public.live_games
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

-- ---- FUNCTION ------------------------------------------------------------
-- save_live_game_cas(p_id, p_state, p_device_id, p_updated_at,
--                     p_expected_version)
--
--   p_expected_version = the version this device last saw (or NULL to force
--   an unconditional overwrite — used only for the explicit "Keep mine"
--   choice in the conflict prompt, never the ordinary autosave path).
--
-- Locks the row (SELECT ... FOR UPDATE) before checking the version, so the
-- check and the write are atomic within this one function call — a second,
-- concurrent call for the same id simply waits for the first to finish, then
-- sees its result, instead of racing it.
--
-- Returns jsonb: { ok: boolean, row: <the row as it now stands, or as it
-- already stood on a rejected write> | null }. On ok:false the caller
-- already has the current row — the same "who/when" the existing
-- fetchLiveGameMeta probe would have returned, so the conflict prompt needs
-- no extra fetch.
--
-- SECURITY INVOKER: runs as the calling user, so the existing RLS on
-- live_games (insert/update admin-only, defined in create_live_games.sql)
-- still applies exactly as before. The explicit admin check below exists
-- only for a clearer error message, same reasoning as save_game_rpc.sql.

CREATE OR REPLACE FUNCTION public.save_live_game_cas(
  p_id TEXT,
  p_state JSONB,
  p_device_id TEXT,
  p_updated_at TIMESTAMPTZ,
  p_expected_version INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.live_games%ROWTYPE;
BEGIN
  IF NOT public.current_user_is_admin() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  SELECT * INTO v_row FROM public.live_games WHERE id = p_id FOR UPDATE;

  IF NOT FOUND THEN
    IF p_expected_version IS NOT NULL THEN
      -- Caller thought a row existed at some version; it's gone (ended or
      -- discarded elsewhere). Don't resurrect it from a stale write.
      RETURN jsonb_build_object('ok', false, 'row', null);
    END IF;
    INSERT INTO public.live_games (id, state, device_id, updated_at, version)
    VALUES (p_id, p_state, p_device_id, p_updated_at, 1)
    RETURNING * INTO v_row;
    RETURN jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
  END IF;

  IF p_expected_version IS NOT NULL AND v_row.version <> p_expected_version THEN
    RETURN jsonb_build_object('ok', false, 'row', to_jsonb(v_row));
  END IF;

  UPDATE public.live_games
  SET state = p_state,
      device_id = p_device_id,
      updated_at = p_updated_at,
      version = v_row.version + 1
  WHERE id = p_id
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
END;
$$;

REVOKE ALL ON FUNCTION public.save_live_game_cas(TEXT, JSONB, TEXT, TIMESTAMPTZ, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_live_game_cas(TEXT, JSONB, TEXT, TIMESTAMPTZ, INTEGER) TO authenticated;
