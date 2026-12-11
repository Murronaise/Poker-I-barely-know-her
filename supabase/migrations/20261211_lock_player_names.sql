-- STATUS: NOT YET APPLIED — needs Toby's approval
--
-- Review item A2 (findings SEC-2 parts 1-2, SEC-4, BUG-5; decision I5:
-- only Toby renames players). Toby's choice: "lock only taken names".
--
-- Why: history, "you owe" alerts and "I've paid" claims are matched to an
-- account by its player name. Today any signed-in player can rename their
-- own account to anything (including another player's name with a trailing
-- space, "Sam ", which dodges the uniqueness check), and a player can put a
-- friend's email on their own row, which then makes the friend's signup
-- fail.
--
-- What it does, in plain English:
--   1. Names must be tidy: 2-24 characters, letters, numbers, spaces,
--      hyphens or underscores, no doubled separators, no spaces at either
--      end (the same rule the website already checks in
--      src/lib/validation.ts).
--   2. A name an account already has is locked to it: no other account can
--      take it, ignoring case AND stray spaces ("sam", "Sam ", "SAM").
--   3. Only an admin can change a name once it's set. Players can still
--      edit their own payment handles. (Toby renames people in the Supabase
--      Table Editor, which is not restricted. A rename cuts the player off
--      from history under the old name, so add an alias old -> new on the
--      Admin > Merge page at the same time.)
--   4. Roster names nobody has an account for yet (e.g. Jake, Tony, Harry)
--      stay open: whoever signs up first with that name gets it, as today.
--   5. Accounts that sign up without a name get "Player-xxxxxxxx" instead
--      of the start of their email address (which often breaks rule 1,
--      e.g. "john.smith", and would make the signup fail).
--   6. Players can only update player_name, their payment handles and
--      updated_at on their own row: email, user_id, is_admin, id and
--      created_at are no longer writable from the website (SEC-4).
--
-- PRE-FLIGHT: section 1 refuses to run (and nothing changes) if an existing
-- account name breaks the new rule; the unique index also refuses if two
-- names clash once spaces are ignored. To see rule-breaking rows first, run:
--   SELECT player_name FROM public.users
--   WHERE NOT (player_name = btrim(player_name)
--              AND char_length(player_name) BETWEEN 2 AND 24
--              AND player_name COLLATE "C" ~ '^[A-Za-z0-9 _-]+$'
--              AND player_name COLLATE "C" !~ '[ _-]{2,}');
--
-- Safe to re-run: constraints, indexes and triggers are dropped (IF EXISTS)
-- before being created; functions use CREATE OR REPLACE. One transaction.
-- ============================================================================

BEGIN;

-- 1. Tidy, unique names. ------------------------------------------------------
DO $$
DECLARE
  bad int;
BEGIN
  SELECT count(*) INTO bad FROM public.users
  WHERE player_name IS NULL
     OR NOT (player_name = btrim(player_name)
             AND char_length(player_name) BETWEEN 2 AND 24
             AND player_name COLLATE "C" ~ '^[A-Za-z0-9 _-]+$'
             AND player_name COLLATE "C" !~ '[ _-]{2,}');
  IF bad > 0 THEN
    RAISE EXCEPTION 'A2 aborted: % account name(s) break the new name rule. Fix them first (see PRE-FLIGHT in the header).', bad;
  END IF;
END $$;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_player_name_format;
ALTER TABLE public.users ADD CONSTRAINT users_player_name_format CHECK (
  player_name = btrim(player_name)
  AND char_length(player_name) BETWEEN 2 AND 24
  AND player_name COLLATE "C" ~ '^[A-Za-z0-9 _-]+$'
  AND player_name COLLATE "C" !~ '[ _-]{2,}'
);

-- 2. Taken names are locked: unique ignoring case and outer spaces. Fails
-- (and rolls everything back) if two existing names clash. The index name
-- contains "player_name" so the signup page still recognises the error.
CREATE UNIQUE INDEX IF NOT EXISTS users_player_name_norm_uniq
  ON public.users (lower(btrim(player_name)));
DROP INDEX IF EXISTS public.users_player_name_lower_uniq;

-- 3. Only an admin renames. ---------------------------------------------------
-- SECURITY INVOKER on purpose: current_user is then the role of the request.
-- Requests from the website/app run as "anon" or "authenticated" and are
-- checked. The service role and the Supabase dashboard are not restricted.
CREATE OR REPLACE FUNCTION public.users_guard_player_name()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF current_user = 'authenticated' AND public.current_user_is_admin() THEN
    RETURN NEW;
  END IF;
  IF NEW.player_name IS DISTINCT FROM OLD.player_name THEN
    RAISE EXCEPTION 'Only the admin can rename players. Ask Toby to rename you.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.users_guard_player_name() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS users_guard_player_name ON public.users;
CREATE TRIGGER users_guard_player_name
  BEFORE UPDATE OF player_name ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.users_guard_player_name();

-- 4. Signup trigger: trimmed name, safe fallback. -----------------------------
-- Same function name, owner and search_path as before; the trigger
-- on_auth_user_created on auth.users is unchanged. The name's format and
-- uniqueness are enforced by section 1 and 2 (the signup page checks both
-- first, so honest users see a clear message).
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested TEXT := btrim(COALESCE(NEW.raw_user_meta_data->>'player_name', ''));
  derived_name TEXT;
BEGIN
  IF requested <> '' THEN
    derived_name := requested;
  ELSE
    derived_name := 'Player-' || substr(replace(NEW.id::text, '-', ''), 1, 8);
  END IF;

  INSERT INTO public.users (user_id, email, player_name, is_admin)
  VALUES (NEW.id, NEW.email, derived_name, false)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

-- 5. Column grants (SEC-4). ---------------------------------------------------
-- Revoking table-level UPDATE also removes every column-level UPDATE grant;
-- then give back only what the Account page writes. The RLS policy
-- users_update_own_non_admin_fields still limits updates to your own row.
REVOKE UPDATE ON public.users FROM anon, authenticated;
GRANT UPDATE (player_name, revolut_handle, monzo_handle, paypal_handle, updated_at)
  ON public.users TO authenticated;

COMMIT;
