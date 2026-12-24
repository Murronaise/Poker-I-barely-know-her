-- Takes 20261231_groups_site.sql back out. Members and links stay as they are.
-- rebuild_members() isn't put back: run its part of 20261230 again if it's wanted.
begin;
drop view if exists public.group_directory, public.group_people, public.group_players, public.group_push_tokens, public.group_web_push_subscriptions, public.group_notification_preferences;
drop function if exists public.link_member() cascade;
drop function if exists public.link_winner() cascade;
drop function if exists public.login_joins_group_one() cascade;
drop function if exists public.card_to_member() cascade;
drop function if exists public.stays_in_its_group() cascade;
drop function if exists public.same_group_as_its_night() cascade;
drop function if exists public.same_group_as_its_poll() cascade;
drop function if exists public.member_called(uuid, text);
commit;
