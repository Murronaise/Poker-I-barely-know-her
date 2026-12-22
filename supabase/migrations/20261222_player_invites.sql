-- STATUS: APPLIED 22 Dec 2026 - recorded in the live migration history as version 20261222164226.
-- Personal invites (5.9): one row per link the host sends.
-- Adds a table and changes nothing else.
-- The link's code is never stored, only its SHA-256. No policies on purpose:
-- only the server (service role) may read or write this table.

CREATE TABLE IF NOT EXISTS public.player_invites (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash   text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  player_name  text NOT NULL CHECK (
    player_name = btrim(player_name)
    AND char_length(player_name) BETWEEN 2 AND 24
    AND player_name COLLATE "C" ~ '^[A-Za-z0-9 _-]+$'
  ),
  created_by   uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  used_at      timestamptz,
  cancelled_at timestamptz
);

CREATE INDEX IF NOT EXISTS player_invites_name_idx
  ON public.player_invites (lower(player_name), created_at DESC);
CREATE INDEX IF NOT EXISTS player_invites_created_by_idx
  ON public.player_invites (created_by);

ALTER TABLE public.player_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.player_invites FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.player_invites TO service_role;

-- To undo: DROP TABLE public.player_invites;
