-- STATUS: APPLIED - recorded in the live migration history as version 20261206193451.
-- STATUS UPDATE (14 Dec 2026): the self-serve "I've paid" claim feature
-- described below was removed from the app (backlog G5, Toby's call on
-- 11 Dec — friends mostly pay by bank transfer or cash directly, so the
-- button went unused). Nothing in src/ reads or writes payment_claims any
-- more. The table itself is now orphaned and safe to drop in a future
-- migration, once Toby approves it — this file does NOT drop it, only
-- flags it as no longer in use.
-- ============================================================================
-- Payment claims — "I've paid" flow
-- ----------------------------------------------------------------------------
-- A player who owes the admin for a game taps "I've paid". That records a
-- pending claim here. The admin then confirms (which also inserts the
-- matching game_settlements row, exactly like ticking "Mark Paid") or
-- rejects it.
--
--   * player_key matches game_settlements.player_key: the lower-cased name as
--     written in the game's roster (which may be an alias of the account's
--     player_name — see player_aliases).
--   * At most one pending claim per (game, player) — partial unique index.
--   * The weekly settlement-reminder cron skips (game, player) pairs that
--     have a pending claim.
--
-- RLS:
--   * SELECT: the claimant sees their own claims; admins see everything.
--   * INSERT: only for yourself (claimed_by = auth.uid()), only as 'pending',
--     only for a roster name that is your player_name or one of its aliases,
--     and only while that (game, player) isn't already settled.
--   * UPDATE: admins only (confirm / reject).
--   * DELETE: the claimant may withdraw their own pending claim; admins may
--     delete any.
--
-- Depends on: public.users, public.player_aliases, public.game_settlements,
-- public.current_user_is_admin().
-- Idempotent — safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.payment_claims (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id      TEXT NOT NULL,
  player_key   TEXT NOT NULL,
  player_name  TEXT NOT NULL,
  amount_pence INTEGER NOT NULL CHECK (amount_pence > 0),
  claimed_by   UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'confirmed', 'rejected')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at  TIMESTAMPTZ,
  resolved_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT payment_claims_player_key_lower CHECK (player_key = lower(player_key)),
  CONSTRAINT payment_claims_name_length CHECK (char_length(player_name) BETWEEN 1 AND 64)
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_claims_one_pending
  ON public.payment_claims (game_id, player_key)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS payment_claims_status_idx
  ON public.payment_claims (status, created_at);

CREATE INDEX IF NOT EXISTS payment_claims_claimed_by_idx
  ON public.payment_claims (claimed_by);

ALTER TABLE public.payment_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payment_claims_select_own_or_admin" ON public.payment_claims;
DROP POLICY IF EXISTS "payment_claims_insert_own"          ON public.payment_claims;
DROP POLICY IF EXISTS "payment_claims_update_admin"        ON public.payment_claims;
DROP POLICY IF EXISTS "payment_claims_delete_own_or_admin" ON public.payment_claims;

CREATE POLICY "payment_claims_select_own_or_admin"
  ON public.payment_claims FOR SELECT
  TO authenticated
  USING (
    claimed_by = (SELECT auth.uid())
    OR (SELECT public.current_user_is_admin())
  );

CREATE POLICY "payment_claims_insert_own"
  ON public.payment_claims FOR INSERT
  TO authenticated
  WITH CHECK (
    claimed_by = (SELECT auth.uid())
    AND status = 'pending'
    AND resolved_at IS NULL
    AND resolved_by IS NULL
    -- The roster name must be the caller's own player name, or an alias of it.
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = (SELECT auth.uid())
        AND u.player_name IS NOT NULL
        AND (
          lower(u.player_name) = payment_claims.player_key
          OR EXISTS (
            SELECT 1 FROM public.player_aliases a
            WHERE a.alias_lower = payment_claims.player_key
              AND lower(a.canonical_name) = lower(u.player_name)
          )
        )
    )
    -- Nothing to claim once the admin has already ticked it off.
    AND NOT EXISTS (
      SELECT 1 FROM public.game_settlements s
      WHERE s.game_id = payment_claims.game_id
        AND s.player_key = payment_claims.player_key
    )
  );

CREATE POLICY "payment_claims_update_admin"
  ON public.payment_claims FOR UPDATE
  TO authenticated
  USING ((SELECT public.current_user_is_admin()))
  WITH CHECK ((SELECT public.current_user_is_admin()));

CREATE POLICY "payment_claims_delete_own_or_admin"
  ON public.payment_claims FOR DELETE
  TO authenticated
  USING (
    (claimed_by = (SELECT auth.uid()) AND status = 'pending')
    OR (SELECT public.current_user_is_admin())
  );
