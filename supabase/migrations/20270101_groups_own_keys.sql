-- NOT APPLIED to the live database. On the test database since 24 December 2026.
-- Goes on with 20261230_groups_groundwork.sql and 20261231_groups_site.sql, before the site that needs them.
--
-- Some things could only exist once in the whole database: one lock-in rule, one alert per date, one calendar per
-- year, one merge per nickname. A second group would have been told "already done". Now it's once per group.
--
-- The site that's live while this goes on can't save the lock-in rule until the new one is up (its save names the
-- old key). Everything else carries on.

begin;

alter table public.app_settings drop constraint if exists app_settings_pkey, add primary key (group_id, key);
do $$ declare k text; begin
  -- Its key isn't named after the table.
  for k in select conname from pg_constraint where conrelid = 'public.push_sends'::regclass and contype = 'p' loop
    execute format('alter table public.push_sends drop constraint %I', k);
  end loop;
end $$;
alter table public.push_sends add primary key (group_id, kind, ref);
alter table public.player_aliases drop constraint if exists player_aliases_pkey, add primary key (group_id, alias_lower);
drop index if exists public.polls_weekend_start_date_unique;
create unique index if not exists polls_group_weekend_unique on public.polls (group_id, weekend_start_date);

-- Going in or out of a locked-in night is noted in the night's own group, and only if that group locked it in.
drop function if exists public.note_night_change(uuid, uuid, boolean);
create or replace function public.note_night_change(p_user_id uuid, p_option_id uuid, p_came_in boolean, p_group uuid default null) returns void
language sql set search_path = '' as $$
  insert into public.night_changes (group_id, night, user_id, player_name, came_in)
  select o.group_id, o.game_date, u.user_id, coalesce(m.display_name, u.player_name), p_came_in
  from public.poll_options o
  join public.push_sends s on s.group_id = o.group_id and s.kind = 'game-confirmed' and s.ref = to_char(o.game_date, 'YYYY-MM-DD')
  join public.users u on u.user_id = p_user_id
  left join public.group_members m on m.group_id = o.group_id and m.user_id = u.user_id
  where o.id = p_option_id and (p_group is null or o.group_id = p_group);
$$;
revoke all on function public.note_night_change(uuid, uuid, boolean, uuid) from public, anon, authenticated;
grant execute on function public.note_night_change(uuid, uuid, boolean, uuid) to service_role;

commit;
