-- Undoes 20270101_groups_own_keys.sql. Run before the other two groups undos. Stops with an error, changing nothing,
-- if two groups have the same setting, alert, nickname or calendar by then.

begin;

alter table public.app_settings drop constraint app_settings_pkey, add constraint app_settings_pkey primary key (key), alter column group_id drop not null;
alter table public.push_sends drop constraint push_sends_pkey, add constraint push_sends_kind_ref_key primary key (kind, ref), alter column group_id drop not null;
alter table public.player_aliases drop constraint player_aliases_pkey, add constraint player_aliases_pkey primary key (alias_lower), alter column group_id drop not null;
drop index if exists public.polls_group_weekend_unique;
create unique index if not exists polls_weekend_start_date_unique on public.polls (weekend_start_date);

drop function if exists public.note_night_change(uuid, uuid, boolean, uuid);
create or replace function public.note_night_change(p_user_id uuid, p_option_id uuid, p_came_in boolean) returns void
language sql set search_path = '' as $$
  INSERT INTO public.night_changes (night, user_id, player_name, came_in)
  SELECT o.game_date, u.user_id, u.player_name, p_came_in
  FROM public.poll_options o
  JOIN public.push_sends s ON s.kind = 'game-confirmed' AND s.ref = to_char(o.game_date, 'YYYY-MM-DD')
  JOIN public.users u ON u.user_id = p_user_id
  WHERE o.id = p_option_id;
$$;
revoke all on function public.note_night_change(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.note_night_change(uuid, uuid, boolean) to service_role;

commit;
