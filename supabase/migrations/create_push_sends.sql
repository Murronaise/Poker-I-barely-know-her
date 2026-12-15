-- STATUS: APPLIED - recorded in the live migration history as version 20261203180651.
-- ============================================================================
-- push_sends: idempotency ledger for server-sent push notifications
-- ----------------------------------------------------------------------------
-- One row per notification "event" that must only go out once. The server
-- inserts the row BEFORE sending; a unique-violation means someone already
-- sent it, so the second caller backs off.
--
--   kind                  ref                        meaning
--   --------------------  -------------------------  --------------------------
--   game-settled          <game id>                  "Results are in" sent
--   personal-best         <game id>                  "New personal best" pushes sent
--   game-confirmed        <YYYY-MM-DD>               admin locked in that date
--                                                    (also the record the poll
--                                                    page / weekend reminder
--                                                    read to know it's on)
--   settlement-reminder   <user id>:<ISO week>       weekly "you owe" nudge
--   game-day              <YYYY-MM-DD>               "Poker tonight" morning push
--
-- Access model:
--   * Only the server (service role) writes.
--   * Everyone may read `game-confirmed` rows (the calendar shows which dates
--     are locked in). Other kinds stay private: settlement-reminder refs
--     reveal who owes money.
--
-- Run this in the Supabase SQL Editor. Idempotent — safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.push_sends (
  kind     TEXT NOT NULL,
  ref      TEXT NOT NULL,
  sent_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT push_sends_kind_ref_key PRIMARY KEY (kind, ref),
  CONSTRAINT push_sends_kind_length CHECK (char_length(kind) BETWEEN 1 AND 64),
  CONSTRAINT push_sends_ref_length CHECK (char_length(ref) BETWEEN 1 AND 200)
);

CREATE INDEX IF NOT EXISTS idx_push_sends_sent_at ON public.push_sends(sent_at DESC);

-- ---- RLS -------------------------------------------------------------------

ALTER TABLE public.push_sends ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_sends_select_confirmed" ON public.push_sends;

CREATE POLICY "push_sends_select_confirmed"
  ON public.push_sends FOR SELECT TO anon, authenticated
  USING (kind = 'game-confirmed');

-- No INSERT / UPDATE / DELETE policies: only the service role writes.

-- ---- TABLE GRANTS ----------------------------------------------------------

REVOKE ALL ON TABLE public.push_sends FROM PUBLIC;
REVOKE ALL ON TABLE public.push_sends FROM anon;
REVOKE ALL ON TABLE public.push_sends FROM authenticated;

GRANT SELECT ON TABLE public.push_sends TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_sends TO service_role;
