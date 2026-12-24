-- APPLIED to the live database on 24 December 2026, on Toby's "Yes, fix it".
-- Tried on the test database (poker-groups-test) first.
--
-- Saving a Monzo or PayPal name on the Account page failed for everybody with
-- "infinite recursion detected in policy for relation users" (42P17). The rule
-- on changing your own row looked is_admin up by reading public.users again,
-- which set the same rules off again.
--
-- Same rule, but it asks current_user_is_admin(), which reads the row without
-- setting the rules off. You can still only change your own row, and still
-- can't make yourself a host (logins have no right to change is_admin at all).
--
-- To undo: the old rule is in rls_initplan_select_wrap.sql.

ALTER POLICY "users_update_own_non_admin_fields" ON public.users
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND is_admin = (SELECT public.current_user_is_admin()));
