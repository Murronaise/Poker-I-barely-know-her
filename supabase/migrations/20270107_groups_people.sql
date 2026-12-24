-- NOT APPLIED to the live database. Needs Toby's yes.
-- Taking somebody out of a group, and what happens when a host disappears.
-- After 20270106_groups_photo_list.sql. Undo: supabase/undo/20270107_groups_people_undo.sql
-- Like the rest of the joining functions, these are for the server only, and check for themselves who can do what.

begin;

-- ---- Taking somebody out ------------------------------------------------------

-- Whose login it was, so they can't walk straight back in under a new name.
alter table public.group_members add column if not exists removed_user uuid references auth.users(id) on delete set null;
create index if not exists group_members_removed_user_idx on public.group_members (removed_user) where removed_user is not null;

create or replace function public.join_group(p_code text, p_user uuid, p_member uuid, p_name text) returns jsonb
language plpgsql set search_path = '' as $f$
declare g public.groups%rowtype; m public.group_members%rowtype; want uuid := p_member; ask public.join_requests%rowtype; taken_out boolean;
begin
  -- One at a time, so two people can't take the same name.
  select * into g from public.groups where join_code = p_code for update;
  if not found then return '{"no":"code"}'; end if;
  if exists (select 1 from public.group_members where group_id = g.id and user_id = p_user and left_at is null) then
    return jsonb_build_object('in', true, 'already', true, 'group', g.id, 'link', g.link_code);
  end if;
  if g.closes_at is not null then return '{"no":"closing"}'; end if;

  taken_out := exists (select 1 from public.group_members where group_id = g.id and removed_user = p_user);
  if want is null then
    if not public.good_name(p_name) then return '{"no":"name"}'; end if;
    -- Typing a name that's already here is the same as picking it.
    want := public.member_called(g.id, p_name);
    if want is null then
      -- No slipping back in as somebody new. By their old name, a host decides.
      if taken_out then return '{"no":"removed"}'; end if;
      if (select count(*) from public.group_members where group_id = g.id) >= 200 then return '{"no":"full"}'; end if;
      insert into public.group_members (group_id, user_id, display_name) values (g.id, p_user, p_name);
      delete from public.join_requests where group_id = g.id and user_id = p_user;
      return jsonb_build_object('in', true, 'group', g.id, 'link', g.link_code, 'name', p_name);
    end if;
  end if;

  select * into m from public.group_members where id = want and group_id = g.id for update;
  if not found then return '{"no":"gone"}'; end if;
  if m.user_id is not null then return '{"no":"taken"}'; end if;

  if m.left_at is not null or m.role <> 'player' or public.has_played(m.id) or taken_out then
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
  update public.group_members set removed_user = null where group_id = p_group and removed_user = ask.user_id;
  delete from public.join_requests where group_id = p_group and (user_id = ask.user_id or member_id = m.id);
  return jsonb_build_object('user', ask.user_id, 'name', m.display_name);
end $f$;

-- The same as leaving, but it's a host who says so: nights and debts stay under the name.
create or replace function public.remove_member(p_group uuid, p_user uuid, p_member uuid) returns jsonb
language plpgsql set search_path = '' as $f$
declare me public.group_members%rowtype; m public.group_members%rowtype; s jsonb; done jsonb;
begin
  select settings into s from public.groups where id = p_group for update;
  select * into me from public.group_members where group_id = p_group and user_id = p_user and left_at is null and role in ('host', 'cohost');
  if not found then return '{"no":"host-only"}'; end if;
  select * into m from public.group_members where id = p_member and group_id = p_group and left_at is null for update;
  if not found or m.id = me.id then return '{"no":"gone"}'; end if;
  if m.role = 'host' or (m.role = 'cohost' and me.role <> 'host') then return '{"no":"host-only"}'; end if;
  if s ->> 'banker' = m.id::text then return '{"no":"their-money"}'; end if;
  if m.user_id is null then
    -- Toby's group still keeps its names in `players`.
    if p_group = '00000000-0000-4000-8000-000000000001' then return '{"no":"gone"}'; end if;
    if s ->> 'foodPayer' = m.id::text then return '{"no":"their-food"}'; end if;
    update public.group_members set left_at = now() where id = m.id;
    delete from public.join_requests where member_id = m.id;
    return jsonb_build_object('name', m.display_name);
  end if;
  done := public.leave_group(p_group, m.user_id);
  if done ? 'no' then return done; end if;
  update public.group_members set removed_user = m.user_id where id = m.id;
  return done || jsonb_build_object('user', m.user_id);
end $f$;

-- ---- A host who's disappeared -------------------------------------------------
-- A co-host can ask to take over (anybody can, if there isn't one). The host has two weeks to
-- say they're still here. If they don't, it changes hands, and the money stays with whoever holds it.

alter table public.groups
  add column if not exists claim_by uuid,
  add column if not exists claim_at timestamptz,
  add column if not exists claim_refused_at timestamptz;
do $$ begin
  alter table public.groups add constraint groups_claim_together check ((claim_by is null) = (claim_at is null));
exception when duplicate_object then null; end $$;

create or replace function public.ask_for_host(p_group uuid, p_user uuid) returns jsonb
language plpgsql set search_path = '' as $f$
declare g public.groups%rowtype; m public.group_members%rowtype; host public.group_members%rowtype;
begin
  select * into g from public.groups where id = p_group for update;
  -- Toby's looks after the whole app, so it isn't up for this.
  if not found or p_group = '00000000-0000-4000-8000-000000000001' then return '{"no":"first-host"}'; end if;
  select * into m from public.group_members where group_id = p_group and user_id = p_user and left_at is null;
  if not found or m.role = 'host' then return '{"no":"gone"}'; end if;
  if m.role = 'player' and exists (select 1 from public.group_members where group_id = p_group and role = 'cohost' and user_id is not null and left_at is null) then return '{"no":"cohosts-first"}'; end if;
  if g.closes_at is not null then return '{"no":"closing"}'; end if;
  if g.claim_by is not null then return '{"no":"claimed"}'; end if;
  if g.claim_refused_at > now() - interval '14 days' then return '{"no":"still-here"}'; end if;
  update public.groups set claim_by = m.id, claim_at = now() where id = p_group;
  select * into host from public.group_members where group_id = p_group and role = 'host' and left_at is null;
  return jsonb_build_object('host', host.user_id, 'name', m.display_name);
end $f$;

-- The host's still here, or whoever asked has changed their mind.
create or replace function public.stop_claim(p_group uuid, p_user uuid) returns jsonb
language plpgsql set search_path = '' as $f$
declare g public.groups%rowtype; me public.group_members%rowtype; asker uuid;
begin
  select * into g from public.groups where id = p_group for update;
  select * into me from public.group_members where group_id = p_group and user_id = p_user and left_at is null;
  if not found or g.claim_by is null then return '{"no":"gone"}'; end if;
  if me.role <> 'host' and me.id <> g.claim_by then return '{"no":"host-only"}'; end if;
  select user_id into asker from public.group_members where id = g.claim_by;
  update public.groups set claim_by = null, claim_at = null, claim_refused_at = case when me.role = 'host' then now() else claim_refused_at end where id = p_group;
  return jsonb_build_object('user', case when me.role = 'host' then asker end);
end $f$;

-- For the timed job. Refuses until the two weeks are up.
create or replace function public.take_over_group(p_group uuid) returns jsonb
language plpgsql set search_path = '' as $f$
declare g public.groups%rowtype; m public.group_members%rowtype; old public.group_members%rowtype; banker uuid;
begin
  select * into g from public.groups where id = p_group for update;
  if g.claim_at is null or g.claim_at > now() - interval '14 days' or g.closes_at is not null or p_group = '00000000-0000-4000-8000-000000000001' then return '{"no":"gone"}'; end if;
  select * into m from public.group_members where id = g.claim_by and group_id = p_group and user_id is not null and left_at is null for update;
  if not found then
    update public.groups set claim_by = null, claim_at = null where id = p_group;
    return '{"no":"gone"}';
  end if;
  select * into old from public.group_members where group_id = p_group and role = 'host' and left_at is null;
  if old.id is not null then
    -- Written down first, as when it's handed over: or every old debt would move with the host.
    banker := public.member_or(p_group, g.settings ->> 'banker', old.id);
    perform public.save_group_settings(p_group, g.settings || jsonb_build_object('banker', banker, 'foodPayer', public.member_or(p_group, g.settings ->> 'foodPayer', banker)), g.name, g.signed_out_can_view);
    update public.group_members set role = 'cohost' where id = old.id;
  end if;
  update public.group_members set role = 'host' where id = m.id;
  update public.groups set next_host = null, next_host_gets_money = false where id = p_group;
  return jsonb_build_object('name', m.display_name, 'user', m.user_id, 'old', old.display_name);
end $f$;

-- Nothing's left hanging if the host changes some other way, or whoever asked goes.
create or replace function public.claim_is_over() returns trigger
language plpgsql security definer set search_path = '' as $f$
begin
  if new.role = 'host' and old.role <> 'host' then
    update public.groups set claim_by = null, claim_at = null, claim_refused_at = null where id = new.group_id;
  elsif new.user_id is null or new.left_at is not null then
    update public.groups set claim_by = null, claim_at = null where id = new.group_id and claim_by = new.id;
  end if;
  return null;
end $f$;
drop trigger if exists claim_is_over on public.group_members;
create trigger claim_is_over after update of role, user_id, left_at on public.group_members for each row execute function public.claim_is_over();

do $$ declare f regprocedure; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('join_group', 'answer_join', 'remove_member', 'ask_for_host', 'stop_claim', 'take_over_group', 'claim_is_over') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

commit;
