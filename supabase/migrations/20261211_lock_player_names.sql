-- STATUS: NOT YET APPLIED — needs Toby's approval
--
-- Review item A2 (findings SEC-2 parts 1-2, SEC-4, BUG-5; decision I5:
-- only Toby renames players): stop people taking or changing player names.
--
-- Why: history, "you owe" alerts and "I've paid" claims are matched to an
-- account by its player name. Today any signed-in player can rename their
-- own account to anything (including a roster player's name, or "Sam " with
-- a trailing space), anyone can sign up as one of the roster players who
-- has no account yet, and a player can put a friend's email on their own
-- row, which then makes the friend's signup fail.
--
-- What it does, in plain English:
--   1. Names must be tidy: 2-24 characters, letters, numbers, spaces,
--      hyphens or underscores, no doubled separators, no spaces at either
--      end (the same rule the website already checks in
--      src/lib/validation.ts). Uniqueness now ignores case AND stray spaces.
--   2. Only an admin can change a name once it's set. Players can still
--      edit their own payment handles. (Toby renames people in the Supabase
--      Table Editor, which is not restricted. A rename cuts the player off
--      from history under the old name, so add an alias old -> new on the
--      Admin > Merge page at the same time.)
--   3. A new signup can't take a name that is already on the roster
--      (players table, any game, or an alias). The real player signs up
--      under another name, and Toby renames them (step 2). Accounts that
--      sign up without a name get "Player-xxxxxxxx" instead of the start of
--      their email address (which could have been a roster name).
--   4. Players can only update player_name, their payment handles and
--      updated_at on their own row: email, user_id, is_admin, id and
--      created_at are no longer writable from the website (SEC-4).
--
-- PRE-FLIGHT: section 1 refuses to run (and nothing changes) if an existing
-- account name breaks the new rule or clashes once spaces are ignored. To
-- see such rows first, run:
--   SELECT player_name FROM public.users
--   WHERE NOT (player_name = btrim(player_name)
--              AND char_length(player_name) BETWEEN 2 AND 24
--              AND player_name COLLATE "C" ~ '^[A-Za-z0-9 _-]+$'
--              AND player_name COLLATE "C" !~ '[ _-]{2,}');
--
-- Safe to re-run: constraints, indexes, policies and triggers are dropped
-- (IF EXISTS) before being created; functions use CREATE OR REPLACE.
-- Runs as one transaction.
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

-- Fails (and rolls everything back) if two names clash once spaces are
-- ignored. The name contains "player_name" so the signup page still
-- recognises the duplicate error.
CREATE UNIQUE INDEX IF NOT EXISTS users_player_name_norm_uniq
  ON public.users (lower(btrim(player_name)));
DROP INDEX IF EXISTS public.users_player_name_lower_uniq;

-- 2. Is a name already on the roster? -----------------------------------------
-- SECURITY DEFINER so it can be used from the users trigger below whatever
-- the caller can see. Roster names are public anyway (players, games and
-- aliases are readable without signing in).
CREATE OR REPLACE FUNCTION public.player_name_on_roster(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p
                 WHERE lower(btrim(p.name)) = lower(btrim(p_name)))
      OR EXISTS (SELECT 1 FROM public.game_players gp
                 WHERE lower(btrim(gp.player_name)) = lower(btrim(p_name)))
      OR EXISTS (SELECT 1 FROM public.player_aliases a
                 WHERE lower(btrim(a.alias_lower)) = lower(btrim(p_name))
                    OR lower(btrim(a.canonical_name)) = lower(btrim(p_name)));
$$;
REVOKE EXECUTE ON FUNCTION public.player_name_on_roster(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_name_on_roster(text) TO authenticated;

-- 3. Guard: only an admin renames; self-made rows can't claim roster names.
-- SECURITY INVOKER on purpose: current_user is then the role of the request.
-- Requests from the website/app run as "anon" or "authenticated" and are
-- checked. The signup trigger (runs as its owner), the service role and the
-- Supabase dashboard are not restricted here.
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

  IF TG_OP = 'UPDATE' THEN
    IF NEW.player_name IS DISTINCT FROM OLD.player_name THEN
      RAISE EXCEPTION 'Only the admin can rename players. Ask Toby to rename you.'
        USING ERRCODE = '42501';
    END IF;
  ELSIF TG_OP = 'INSERT' THEN
    -- The account page's self-heal insert (normally the signup trigger
    -- creates the row). Don't let it claim a roster player's name.
    IF public.player_name_on_roster(NEW.player_name) THEN
      RAISE EXCEPTION 'That name belongs to a player on the roster. Ask Toby to link your account.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.users_guard_player_name() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS users_guard_player_name ON public.users;
CREATE TRIGGER users_guard_player_name
  BEFORE INSERT OR UPDATE OF player_name ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.users_guard_player_name();

-- 4. Signup trigger: no roster names, safe fallback name. ---------------------
-- Same function name, owner and search_path as before; the trigger
-- on_auth_user_created on auth.users is unchanged. Raising here makes
-- Supabase refuse the signup ("Database error saving new user"); the
-- signup page checks the roster first, so honest users see a clear message.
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
    IF public.player_name_on_roster(requested) THEN
      RAISE EXCEPTION 'player_name "%" is already on the roster; ask the admin to link it', requested
        USING ERRCODE = '42501';
    END IF;
    derived_name := requested; -- format is enforced by users_player_name_format
  ELSE
    -- Not the email's first part: that could be a roster name ("kai@...").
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
