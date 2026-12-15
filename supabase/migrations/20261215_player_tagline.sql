-- STATUS: APPLIED to production 15 Dec 2026 (Q1), with Toby's go-ahead.
--
-- Q1 (player nickname / tagline): one short line of banter shown under a
-- player's name on the leaderboards (and on their profile page).
--
-- What it does, in plain English:
--   * Adds `players.tagline`: free text, at most 40 characters. Empty means
--     "no tagline" and is stored as NULL.
--   * The database itself refuses anything longer than 40 characters, so the
--     limit holds even if the app's own check is bypassed.
--   * No new policies: the existing players rules already decide who may
--     change a row. A player can set their own (the account linked to that
--     name), and an admin can set anyone's. The app's API route checks the
--     same rule first so the error message is clear.
--
-- Until this is applied nothing breaks and nothing shows: the app reads the
-- tagline in its own separate query, and if the column is missing it simply
-- hides every tagline and the editor on the profile page.
--
-- Safe to re-run. Runs as one transaction.
-- ============================================================================

BEGIN;

ALTER TABLE public.players ADD COLUMN IF NOT EXISTS tagline TEXT;

ALTER TABLE public.players DROP CONSTRAINT IF EXISTS players_tagline_length;
ALTER TABLE public.players ADD CONSTRAINT players_tagline_length CHECK (
  tagline IS NULL OR char_length(tagline) BETWEEN 1 AND 40
);

COMMIT;
