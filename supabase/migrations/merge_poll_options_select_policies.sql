-- STATUS: APPLIED - recorded in the live migration history as version 20261210144808.
-- poll_options had two permissive policies both covering SELECT for everyone:
--   poll_options_select       (SELECT, USING true)
--   poll_options_write_admin  (ALL, USING/WITH CHECK current_user_is_admin())
-- Because permissive policies are OR'd and one is `true`, SELECT is open to all
-- roles regardless. This replaces the ALL policy with separate INSERT, UPDATE and
-- DELETE admin policies (admin-only, as before) and keeps the single `true`
-- SELECT policy. Both original policies applied to role public, so the new ones
-- do too. Admin check is wrapped as (select ...) for one evaluation per query.
-- Changes NO behaviour: every role gets exactly the same access. Applied to the live database 2026-12-10.

begin;

DROP POLICY IF EXISTS "poll_options_write_admin" ON public.poll_options;

CREATE POLICY "poll_options_insert_admin" ON public.poll_options
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((select public.current_user_is_admin()));

CREATE POLICY "poll_options_update_admin" ON public.poll_options
  AS PERMISSIVE FOR UPDATE TO public
  USING ((select public.current_user_is_admin()))
  WITH CHECK ((select public.current_user_is_admin()));

CREATE POLICY "poll_options_delete_admin" ON public.poll_options
  AS PERMISSIVE FOR DELETE TO public
  USING ((select public.current_user_is_admin()));

commit;
