-- NOT APPLIED to the live database (24 December 2026). Needs Toby's yes.
-- Groups, step 2: the groundwork. Only adds. No name, amount or date changes,
-- and the site carries on without knowing any of this is here.
-- Undo: supabase/undo/20261230_groups_groundwork_undo.sql
--
-- 1. Two new tables: groups, and who's in them.
-- 2. A group_id on everything that belongs to a group. It fills itself in with
--    group one, so today's site needn't send it. STEP 4 MUST TAKE THAT DEFAULT
--    AWAY, or anything that forgets its group lands quietly in group one.
-- 3. A member_id beside each player's name. New rows don't get one yet:
--    rebuild_members() fills them all in, and is run again just before step 3.

begin;

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  link_code text not null unique default replace(gen_random_uuid()::text, '-', '') check (char_length(link_code) between 8 and 64),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  settings jsonb not null default '{}' check (jsonb_typeof(settings) = 'object'),
  signed_out_can_view boolean not null default false
);

create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id),
  -- Empty until somebody claims it: plenty of players have no login.
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null check (display_name = btrim(display_name) and char_length(display_name) between 1 and 64),
  role text not null default 'player' check (role in ('host', 'cohost', 'player')),
  avatar_url text,
  tagline text,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  -- Lets other tables insist that a member is from the same group as the row.
  unique (group_id, id),
  unique (group_id, user_id)
);
create unique index if not exists group_members_name_uniq on public.group_members (group_id, lower(btrim(display_name)));
create index if not exists group_members_user_idx on public.group_members (user_id);
create index if not exists groups_created_by_idx on public.groups (created_by);

-- Shut to everyone but the server until step 4 writes the rules.
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
revoke all on public.groups, public.group_members from public, anon, authenticated;
grant all on public.groups, public.group_members to service_role;

insert into public.groups (id, name, created_by, signed_out_can_view)
select '00000000-0000-4000-8000-000000000001', 'Home game',
  (select user_id from public.users where is_admin order by created_at, id limit 1), true
on conflict (id) do nothing;

do $$
declare t text; pair text[];
begin
  foreach t in array array['app_settings','audit_log','blind_alerts','chip_count_requests','deleted_games','game_events','game_notes',
    'game_photos','game_players','game_reactions','game_settlements','game_side_bets','games','live_games','night_changes','payment_claims',
    'player_aliases','player_invites','points_nights','poll_options','polls','push_sends','rsvps','tv_screens'] loop
    execute format('alter table public.%I add column if not exists group_id uuid default ''00000000-0000-4000-8000-000000000001'' constraint %I references public.groups(id)', t, t||'_group_id_fkey');
    execute format('create index if not exists %I on public.%I (group_id)', t||'_group_id_idx', t);
  end loop;
  foreach pair slice 1 in array array[['chip_count_requests','member_id'],['game_events','member_id'],['game_players','member_id'],
    ['game_settlements','member_id'],['night_changes','member_id'],['payment_claims','member_id'],['player_invites','member_id'],['game_side_bets','winner_member_id']] loop
    execute format('alter table public.%I add column if not exists %I uuid', pair[1], pair[2]);
    if not exists (select 1 from pg_constraint where conname = pair[1]||'_member_fkey') then
      execute format('alter table public.%I add constraint %I foreign key (group_id, %I) references public.group_members (group_id, id) on delete set null (%I)', pair[1], pair[1]||'_member_fkey', pair[2], pair[2]);
    end if;
    execute format('create index if not exists %I on public.%I (%I)', pair[1]||'_member_idx', pair[1], pair[2]);
  end loop;
end $$;

-- Works the members out afresh from today's logins, player cards, merged names
-- and history, then links each named row to its person. Safe to run any number
-- of times while the site still goes by names. It refuses once there's a second
-- group, and step 3 must drop it: from then on the members are the real thing.
create or replace function public.rebuild_members() returns integer
language plpgsql set search_path to '' as $f$
declare one constant uuid := '00000000-0000-4000-8000-000000000001'; made integer;
begin
  if (select count(*) from public.groups) <> 1 then
    raise exception 'rebuild_members: only for when there is one group';
  end if;
  delete from public.group_members;

  -- Merged names, followed up to five steps like canonicalisePlayerName().
  drop table if exists pg_temp.merged;
  create temp table merged on commit drop as
    with recursive hop(a, c, n) as (
      select lower(btrim(alias_lower)), lower(btrim(canonical_name)), 1 from public.player_aliases
      union all
      select h.a, lower(btrim(p.canonical_name)), h.n + 1 from hop h join public.player_aliases p on lower(btrim(p.alias_lower)) = h.c
      where h.n < 5 and lower(btrim(p.canonical_name)) <> h.c)
    select distinct on (a) a, c from hop order by a, n desc;

  insert into public.group_members (group_id, user_id, display_name, role, joined_at)
  select one, u.user_id, btrim(u.player_name),
    case when not coalesce(u.is_admin, false) then 'player'
         when u.user_id = (select user_id from public.users where is_admin order by created_at, id limit 1) then 'host' else 'cohost' end,
    coalesce(u.created_at, now())
  from public.users u;

  insert into public.group_members (group_id, display_name, joined_at)
  select distinct on (key) one, name, coalesce(since, now()) from (
    select coalesce(m.c, lower(btrim(s.name))) key, btrim(s.name) name, s.since, m.c is null as own, s.src
    from (select name, created_at since, 1 src from public.players
      union all select canonical_name, created_at, 2 from public.player_aliases
      union all select player_name, null, 3 from public.game_players where not is_guest
      union all select player_name, null, 4 from public.game_settlements
      union all select player_name, null, 5 from public.payment_claims
      union all select player_name, null, 6 from public.player_invites) s
    left join pg_temp.merged m on m.a = lower(btrim(s.name))
    where btrim(s.name) <> '') x
  where not exists (select 1 from public.group_members g where g.group_id = one and lower(g.display_name) = x.key)
    -- A guest who also has a row of money isn't a member because of it.
    and not (x.src >= 4 and exists (select 1 from public.game_players p where p.is_guest and lower(btrim(p.player_name)) = x.key))
  order by key, own desc, src;

  update public.group_members g set avatar_url = p.avatar_url, tagline = p.tagline
  from public.players p where lower(btrim(p.name)) = lower(g.display_name);

  update public.game_players r set member_id = g.id from public.group_members g
    where not r.is_guest and lower(g.display_name) = coalesce((select c from pg_temp.merged where a = lower(btrim(r.player_name))), lower(btrim(r.player_name)));
  update public.game_settlements r set member_id = g.id from public.group_members g
    where lower(g.display_name) = coalesce((select c from pg_temp.merged where a = lower(btrim(r.player_name))), lower(btrim(r.player_name)));
  update public.payment_claims r set member_id = g.id from public.group_members g
    where lower(g.display_name) = coalesce((select c from pg_temp.merged where a = lower(btrim(r.player_name))), lower(btrim(r.player_name)));
  update public.game_events r set member_id = g.id from public.group_members g
    where lower(g.display_name) = coalesce((select c from pg_temp.merged where a = lower(btrim(r.player_name))), lower(btrim(r.player_name)))
      and not exists (select 1 from public.game_players p where p.game_id = r.game_id and p.is_guest and lower(btrim(p.player_name)) = lower(btrim(r.player_name)));
  update public.player_invites r set member_id = g.id from public.group_members g
    where lower(g.display_name) = coalesce((select c from pg_temp.merged where a = lower(btrim(r.player_name))), lower(btrim(r.player_name)));
  update public.game_side_bets r set winner_member_id = g.id from public.group_members g
    where lower(g.display_name) = coalesce((select c from pg_temp.merged where a = lower(btrim(r.winner_name))), lower(btrim(r.winner_name)));
  -- These two were made by a login, so go by the login.
  update public.chip_count_requests r set member_id = g.id from public.group_members g where g.user_id = r.user_id;
  update public.night_changes r set member_id = g.id from public.group_members g where g.user_id = r.user_id;

  select count(*) into made from public.group_members;
  return made;
end $f$;
revoke all on function public.rebuild_members() from public, anon, authenticated;
grant execute on function public.rebuild_members() to service_role;

select public.rebuild_members();

commit;
