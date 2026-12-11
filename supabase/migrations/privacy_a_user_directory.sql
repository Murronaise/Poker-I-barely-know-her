-- STATUS: APPLIED - recorded in the live migration history as version 20261210130840.
-- Privacy step A (additive, safe to apply before the code ships).
-- A public directory of accounts with only what other people need:
-- who someone is (user id <-> player name) and whether they're an admin.
-- Payment handles are included for admin accounts only, so players can
-- see where to pay the host. Emails and other players' handles are NOT here.
-- The view runs with its owner's rights on purpose so it can read every row
-- of users once users itself is locked down to "own row or admin" (step B).
create or replace view public.user_directory
with (security_invoker = false) as
select
  u.user_id,
  u.player_name,
  u.is_admin,
  u.created_at,
  case when u.is_admin then u.revolut_handle end as revolut_handle,
  case when u.is_admin then u.monzo_handle end as monzo_handle,
  case when u.is_admin then u.paypal_handle end as paypal_handle
from public.users u;

revoke all on public.user_directory from public;
grant select on public.user_directory to anon, authenticated;
