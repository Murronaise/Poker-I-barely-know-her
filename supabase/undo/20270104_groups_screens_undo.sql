-- Takes away 20270104_groups_screens.sql. It won't if anybody has started a
-- group, asked to join one, or made a login for one: that would lose something.
begin;
do $$ begin
  if exists (select 1 from public.users where outside) or exists (select 1 from public.join_requests) or exists (select 1 from public.start_codes where used_at is not null)
    or exists (select 1 from public.groups where closes_at is not null or next_host is not null) then
    raise exception 'These screens have been used, so this can''t be undone without losing something.';
  end if;
end $$;
drop function if exists public.start_group(uuid, text, text, text, text, jsonb, text, text[]), public.at_the_door(text), public.join_group(text, uuid, uuid, text), public.answer_join(uuid, uuid, uuid, boolean),
  public.leave_group(uuid, uuid), public.offer_host(uuid, uuid, uuid, boolean), public.answer_host(uuid, uuid, boolean), public.close_group(uuid, uuid, text), public.keep_group(uuid, uuid),
  public.remove_closed_group(uuid), public.has_played(uuid), public.good_name(text);
drop table if exists public.join_requests, public.start_codes;
alter table public.groups drop column if exists join_code, drop column if exists colour, drop column if exists emblem, drop constraint if exists groups_next_host_fkey,
  drop column if exists next_host, drop column if exists next_host_gets_money, drop column if exists closes_at;
drop function if exists public.new_join_code();
grant select on public.groups to authenticated;
drop trigger if exists users_guard_outside on public.users;
drop function if exists public.users_guard_outside();

create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path to 'public' as $f$
declare requested text := btrim(coalesce(new.raw_user_meta_data->>'player_name', '')); derived_name text;
begin
  if requested <> '' then derived_name := requested; else derived_name := 'Player-' || substr(replace(new.id::text, '-', ''), 1, 8); end if;
  insert into public.users (user_id, email, player_name, is_admin) values (new.id, new.email, derived_name, false) on conflict (user_id) do nothing;
  return new;
end $f$;
create or replace function public.login_joins_group_one() returns trigger
language plpgsql security definer set search_path to '' as $f$
declare one constant uuid := '00000000-0000-4000-8000-000000000001'; r text;
begin
  if tg_op = 'UPDATE' and not exists (select 1 from public.group_members where group_id = one and user_id = new.user_id) then return null; end if;
  r := case when not coalesce(new.is_admin, false) then 'player'
            when exists (select 1 from public.group_members where group_id = one and role = 'host' and user_id is distinct from new.user_id) then 'cohost' else 'host' end;
  update public.group_members set user_id = null, role = 'player' where group_id = one and user_id = new.user_id and lower(btrim(display_name)) <> lower(btrim(new.player_name));
  insert into public.group_members (group_id, user_id, display_name, role) values (one, new.user_id, btrim(new.player_name), r)
  on conflict (group_id, lower(btrim(display_name))) do update set user_id = excluded.user_id, display_name = excluded.display_name, role = excluded.role
    where group_members.user_id is null or group_members.user_id = excluded.user_id;
  return null;
end $f$;
drop index if exists public.users_player_name_norm_uniq;
alter table public.users drop column if exists outside;
create unique index users_player_name_norm_uniq on public.users (lower(btrim(player_name)));
drop policy if exists players_insert on public.players;
create policy players_insert on public.players for insert to authenticated with check ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host())
  or ('00000000-0000-4000-8000-000000000001' in (select public.groups_im_in()) and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and lower(u.player_name) = lower(players.name))));
drop policy if exists players_update on public.players;
create policy players_update on public.players for update to authenticated using ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host())
  or ('00000000-0000-4000-8000-000000000001' in (select public.groups_im_in()) and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and lower(u.player_name) = lower(players.name))))
  with check ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host())
  or ('00000000-0000-4000-8000-000000000001' in (select public.groups_im_in()) and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and lower(u.player_name) = lower(players.name))));
commit;
