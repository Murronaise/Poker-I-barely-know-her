-- NOT APPLIED to the live database (24 December 2026). Needs Toby's yes.
-- Groups, step 3: what the database needs before the site goes by group. Needs
-- 20261230_groups_groundwork.sql first. Undo: supabase/undo/20261231_groups_site_undo.sql
--
-- 1. Members are worked out from names one last time, then kept up to date by
--    the database whenever the site adds a login, a player card or a night.
-- 2. A row can never move to another group, or belong to one group while its
--    night belongs to another. The server skips the access rules, but not these.
-- 3. Each group's own view of its people (group_people and the rest), which
--    src/lib/groups/wall.ts reads in place of the tables that cover everybody.

begin;

do $$ begin
  if to_regprocedure('public.rebuild_members()') is not null then
    if (select count(*) from public.groups) = 1 then perform public.rebuild_members(); end if;
    drop function public.rebuild_members();
  end if;
end $$;

-- ---- 1. Members keep themselves up to date ------------------------------------

-- Who a name means in one group, following merged names up to five steps.
create or replace function public.member_called(p_group uuid, p_name text) returns uuid
language plpgsql stable security definer set search_path to '' as $f$
declare k text := lower(btrim(p_name)); nxt text;
begin
  for i in 1..5 loop
    select lower(btrim(canonical_name)) into nxt from public.player_aliases where group_id = p_group and lower(btrim(alias_lower)) = k;
    exit when not found or nxt = k;
    k := nxt;
  end loop;
  return (select id from public.group_members where group_id = p_group and lower(btrim(display_name)) = k);
end $f$;

-- Whatever was sent as member_id is ignored: players can add some of these rows themselves.
create or replace function public.link_member() returns trigger
language plpgsql security definer set search_path to '' as $f$
declare guest boolean := coalesce((to_jsonb(new) ->> 'is_guest')::boolean, false);
begin
  new.member_id := case when guest or nullif(btrim(new.player_name), '') is null then null else public.member_called(new.group_id, new.player_name) end;
  if new.member_id is null and tg_table_name = 'game_players' and not guest and new.group_id is not null then
    insert into public.group_members (group_id, display_name) values (new.group_id, btrim(new.player_name)) returning id into new.member_id;
  end if;
  return new;
end $f$;

create or replace function public.link_winner() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  new.winner_member_id := case when new.winner_name is null then null else public.member_called(new.group_id, new.winner_name) end;
  return new;
end $f$;

do $$ declare t text; begin
  foreach t in array array['chip_count_requests','game_events','game_players','game_settlements','night_changes','payment_claims','player_invites'] loop
    execute format('drop trigger if exists link_member on public.%I', t);
    execute format('create trigger link_member before insert or update of player_name, member_id on public.%I for each row execute function public.link_member()', t);
  end loop;
end $$;
drop trigger if exists link_winner on public.game_side_bets;
create trigger link_winner before insert or update of winner_name, winner_member_id on public.game_side_bets for each row execute function public.link_winner();

-- Until there's a screen for joining a group, a new login joins group one, as
-- it does today, and takes over the history under its name, as it does today.
create or replace function public.login_joins_group_one() returns trigger
language plpgsql security definer set search_path to '' as $f$
declare one constant uuid := '00000000-0000-4000-8000-000000000001'; r text;
begin
  -- Somebody who's only in other groups stays out of this one.
  if tg_op = 'UPDATE' and not exists (select 1 from public.group_members where group_id = one and user_id = new.user_id) then return null; end if;
  r := case when not coalesce(new.is_admin, false) then 'player'
            when exists (select 1 from public.group_members where group_id = one and role = 'host' and user_id is distinct from new.user_id) then 'cohost' else 'host' end;
  update public.group_members set user_id = null, role = 'player'
    where group_id = one and user_id = new.user_id and lower(btrim(display_name)) <> lower(btrim(new.player_name));
  insert into public.group_members (group_id, user_id, display_name, role) values (one, new.user_id, btrim(new.player_name), r)
  on conflict (group_id, lower(btrim(display_name))) do update set user_id = excluded.user_id, display_name = excluded.display_name, role = excluded.role
    where group_members.user_id is null or group_members.user_id = excluded.user_id;
  return null;
end $f$;
drop trigger if exists login_joins_group_one on public.users;
create trigger login_joins_group_one after insert or update of player_name, is_admin on public.users for each row execute function public.login_joins_group_one();

-- Player cards (picture and tagline) still live in `players`.
create or replace function public.card_to_member() returns trigger
language plpgsql security definer set search_path to '' as $f$
declare one constant uuid := '00000000-0000-4000-8000-000000000001';
begin
  if btrim(new.name) = '' or exists (select 1 from public.player_aliases where group_id = one and lower(btrim(alias_lower)) = lower(btrim(new.name))) then return null; end if;
  insert into public.group_members (group_id, display_name, avatar_url, tagline) values (one, btrim(new.name), new.avatar_url, new.tagline)
  on conflict (group_id, lower(btrim(display_name))) do update set avatar_url = excluded.avatar_url, tagline = excluded.tagline;
  return null;
end $f$;
drop trigger if exists card_to_member on public.players;
create trigger card_to_member after insert or update on public.players for each row execute function public.card_to_member();

-- ---- 2. Nothing crosses from one group to another -----------------------------

create or replace function public.stays_in_its_group() returns trigger
language plpgsql set search_path to '' as $f$
begin
  if old.group_id is not null and new.group_id is distinct from old.group_id then
    raise exception 'That belongs to another group.' using errcode = '42501';
  end if;
  return new;
end $f$;

create or replace function public.same_group_as_its_night() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  if exists (select 1 from public.games where id = new.game_id and group_id is distinct from new.group_id)
     or exists (select 1 from public.live_games where id = new.game_id and group_id is distinct from new.group_id) then
    raise exception 'That night belongs to another group.' using errcode = '42501';
  end if;
  return new;
end $f$;

create or replace function public.same_group_as_its_poll() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  if exists (select 1 from public.polls where id = new.poll_id and group_id is distinct from new.group_id) then
    raise exception 'That vote belongs to another group.' using errcode = '42501';
  end if;
  return new;
end $f$;

do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'group_id' and b.table_type = 'BASE TABLE' loop
    execute format('drop trigger if exists a_stays_in_its_group on public.%I', t);
    execute format('create trigger a_stays_in_its_group before update of group_id on public.%I for each row execute function public.stays_in_its_group()', t);
  end loop;
  foreach t in array array['blind_alerts','chip_count_requests','deleted_games','game_events','game_notes','game_photos','game_players',
    'game_reactions','game_settlements','game_side_bets','payment_claims'] loop
    execute format('drop trigger if exists a_same_group_as_its_night on public.%I', t);
    execute format('create trigger a_same_group_as_its_night before insert or update of game_id, group_id on public.%I for each row execute function public.same_group_as_its_night()', t);
  end loop;
  foreach t in array array['poll_options','rsvps'] loop
    execute format('drop trigger if exists a_same_group_as_its_poll on public.%I', t);
    execute format('create trigger a_same_group_as_its_poll before insert or update of poll_id, group_id on public.%I for each row execute function public.same_group_as_its_poll()', t);
  end loop;
end $$;

-- ---- 3. Each group's own view of its people -----------------------------------
-- Same column names as the tables they stand in for, so the code reading them
-- needn't change. A name, picture and host badge are the ones for that group.

create or replace view public.group_people with (security_invoker = true) as
  select m.group_id, m.id as member_id, u.id, m.user_id, u.email, m.display_name as player_name, m.role in ('host', 'cohost') as is_admin,
    u.created_at, u.updated_at, u.revolut_handle, u.monzo_handle, u.paypal_handle
  from public.group_members m join public.users u on u.user_id = m.user_id where m.left_at is null;

create or replace view public.group_directory with (security_invoker = true) as
  select group_id, user_id, player_name, is_admin, created_at,
    case when is_admin then revolut_handle end as revolut_handle, case when is_admin then monzo_handle end as monzo_handle,
    case when is_admin then paypal_handle end as paypal_handle
  from public.group_people;

-- People who've left keep their card: their nights are still in the history.
create or replace view public.group_players with (security_invoker = true) as
  select group_id, id as member_id, display_name as name, avatar_url, null::text as title, joined_at as created_at, tagline from public.group_members;

create or replace view public.group_push_tokens with (security_invoker = true) as
  select m.group_id, t.* from public.push_tokens t join public.group_members m on m.user_id = t.user_id where m.left_at is null;
create or replace view public.group_web_push_subscriptions with (security_invoker = true) as
  select m.group_id, t.* from public.web_push_subscriptions t join public.group_members m on m.user_id = t.user_id where m.left_at is null;
create or replace view public.group_notification_preferences with (security_invoker = true) as
  select m.group_id, t.* from public.notification_preferences t join public.group_members m on m.user_id = t.user_id where m.left_at is null;

revoke all on public.group_people, public.group_directory, public.group_players, public.group_push_tokens, public.group_web_push_subscriptions,
  public.group_notification_preferences from public, anon, authenticated;
grant select on public.group_people, public.group_directory, public.group_players, public.group_push_tokens, public.group_web_push_subscriptions,
  public.group_notification_preferences to service_role;
revoke all on function public.member_called(uuid, text), public.link_member(), public.link_winner(), public.login_joins_group_one(), public.card_to_member(),
  public.stays_in_its_group(), public.same_group_as_its_night(), public.same_group_as_its_poll() from public, anon, authenticated;

commit;
