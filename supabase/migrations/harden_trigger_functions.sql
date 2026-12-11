-- STATUS: APPLIED - recorded in the live migration history as version 20261210130018.
-- Supabase security advisor fixes (no behaviour change):
-- pin search_path on the updated_at trigger functions, and stop the
-- sign-up trigger function being callable through the public API
-- (it only ever runs as a trigger on auth.users).
alter function public.touch_users_updated_at() set search_path = public, pg_temp;
alter function public.touch_updated_at() set search_path = public, pg_temp;
alter function public.touch_game_notes_updated_at() set search_path = public, pg_temp;
revoke execute on function public.handle_new_auth_user() from anon, authenticated, public;
