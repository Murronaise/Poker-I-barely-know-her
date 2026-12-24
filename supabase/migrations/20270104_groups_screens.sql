-- NOT APPLIED to the live database. Needs Toby's yes.
-- Groups, step 6: starting, joining, handing over, leaving and closing a group.
-- After 20270103_groups_settings.sql. Undo: supabase/undo/20270104_groups_screens_undo.sql
--
-- Every function here is for the server only. It's given the user the server has
-- checked, and checks for itself what they can do. Refusals come back as short
-- words in {"no": "..."}; src/lib/groups/joining.ts says them in English.


-- ---- What's kept --------------------------------------------------------------

-- 8 letters and numbers, none that look alike. 30^8 of them, so not to be guessed.
create or replace function public.new_join_code() returns text
language sql volatile set search_path = '' as $f$
  -- 240 is 8 x 30: anything over is thrown away, so no letter's likelier than another.
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTVWXYZ', (b % 30) + 1, 1), '' order by n) from (
    select n, b from (select n, get_byte(raw, n) b from (select uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) as raw) r,
      generate_series(0, 63) n where n % 16 not in (6, 8)) x
    where b < 240 order by n limit 8) y
$f$;

alter table public.groups
  add column if not exists join_code text not null default public.new_join_code() constraint groups_join_code_key unique constraint groups_join_code_check check (join_code ~ '^[2-9A-HJKMNP-TV-Z]{8}$'),
  add column if not exists colour text not null default 'green' check (colour in ('green', 'blue', 'red', 'purple', 'grey')),
  add column if not exists emblem text not null default 'spade' check (emblem in ('spade', 'heart', 'diamond', 'club', 'crown', 'horseshoe')),
  add column if not exists next_host uuid,
  add column if not exists next_host_gets_money boolean not null default false,
  add column if not exists closes_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'groups_next_host_fkey') then
    alter table public.groups add constraint groups_next_host_fkey foreign key (id, next_host) references public.group_members (group_id, id) on delete set null (next_host);
  end if;
end $$;
create index if not exists groups_next_host_idx on public.groups (next_host);

-- Members can read their group, but not the code that lets people in: that's the hosts' to give out.
revoke select on public.groups from authenticated;
grant select (id, name, link_code, created_at, settings, signed_out_can_view, colour, emblem, closes_at) on public.groups to authenticated;

-- Somebody has picked a name that's played before, and the host hasn't answered.
create table if not exists public.join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid not null,
  refused boolean not null default false,
  created_at timestamptz not null default now(),
  nudged_at timestamptz,
  unique (group_id, user_id),
  foreign key (group_id, member_id) references public.group_members (group_id, id) on delete cascade
);
create index if not exists join_requests_user_idx on public.join_requests (user_id);
create index if not exists join_requests_member_idx on public.join_requests (group_id, member_id);

-- While this is being tried out, starting a group needs one of these from the app's owner.
create table if not exists public.start_codes (
  code text primary key default public.new_join_code(),
  note text check (char_length(note) <= 60),
  made_at timestamptz not null default now(),
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null
);
create index if not exists start_codes_used_by_idx on public.start_codes (used_by);

alter table public.join_requests enable row level security;
alter table public.start_codes enable row level security;
revoke all on public.join_requests, public.start_codes from public, anon, authenticated;
grant all on public.join_requests, public.start_codes to service_role;

-- ---- A login made to join another group ---------------------------------------
-- It isn't put in Toby's group, and its name only has to be free in its own.
-- The sign-up form says so. Saying it when it isn't true only gets you into less.

alter table public.users add column if not exists outside boolean not null default false;
drop index if exists public.users_player_name_norm_uniq;
create unique index users_player_name_norm_uniq on public.users (lower(btrim(player_name))) where not outside;

create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path to 'public' as $f$
declare
  requested text := btrim(coalesce(new.raw_user_meta_data->>'player_name', ''));
  is_outside boolean := coalesce(new.raw_user_meta_data->>'outside', '') = 'true';
  derived_name text;
begin
  if requested <> '' then
    derived_name := requested;
  else
    derived_name := 'Player-' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  insert into public.users (user_id, email, player_name, is_admin, outside)
  values (new.id, new.email, derived_name, false, is_outside)
  on conflict (user_id) do nothing;
  return new;
end $f$;

create or replace function public.users_guard_outside() returns trigger
language plpgsql set search_path to '' as $f$
begin
  if new.outside is distinct from old.outside and current_user in ('anon', 'authenticated') then
    raise exception 'That can''t be changed.' using errcode = '42501';
  end if;
  return new;
end $f$;
drop trigger if exists users_guard_outside on public.users;
create trigger users_guard_outside before update of outside on public.users for each row execute function public.users_guard_outside();

create or replace function public.login_joins_group_one() returns trigger
language plpgsql security definer set search_path to '' as $f$
declare one constant uuid := '00000000-0000-4000-8000-000000000001'; r text;
begin
  -- Made to join another group. If they join this one too, it's by its link like anywhere else.
  if new.outside then return null; end if;
  -- Somebody who's only in other groups stays out of this one.
  if tg_op = 'UPDATE' and not exists (select 1 from public.group_members where group_id = one and user_id = new.user_id) then return null; end if;
  r := case when not coalesce(new.is_admin, false) then 'player'
            when exists (select 1 from public.group_members where group_id = one and role = 'host' and user_id is distinct from new.user_id) then 'cohost' else 'host' end;
  update public.group_members set user_id = null, role = 'player'
    where group_id = one and user_id = new.user_id and lower(btrim(display_name)) <> lower(btrim(new.player_name));
  insert into public.group_members (group_id, user_id, display_name, role) values (one, new.user_id, btrim(new.player_name), r)
  on conflict (group_id, lower(btrim(display_name))) do update set user_id = excluded.user_id, display_name = excluded.display_name, role = excluded.role, left_at = null
    where group_members.user_id is null or group_members.user_id = excluded.user_id;
  return null;
end $f$;

-- A card in Toby's group is changed by whoever has that name in Toby's group. It used to go by the login's
-- name, and an outsider can have the same one.
drop policy if exists players_insert on public.players;
create policy players_insert on public.players for insert to authenticated with check ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host())
  or public.is_me_in('00000000-0000-4000-8000-000000000001', name));
drop policy if exists players_update on public.players;
create policy players_update on public.players for update to authenticated using ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host())
  or public.is_me_in('00000000-0000-4000-8000-000000000001', name))
  with check ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host())
  or public.is_me_in('00000000-0000-4000-8000-000000000001', name));

-- ---- Starting -----------------------------------------------------------------

-- The same names a login can have (users_player_name_format).
create or replace function public.good_name(p_name text) returns boolean
language sql immutable set search_path = '' as $f$
  select p_name is not null and p_name = btrim(p_name) and char_length(p_name) between 2 and 24
    and (p_name collate "C") ~ '^[A-Za-z0-9 _-]+$' and (p_name collate "C") !~ '[ _-]{2,}'
$f$;

create or replace function public.start_group(p_user uuid, p_code text, p_name text, p_colour text, p_emblem text, p_settings jsonb, p_host text, p_players text[]) returns jsonb
language plpgsql set search_path = '' as $f$
declare made public.groups%rowtype; n text;
begin
  if not public.good_name(p_host) then return '{"no":"name"}'; end if;
  if coalesce(array_length(p_players, 1), 0) > 40 then return '{"no":"full"}'; end if;
  if not exists (select 1 from public.groups where id = '00000000-0000-4000-8000-000000000001' and created_by = p_user) then
    update public.start_codes set used_at = now(), used_by = p_user where code = p_code and used_at is null;
    if not found then return '{"no":"start-code"}'; end if;
  end if;
  insert into public.groups (name, created_by, settings, colour, emblem) values (btrim(p_name), p_user, p_settings, p_colour, p_emblem) returning * into made;
  insert into public.group_members (group_id, user_id, display_name, role) values (made.id, p_user, p_host, 'host');
  foreach n in array coalesce(p_players, '{}') loop
    if not public.good_name(n) then raise exception 'start_group: % is not a name', n using errcode = '22023'; end if;
    insert into public.group_members (group_id, display_name) values (made.id, n) on conflict (group_id, lower(btrim(display_name))) do nothing;
  end loop;
  return jsonb_build_object('id', made.id, 'link', made.link_code, 'join', made.join_code);
end $f$;

-- ---- Joining ------------------------------------------------------------------

-- Anything behind a name that somebody else shouldn't be able to walk off with.
create or replace function public.has_played(p_member uuid) returns boolean
language sql stable set search_path = '' as $f$
  select exists (select 1 from public.game_players where member_id = p_member)
    or exists (select 1 from public.game_settlements where member_id = p_member)
    or exists (select 1 from public.payment_claims where member_id = p_member)
    or exists (select 1 from public.game_side_bets where winner_member_id = p_member)
    or exists (select 1 from public.group_members m join public.live_games l on l.group_id = m.group_id,
      jsonb_array_elements(case when jsonb_typeof(l.state -> 'players') = 'array' then l.state -> 'players' else '[]' end) p
      where m.id = p_member and public.member_called(m.group_id, p ->> 'name') = p_member)
$f$;

-- What somebody with the link sees before they're in: names, never results or money.
create or replace function public.at_the_door(p_code text) returns jsonb
language sql stable set search_path = '' as $f$
  select jsonb_build_object('id', g.id, 'name', g.name, 'colour', g.colour, 'emblem', g.emblem, 'settings', g.settings, 'closing', g.closes_at is not null,
    'host', (select display_name from public.group_members where group_id = g.id and role = 'host' and left_at is null limit 1),
    'names', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name, 'taken', m.user_id is not null, 'played', public.has_played(m.id)) order by lower(m.display_name))
      from public.group_members m where m.group_id = g.id and m.left_at is null), '[]'))
  from public.groups g where g.join_code = p_code
$f$;

-- As a member, by the name set out for them, or by one they've typed.
create or replace function public.join_group(p_code text, p_user uuid, p_member uuid, p_name text) returns jsonb
language plpgsql set search_path = '' as $f$
declare g public.groups%rowtype; m public.group_members%rowtype; want uuid := p_member; ask public.join_requests%rowtype;
begin
  -- One at a time, so two people can't take the same name.
  select * into g from public.groups where join_code = p_code for update;
  if not found then return '{"no":"code"}'; end if;
  if exists (select 1 from public.group_members where group_id = g.id and user_id = p_user and left_at is null) then
    return jsonb_build_object('in', true, 'already', true, 'group', g.id, 'link', g.link_code);
  end if;
  if g.closes_at is not null then return '{"no":"closing"}'; end if;

  if want is null then
    if not public.good_name(p_name) then return '{"no":"name"}'; end if;
    -- Typing a name that's already here is the same as picking it.
    want := public.member_called(g.id, p_name);
    if want is null then
      if (select count(*) from public.group_members where group_id = g.id) >= 200 then return '{"no":"full"}'; end if;
      insert into public.group_members (group_id, user_id, display_name) values (g.id, p_user, p_name);
      delete from public.join_requests where group_id = g.id and user_id = p_user;
      return jsonb_build_object('in', true, 'group', g.id, 'link', g.link_code, 'name', p_name);
    end if;
  end if;

  select * into m from public.group_members where id = want and group_id = g.id for update;
  if not found then return '{"no":"gone"}'; end if;
  if m.user_id is not null then return '{"no":"taken"}'; end if;

  if m.left_at is not null or m.role <> 'player' or public.has_played(m.id) then
    select * into ask from public.join_requests where group_id = g.id and user_id = p_user;
    if found and ask.member_id = m.id then
      return case when ask.refused then '{"no":"refused"}'::jsonb else jsonb_build_object('waiting', ask.id, 'again', true, 'group', g.id, 'name', m.display_name) end;
    end if;
    insert into public.join_requests (group_id, user_id, member_id) values (g.id, p_user, m.id)
      on conflict (group_id, user_id) do update set member_id = excluded.member_id, refused = false, created_at = now()
      returning * into ask;
    return jsonb_build_object('waiting', ask.id, 'group', g.id, 'name', m.display_name);
  end if;

  update public.group_members set user_id = p_user, joined_at = now() where id = m.id;
  delete from public.join_requests where group_id = g.id and user_id = p_user;
  return jsonb_build_object('in', true, 'group', g.id, 'link', g.link_code, 'name', m.display_name);
end $f$;

create or replace function public.answer_join(p_group uuid, p_user uuid, p_request uuid, p_yes boolean) returns jsonb
language plpgsql set search_path = '' as $f$
declare ask public.join_requests%rowtype; m public.group_members%rowtype;
begin
  perform 1 from public.groups where id = p_group for update;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_user and left_at is null and role in ('host', 'cohost')) then return '{"no":"host-only"}'; end if;
  select * into ask from public.join_requests where id = p_request and group_id = p_group and not refused;
  if not found then return '{"no":"gone"}'; end if;
  select * into m from public.group_members where id = ask.member_id;
  if not p_yes then
    update public.join_requests set refused = true where id = ask.id;
    return jsonb_build_object('user', ask.user_id, 'name', m.display_name);
  end if;
  if m.user_id is not null or exists (select 1 from public.group_members where group_id = p_group and user_id = ask.user_id) then
    delete from public.join_requests where id = ask.id;
    return '{"no":"taken"}';
  end if;
  update public.group_members set user_id = ask.user_id, left_at = null, joined_at = now() where id = m.id;
  delete from public.join_requests where group_id = p_group and (user_id = ask.user_id or member_id = m.id);
  return jsonb_build_object('user', ask.user_id, 'name', m.display_name);
end $f$;

-- ---- Leaving and handing over -------------------------------------------------

-- The nights stay under the name, with whatever's owed.
create or replace function public.leave_group(p_group uuid, p_user uuid) returns jsonb
language plpgsql set search_path = '' as $f$
declare g public.groups%rowtype; m public.group_members%rowtype; s jsonb; was_settings jsonb;
begin
  select * into g from public.groups where id = p_group for update;
  select * into m from public.group_members where group_id = p_group and user_id = p_user and left_at is null for update;
  if not found then return '{"no":"gone"}'; end if;
  if m.role = 'host' then return '{"no":"host"}'; end if;
  if g.settings ->> 'banker' = m.id::text then return '{"no":"money"}'; end if;
  -- Nights they paid the food on get their name written down first.
  if g.settings ->> 'foodPayer' = m.id::text then
    perform public.save_group_settings(p_group, g.settings - 'foodPayer', g.name, g.signed_out_can_view);
  end if;
  if g.next_host = m.id then update public.groups set next_host = null, next_host_gets_money = false where id = p_group; end if;
  delete from public.rsvps r using public.polls p where p.id = r.poll_id and r.group_id = p_group and r.user_id = p_user and p.status in ('open', 'confirmed');
  update public.group_members set user_id = null, left_at = now(), role = 'player' where id = m.id;
  -- Toby's group still keeps its co-hosts on the login as well.
  if p_group = '00000000-0000-4000-8000-000000000001' then update public.users set is_admin = false where user_id = p_user and is_admin; end if;
  return jsonb_build_object('name', m.display_name);
end $f$;

-- Nobody to hand it to (p_member empty) takes the offer back.
create or replace function public.offer_host(p_group uuid, p_user uuid, p_member uuid, p_money boolean) returns jsonb
language plpgsql set search_path = '' as $f$
declare m public.group_members%rowtype;
begin
  perform 1 from public.groups where id = p_group for update;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_user and left_at is null and role = 'host') then return '{"no":"host-only"}'; end if;
  if p_member is null then
    update public.groups set next_host = null, next_host_gets_money = false where id = p_group;
    return '{}';
  end if;
  select * into m from public.group_members where id = p_member and group_id = p_group and left_at is null and user_id is not null and user_id <> p_user;
  if not found then return '{"no":"gone"}'; end if;
  update public.groups set next_host = m.id, next_host_gets_money = coalesce(p_money, false) where id = p_group;
  return jsonb_build_object('user', m.user_id, 'name', m.display_name);
end $f$;

create or replace function public.answer_host(p_group uuid, p_user uuid, p_yes boolean) returns jsonb
language plpgsql set search_path = '' as $f$
declare g public.groups%rowtype; m public.group_members%rowtype; old public.group_members%rowtype; banker uuid; food uuid;
begin
  select * into g from public.groups where id = p_group for update;
  select * into m from public.group_members where group_id = p_group and user_id = p_user and left_at is null for update;
  if not found or g.next_host is distinct from m.id then return '{"no":"gone"}'; end if;
  select * into old from public.group_members where group_id = p_group and role = 'host' and left_at is null;
  if p_yes then
    -- Say out loud who holds the money before the host changes: with nothing
    -- written down it goes by the host, and every old debt would move with it.
    banker := public.member_or(p_group, g.settings ->> 'banker', old.id);
    food := public.member_or(p_group, g.settings ->> 'foodPayer', banker);
    perform public.save_group_settings(p_group, g.settings || jsonb_build_object('banker', case when g.next_host_gets_money then m.id else banker end,
      'foodPayer', case when g.next_host_gets_money and food = banker then m.id else food end), g.name, g.signed_out_can_view);
    update public.group_members set role = 'cohost' where id = old.id;
    update public.group_members set role = 'host' where id = m.id;
    if p_group = '00000000-0000-4000-8000-000000000001' then update public.users set is_admin = true where user_id = m.user_id and not outside and not is_admin; end if;
  end if;
  update public.groups set next_host = null, next_host_gets_money = false where id = p_group;
  return jsonb_build_object('user', old.user_id, 'name', m.display_name);
end $f$;

-- ---- Closing ------------------------------------------------------------------

-- A week to change your mind. p_name is typed by the host, so it can't be done by a stray tap.
create or replace function public.close_group(p_group uuid, p_user uuid, p_name text) returns jsonb
language plpgsql set search_path = '' as $f$
declare g public.groups%rowtype;
begin
  select * into g from public.groups where id = p_group for update;
  if p_group = '00000000-0000-4000-8000-000000000001' then return '{"no":"first-group"}'; end if;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_user and left_at is null and role = 'host') then return '{"no":"host-only"}'; end if;
  if lower(btrim(coalesce(p_name, ''))) <> lower(btrim(g.name)) then return '{"no":"group-name"}'; end if;
  update public.groups set closes_at = coalesce(closes_at, now() + interval '7 days') where id = p_group returning * into g;
  return jsonb_build_object('closes', g.closes_at);
end $f$;

create or replace function public.keep_group(p_group uuid, p_user uuid) returns jsonb
language plpgsql set search_path = '' as $f$
begin
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_user and left_at is null and role = 'host') then return '{"no":"host-only"}'; end if;
  update public.groups set closes_at = null where id = p_group;
  return '{}';
end $f$;

-- For the timed job, once it's taken the photos away. Refuses until the week's up.
create or replace function public.remove_closed_group(p_group uuid) returns boolean
language plpgsql set search_path = '' as $f$
declare t text;
begin
  perform 1 from public.groups where id = p_group and id <> '00000000-0000-4000-8000-000000000001' and closes_at <= now() for update;
  if not found then return false; end if;
  for t in select c.table_name from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'group_id' and b.table_type = 'BASE TABLE' and c.table_name <> 'group_members' order by 1 loop
    execute format('delete from public.%I where group_id = $1', t) using p_group;
  end loop;
  update public.groups set next_host = null where id = p_group;
  delete from public.group_members where group_id = p_group;
  delete from public.groups where id = p_group;
  return true;
end $f$;

do $$ declare f regprocedure; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('new_join_code', 'good_name', 'start_group', 'has_played', 'at_the_door',
    'join_group', 'answer_join', 'leave_group', 'offer_host', 'answer_host', 'close_group', 'keep_group', 'remove_closed_group', 'users_guard_outside', 'login_joins_group_one', 'handle_new_auth_user') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant execute on function public.member_called(uuid, text) to service_role;

