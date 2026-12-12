-- STATUS: APPLIED - recorded in the live migration history as version 20261210131411.
-- Privacy step B (apply only AFTER the code that uses user_directory is live).
-- users: each person reads only their own row; admins read everyone.
drop policy if exists users_select_all on public.users;
create policy users_select_own_or_admin on public.users
  for select using (
    user_id = (select auth.uid())
    or (select public.current_user_is_admin())
  );

-- site_visits: only the server (service role) records visits now.
drop policy if exists site_visits_insert_any on public.site_visits;
