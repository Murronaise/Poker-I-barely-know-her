-- STATUS: NOT YET APPLIED — review before running.
--
-- New feature (agreed with Toby directly in conversation, 14 Dec 2026 — not
-- from docs/site-review-2026-12-11.md): chip-count requests.
--
-- What it does, in plain English:
--   * A player can count their own chips on their phone and SEND the count
--     as a request, instead of the host doing all the counting by hand.
--     Two uses, same mechanism:
--       1. "final_count" — the player's claimed end-of-night cash-out.
--       2. "exchange" — a mid-game request to trade small chips in for
--          bigger ones through the host/bank (replacing risky
--          player-to-player consolidation trades that Toby has traced real
--          chip discrepancies back to).
--   * The player NEVER writes the live game itself — `live_games` stays
--     exactly as single-writer (host-only) as it is today. This table only
--     records the claim and, once the host independently re-counts the same
--     chips, the resolution. The host's own client is what actually applies
--     a confirmed request to the live snapshot (sets cashOut for a
--     final_count, or updates the chip breakdown + logs an "exchange" event
--     for an exchange) — see src/app/games/[id]/_live/LiveGameBoard.tsx.
--   * `claimed`/`resolved` are JSONB because the shape depends on `kind`:
--       final_count: { "counts": { <denomId>: <count>, ... } }
--       exchange:    { "giving": {...}, "receiving": {...} }
--     Validating the exact shape is left to the app (src/lib/chip-requests.ts)
--     — a malformed claim just can't match the host's independent recount,
--     so the worst case is an inert declined request, never a wrong credit.
--   * `chip_set` is a snapshot of the game's chip denominations (ChipDenom[])
--     at submit time, kept for audit/display only — the host's own review
--     always counts against the game's CURRENT chip set, so a chip-set
--     change between submit and review just means an honest mismatch
--     (decline, recount, resend), never a wrong value silently applied.
--   * `game_id` deliberately has NO foreign key to `live_games` or `games`:
--     the live row is deleted the moment a real game finalizes (see
--     deleteLiveGame in live-games-db.ts), but the "past miscounts" signal
--     (count of a player's own rejected requests) must survive across
--     games, so this history is never cascade-deleted with it.
--   * The CHECK constraint `chip_count_requests_resolved_consistency` makes
--     the pending/cancelled/resolved state machine self-enforcing: a
--     pending or cancelled row can never carry resolver fields, and a
--     confirmed/rejected row must.
--   * At most one PENDING request per (game_id, user_id) — partial unique
--     index — so a player can't stack up several live asks at once; they
--     cancel or wait for the existing one to resolve first.
--
-- RLS (follows the house pattern — direct RLS on auth.uid(), same shape as
-- create_payment_claims.sql's player-submits/admin-resolves policies):
--   * SELECT: your own rows, or the admin (host) sees every row.
--   * INSERT: only as yourself (user_id = auth.uid()), only while pending
--     with no resolver fields set, and only with the player_name already on
--     record for your own account (public.users.player_name) — never a
--     client-supplied name for someone else.
--   * UPDATE: two separate policies —
--       - the admin may update any row (to confirm/reject with resolver
--         fields) — this is the ONLY way a row can become
--         confirmed/rejected, since the self-service policy below can't;
--       - the owner may flip their OWN still-pending row to 'cancelled'
--         only (the "cancel while waiting" UI) — they cannot set
--         confirmed/rejected, and cannot touch anyone else's row.
--   * No DELETE policy for any role — the audit trail (needed for the
--     "past miscounts" badge) is permanent, same append-only philosophy as
--     20261213_game_events.sql.
--
-- Depends on: public.users, public.current_user_is_admin() (both already
-- defined by earlier migrations — create_users_table.sql, create_polls.sql).
-- Idempotent — safe to re-run. Runs as one transaction.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.chip_count_requests (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Same opaque id as the live URL / live_games.id. No FK — see note above.
  game_id              TEXT NOT NULL CHECK (char_length(game_id) BETWEEN 1 AND 64),
  user_id              UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  player_name          TEXT NOT NULL CHECK (char_length(player_name) BETWEEN 1 AND 64),
  kind                 TEXT NOT NULL CHECK (kind IN ('final_count', 'exchange')),
  -- ChipDenom[] snapshot at submit time (audit/display only — see note above).
  chip_set             JSONB NOT NULL CHECK (jsonb_typeof(chip_set) = 'array'),
  -- { counts: {...} } for final_count, { giving: {...}, receiving: {...} } for exchange.
  claimed              JSONB NOT NULL CHECK (jsonb_typeof(claimed) = 'object'),
  claimed_total_pence  INTEGER NOT NULL CHECK (claimed_total_pence >= 0),
  status               TEXT NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending', 'confirmed', 'rejected', 'cancelled')),
  -- What the host actually, independently counted — same shape as `claimed`.
  resolved             JSONB CHECK (resolved IS NULL OR jsonb_typeof(resolved) = 'object'),
  resolved_total_pence INTEGER,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at          TIMESTAMPTZ,
  resolved_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT chip_count_requests_resolved_consistency CHECK (
    (status IN ('pending', 'cancelled') AND resolved_at IS NULL AND resolved_by IS NULL AND resolved IS NULL)
    OR
    (status IN ('confirmed', 'rejected') AND resolved_at IS NOT NULL AND resolved_by IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS chip_count_requests_one_pending
  ON public.chip_count_requests (game_id, user_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_chip_count_requests_game
  ON public.chip_count_requests (game_id, status);

CREATE INDEX IF NOT EXISTS idx_chip_count_requests_user
  ON public.chip_count_requests (user_id, status, created_at);

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.chip_count_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chip_count_requests_select_own_or_admin" ON public.chip_count_requests;
DROP POLICY IF EXISTS "chip_count_requests_insert_own"          ON public.chip_count_requests;
DROP POLICY IF EXISTS "chip_count_requests_update_admin"        ON public.chip_count_requests;
DROP POLICY IF EXISTS "chip_count_requests_cancel_own"          ON public.chip_count_requests;

CREATE POLICY "chip_count_requests_select_own_or_admin"
  ON public.chip_count_requests FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.current_user_is_admin())
  );

CREATE POLICY "chip_count_requests_insert_own"
  ON public.chip_count_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'pending'
    AND resolved_at IS NULL
    AND resolved_by IS NULL
    AND resolved IS NULL
    -- The claimed name must be exactly the caller's own, on-record player
    -- name — never a client-supplied name for someone else.
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = (SELECT auth.uid())
        AND u.player_name IS NOT NULL
        AND u.player_name = chip_count_requests.player_name
    )
  );

-- Only the admin (host) can ever move a row to confirmed/rejected.
CREATE POLICY "chip_count_requests_update_admin"
  ON public.chip_count_requests FOR UPDATE
  TO authenticated
  USING ((SELECT public.current_user_is_admin()))
  WITH CHECK ((SELECT public.current_user_is_admin()));

-- The owner may withdraw their own still-pending request. They can only land
-- on 'cancelled' — not 'confirmed'/'rejected' — and only while it's pending
-- and still unresolved, so this can never be used to self-approve.
CREATE POLICY "chip_count_requests_cancel_own"
  ON public.chip_count_requests FOR UPDATE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND status = 'pending'
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'cancelled'
    AND resolved_at IS NULL
    AND resolved_by IS NULL
    AND resolved IS NULL
  );

-- No DELETE policy for any role on purpose — see note above.

-- ---- TABLE GRANTS ------------------------------------------------------
-- Strip the project's default grants, then give back only what's needed.
-- RLS above still decides which rows/roles actually succeed. No anon access
-- at all — unlike game_events, nothing here needs to be read signed-out.

REVOKE ALL ON TABLE public.chip_count_requests FROM PUBLIC;
REVOKE ALL ON TABLE public.chip_count_requests FROM anon;
REVOKE ALL ON TABLE public.chip_count_requests FROM authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.chip_count_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.chip_count_requests TO service_role;

-- ---- REALTIME ------------------------------------------------------------
-- Same mechanism as enable_live_games_realtime.sql: both the player's
-- "waiting for the host" screen and the host's "pending requests" list
-- subscribe to postgres_changes on this table. Realtime still checks the
-- RLS SELECT policy above per subscriber, so this grants no new visibility.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'chip_count_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chip_count_requests;
  END IF;
END
$$;

-- Make the new table visible to PostgREST straight away.
NOTIFY pgrst, 'reload schema';

COMMIT;
