-- Each night remembers who held its money, and changing a group's settings.
--
-- After 20270102_groups_doors.sql. Undo: supabase/undo/20270103_groups_settings_undo.sql
--
-- A night with nothing written on it goes by the group's settings, so nothing
-- changes for a group that never changes them. When a group picks somebody
-- else to hold its money, every night so far has the old name written on it in
-- the same step: old debts stay between the people who had them.

alter table public.games add column if not exists banker text, add column if not exists food_payer text;
comment on column public.games.banker is 'Who held the money that night, as written on that night. Empty: whoever the group''s settings say.';
comment on column public.games.food_payer is 'Who paid for the food that night, as written on that night. Empty: whoever the group''s settings say.';

-- The list of changes can have one to the settings.
alter table public.audit_log drop constraint if exists audit_log_entity_type_check;
alter table public.audit_log add constraint audit_log_entity_type_check check (entity_type in ('game', 'settlement', 'player', 'note', 'alias', 'settings'));

-- Somebody the settings name, if they're still in the group.
create or replace function public.member_or(p_group uuid, p_id text, p_otherwise uuid) returns uuid
language sql stable set search_path = '' as $$
  select coalesce((select id from public.group_members where group_id = p_group and id::text = p_id and left_at is null), p_otherwise);
$$;

-- Returns how many nights had a name written on them.
create or replace function public.save_group_settings(p_group uuid, p_settings jsonb, p_name text, p_open boolean) returns integer
language plpgsql set search_path = '' as $$
declare
  was jsonb;
  the_host uuid;
  old_banker uuid; new_banker uuid; old_food uuid; new_food uuid;
  n integer := 0;
begin
  if jsonb_typeof(p_settings) is distinct from 'object' then
    raise exception 'save_group_settings: settings must be an object' using errcode = '22023';
  end if;
  -- One change at a time.
  select settings into was from public.groups where id = p_group for update;
  if not found then
    raise exception 'save_group_settings: no such group' using errcode = '22023';
  end if;
  select id into the_host from public.group_members where group_id = p_group and role = 'host' and left_at is null limit 1;

  if (p_settings ? 'banker' and public.member_or(p_group, p_settings ->> 'banker', null) is null)
     or (p_settings ? 'foodPayer' and public.member_or(p_group, p_settings ->> 'foodPayer', null) is null) then
    raise exception 'save_group_settings: they are not in this group' using errcode = '23503';
  end if;

  -- The same rule as settingsFrom() in src/lib/groups/settings.ts.
  old_banker := public.member_or(p_group, was ->> 'banker', the_host);
  new_banker := public.member_or(p_group, p_settings ->> 'banker', the_host);
  old_food := public.member_or(p_group, was ->> 'foodPayer', old_banker);
  new_food := public.member_or(p_group, p_settings ->> 'foodPayer', new_banker);

  if old_banker is distinct from new_banker then
    update public.games g set banker = coalesce(
      -- They may have been written down under another name that night.
      (select p.player_name from public.game_players p where p.game_id = g.id and p.member_id = old_banker and p.is_guest is not true limit 1),
      (select m.display_name from public.group_members m where m.id = old_banker))
    where g.group_id = p_group and g.banker is null;
    get diagnostics n = row_count;
  end if;
  if old_food is distinct from new_food then
    update public.games g set food_payer = coalesce(
      (select p.player_name from public.game_players p where p.game_id = g.id and p.member_id = old_food and p.is_guest is not true limit 1),
      (select m.display_name from public.group_members m where m.id = old_food))
    where g.group_id = p_group and g.food_payer is null;
  end if;

  update public.groups set settings = p_settings, name = p_name, signed_out_can_view = p_open where id = p_group;
  return n;
end $$;

revoke all on function public.member_or(uuid, text, uuid), public.save_group_settings(uuid, jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.member_or(uuid, text, uuid), public.save_group_settings(uuid, jsonb, text, boolean) to service_role;
