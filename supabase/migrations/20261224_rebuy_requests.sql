-- STATUS: APPLIED 23 Dec 2026.
--
-- Lets a player ask for a rebuy from their own phone (roadmap: gaps against
-- rival apps, 23 Dec 2026). It's a third kind of request in the table that
-- already carries chip counts and chip swaps, so the access rules, the
-- "one waiting at a time" index and Realtime all stay exactly as they are:
--   * a player can only ask as themselves, and only while it's pending;
--   * only a host can say yes or no;
--   * nothing here touches the game. The host's phone adds the rebuy.
--
-- `claimed` / `resolved` for a rebuy: { "amount": <pence> }.
-- `claimed_total_pence` is the same amount, and has to be more than nothing.
--
-- Before this was applied, a rebuy request was refused by the old check
-- and the player was told it did not send.
--
-- To undo:
--   DELETE FROM public.chip_count_requests WHERE kind = 'rebuy';
--   then put the old check back: CHECK (kind IN ('final_count', 'exchange')).
-- ============================================================================

BEGIN;

ALTER TABLE public.chip_count_requests
  DROP CONSTRAINT IF EXISTS chip_count_requests_kind_check;

ALTER TABLE public.chip_count_requests
  ADD CONSTRAINT chip_count_requests_kind_check
  CHECK (kind IN ('final_count', 'exchange', 'rebuy'));

ALTER TABLE public.chip_count_requests
  DROP CONSTRAINT IF EXISTS chip_count_requests_rebuy_amount_check;

ALTER TABLE public.chip_count_requests
  ADD CONSTRAINT chip_count_requests_rebuy_amount_check
  CHECK (kind <> 'rebuy' OR claimed_total_pence BETWEEN 1 AND 1000000);

COMMIT;
