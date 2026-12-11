-- STATUS: APPLIED - recorded in the live migration history as version 20261211160600.
-- Security fix (review 2026-12-11).
--
-- 1. user_directory is a simple view over public.users, so Postgres made it
--    auto-updatable, and Supabase's default grants gave anon/authenticated
--    INSERT/UPDATE/DELETE/TRUNCATE on it. The view runs as its owner, which
--    bypasses users RLS, so anyone could PATCH is_admin = true or delete
--    profiles through /rest/v1/user_directory. Make it read-only.
REVOKE ALL ON public.user_directory FROM anon, authenticated;
GRANT SELECT ON public.user_directory TO anon, authenticated;

-- 2. A user with no profile row could insert their own row with
--    is_admin = true. Pin it to false (the account page's self-heal insert
--    already sends false).
DROP POLICY IF EXISTS "users_insert_own" ON public.users;
CREATE POLICY "users_insert_own" ON public.users
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((user_id = (select auth.uid())) AND is_admin = false);
