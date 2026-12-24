-- Undo for 20270107_groups_people.sql. Anybody taken out could then join again under a new name.
begin;
drop trigger if exists claim_is_over on public.group_members;
drop function if exists public.claim_is_over();
drop function if exists public.remove_member(uuid, uuid, uuid);
drop function if exists public.ask_for_host(uuid, uuid);
drop function if exists public.stop_claim(uuid, uuid);
drop function if exists public.take_over_group(uuid);
alter table public.groups drop constraint if exists groups_claim_together, drop column if exists claim_by, drop column if exists claim_at, drop column if exists claim_refused_at;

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

alter table public.group_members drop column if exists removed_user;
commit;
