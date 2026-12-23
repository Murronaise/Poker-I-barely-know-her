-- STATUS: APPLIED 23 Dec 2026.
-- Share to TV (5.19): one row per five cards a TV has dealt. It's "connected"
-- once a host taps the same five, until a host forgets it.
-- Adds a table and changes nothing else.
-- The TV's secret key is never stored, only its SHA-256, and its address only as
-- an HMAC, blanked once it's connected. No policies on purpose: only the server
-- (service role) may read or write this table.

CREATE TABLE IF NOT EXISTS public.tv_screens (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash        text NOT NULL UNIQUE CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  -- Five different cards. T is the ten.
  code            text NOT NULL CHECK (code ~ '^[2-9TJQKA]{5}$' AND code !~ '(.).*\1'),
  code_expires_at timestamptz NOT NULL,
  address_hash    text CHECK (address_hash ~ '^[0-9a-f]{64}$'),
  name            text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  confirmed_by    uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  confirmed_at    timestamptz,
  last_seen_at    timestamptz,
  forgotten_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- A code can't be waiting on two TVs.
CREATE UNIQUE INDEX IF NOT EXISTS tv_screens_waiting_code_idx
  ON public.tv_screens (code) WHERE confirmed_at IS NULL AND forgotten_at IS NULL;
-- For counting an address's deals in the last hour.
CREATE INDEX IF NOT EXISTS tv_screens_address_idx
  ON public.tv_screens (address_hash, created_at);
CREATE INDEX IF NOT EXISTS tv_screens_confirmed_by_idx
  ON public.tv_screens (confirmed_by);

ALTER TABLE public.tv_screens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tv_screens FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tv_screens TO service_role;

-- To undo: DROP TABLE public.tv_screens;
