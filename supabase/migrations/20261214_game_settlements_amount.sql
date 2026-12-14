-- STATUS: APPLIED 14 Dec 2026.
-- ============================================================================
-- B3 full fix: store the amount a payment tick actually covered.
-- ----------------------------------------------------------------------------
-- The quick-step (v2.12.28) only warned the admin that editing a finished
-- game's buy-ins/cash-outs after someone's been ticked "Paid" doesn't update
-- what they're recorded as owing. This is the full fix: `game_settlements`
-- (the per-tick row) now also stores the signed pence amount that was true
-- at the moment of the tick, so a later edit can be detected and the UI can
-- show "Paid £X, now owes £Y more" instead of a tick that silently goes
-- stale.
--
-- Sign convention matches src/lib/ledger.ts: negative = the player owed the
-- admin (a settlement row), positive = the admin owed the player (a payout
-- row). NULL means "no amount recorded" — either a tick made before this
-- column existed, or one made while this migration hadn't been applied yet;
-- the app treats NULL the same as "nothing to compare", i.e. plain "Paid",
-- never a fabricated staleness warning.
--
-- Run this in your Supabase SQL Editor. Idempotent — safe to re-run.
-- ============================================================================

ALTER TABLE game_settlements
  ADD COLUMN IF NOT EXISTS settled_amount_pence INTEGER;

COMMENT ON COLUMN game_settlements.settled_amount_pence IS
  'Signed pence owed at the moment this tick was made (ledger.ts convention: negative = player owed admin, positive = admin owed player). NULL for ticks made before this column existed or before this migration was applied.';
