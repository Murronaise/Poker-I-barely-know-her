-- NOT APPLIED to the live database (24 December 2026). Needs Toby's yes.
-- Groups, step 4: the database's own rules. Needs 20261230, 20261231 and
-- 20270101 first. Undo: supabase/undo/20270102_groups_doors_undo.sql
--
-- Every rule used to ask "is this person an admin?" of the whole app. Now it
-- asks about the row's own group:
--   seeing       its members, or anyone at all if the group's open (only
--                Toby's is). The live table and chip counts: members only.
--   changing     its hosts and co-hosts
--   your own     votes, reactions, side bets, payments: only in a group you're in
-- Being the app's owner opens no other group's door (Toby, 24 December 2026).
-- What the owner alone has is the app's own things: feedback, visits, job
-- records and backups.
--
-- STILL TO DO, once every action sends its group (src/lib/groups/ungrouped.test.ts
-- is empty): take the default off group_id, and off p_group below. Until then,
-- something that forgets its group means Toby's, and is refused unless whoever's
-- asking is allowed to do it there.

begin;

-- ---- Who you are, in which groups --------------------------------------------
-- They only ever answer about whoever's asking.

create or replace function public.groups_im_in() returns setof uuid
language sql stable security definer set search_path to '' as $f$
  select group_id from public.group_members where user_id = (select auth.uid()) and left_at is null
$f$;

create or replace function public.groups_i_host() returns setof uuid
language sql stable security definer set search_path to '' as $f$
  select group_id from public.group_members where user_id = (select auth.uid()) and left_at is null and role in ('host', 'cohost')
$f$;

create or replace function public.groups_i_can_see() returns setof uuid
language sql stable security definer set search_path to '' as $f$
  select id from public.groups where signed_out_can_view
  union select group_id from public.group_members where user_id = (select auth.uid()) and left_at is null
$f$;

-- Whose emails and payment names a host can see: people in a group they host.
create or replace function public.people_i_host() returns setof uuid
language sql stable security definer set search_path to '' as $f$
  select m.user_id from public.group_members m
  where m.user_id is not null and m.left_at is null and m.group_id in (select public.groups_i_host())
$f$;

-- Is that name (or one merged into it) me, in that group?
create or replace function public.is_me_in(p_group uuid, p_name text) returns boolean
language sql stable security definer set search_path to '' as $f$
  select exists (select 1 from public.group_members
    where group_id = p_group and user_id = (select auth.uid()) and left_at is null and id = public.member_called(p_group, p_name))
$f$;

create or replace function public.i_own_the_app() returns boolean
language sql stable security definer set search_path to '' as $f$
  select exists (select 1 from public.groups where id = '00000000-0000-4000-8000-000000000001' and created_by = (select auth.uid()))
$f$;

revoke all on function public.groups_im_in(), public.groups_i_host(), public.groups_i_can_see(), public.people_i_host(), public.is_me_in(uuid, text), public.i_own_the_app() from public;
grant execute on function public.groups_im_in(), public.groups_i_host(), public.groups_i_can_see(), public.people_i_host(), public.is_me_in(uuid, text), public.i_own_the_app() to anon, authenticated, service_role;

-- ---- The rules ---------------------------------------------------------------

do $$ declare p record; begin
  for p in select tablename, policyname from pg_policies where schemaname = 'public' and tablename = any (array['app_settings','audit_log','chip_count_requests','cron_runs','deleted_games','feedback','game_events','game_notes','game_players','game_reactions',
    'game_records','game_settlements','game_side_bets','games','group_members','groups','live_games','payment_claims','player_aliases','players',
    'points_nights','poll_options','polls','push_sends','rsvps','site_visits','users']) loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

do $$
declare
  t text; v text; rule text[];
  see  constant text := 'group_id in (select public.groups_i_can_see())';
  mine constant text := 'group_id in (select public.groups_im_in())';
  host constant text := 'group_id in (select public.groups_i_host())';
begin
  -- table, who can see it, what its hosts can do
  foreach rule slice 1 in array array[
    ['games', see, 'insert update delete'], ['game_players', see, 'insert update delete'], ['game_events', see, 'insert'],
    ['game_settlements', see, 'insert delete'], ['deleted_games', see, 'insert delete'], ['player_aliases', see, 'insert delete'],
    ['points_nights', see, 'insert update delete'], ['polls', see, 'insert update delete'], ['poll_options', see, 'insert update delete'],
    ['rsvps', see, ''], ['game_reactions', see, ''], ['game_side_bets', see, 'update delete'], ['group_members', see, ''],
    ['live_games', mine, 'insert update delete'],
    ['game_notes', host, 'insert update delete'], ['app_settings', host, ''], ['audit_log', host, ''],
    ['chip_count_requests', '(user_id = (select auth.uid()) and '||mine||') or '||host, 'update'],
    ['payment_claims', '(claimed_by = (select auth.uid()) and '||mine||') or '||host, 'update delete'],
    ['push_sends', 'kind = ''game-confirmed'' and '||see, '']
  ] loop
    t := rule[1];
    execute format('create policy %I on public.%I for select to anon, authenticated using (%s)', t||'_see', t, rule[2]);
    foreach v in array string_to_array(rule[3], ' ') loop
      execute format('create policy %I on public.%I for %s to authenticated %s', t||'_host_'||v, t, v,
        case v when 'insert' then 'with check ('||host||')' when 'delete' then 'using ('||host||')' else 'using ('||host||') with check ('||host||')' end);
    end loop;
  end loop;
end $$;

create policy groups_see on public.groups for select to authenticated using (id in (select public.groups_im_in()));

-- What a player does for themselves, in a group they're in.
create policy rsvps_insert_self on public.rsvps for insert to authenticated
  with check (user_id = (select auth.uid()) and group_id in (select public.groups_im_in()));
create policy rsvps_update_self on public.rsvps for update to authenticated
  using (user_id = (select auth.uid()) and group_id in (select public.groups_im_in()))
  with check (user_id = (select auth.uid()) and group_id in (select public.groups_im_in()));
create policy rsvps_delete_self on public.rsvps for delete to authenticated
  using (user_id = (select auth.uid()) and group_id in (select public.groups_im_in()));

create policy game_reactions_insert_self on public.game_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and group_id in (select public.groups_im_in()) and (select public.is_player_in_game(game_id)));
create policy game_reactions_delete_self on public.game_reactions for delete to authenticated
  using (user_id = (select auth.uid()) and group_id in (select public.groups_im_in()));

create policy game_side_bets_insert_self on public.game_side_bets for insert to authenticated
  with check (proposed_by = (select auth.uid()) and group_id in (select public.groups_im_in()) and (select public.is_player_in_game(game_id))
    and winner_name is null and resolved_at is null and resolved_by is null);

create policy chip_count_requests_insert_own on public.chip_count_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and resolved_at is null and resolved_by is null and resolved is null
    and exists (select 1 from public.group_members m where m.group_id = chip_count_requests.group_id and m.user_id = (select auth.uid())
      and m.left_at is null and m.display_name = chip_count_requests.player_name));
create policy chip_count_requests_cancel_own on public.chip_count_requests for update to authenticated
  using (user_id = (select auth.uid()) and status = 'pending' and group_id in (select public.groups_im_in()))
  with check (user_id = (select auth.uid()) and status = 'cancelled' and resolved_at is null and resolved_by is null and resolved is null);

create policy payment_claims_insert_own on public.payment_claims for insert to authenticated
  with check (claimed_by = (select auth.uid()) and status = 'pending' and resolved_at is null and resolved_by is null
    and public.is_me_in(group_id, player_key)
    and not exists (select 1 from public.game_settlements s where s.game_id = payment_claims.game_id and s.player_key = payment_claims.player_key));
create policy payment_claims_delete_own on public.payment_claims for delete to authenticated
  using (claimed_by = (select auth.uid()) and status = 'pending' and group_id in (select public.groups_im_in()));

create policy audit_log_insert_own on public.audit_log for insert to authenticated
  with check (actor_id is not null and actor_id = (select auth.uid()) and group_id in (select public.groups_im_in()));

-- People. `players` is Toby's group's cards; other groups' live on their members.
create policy players_see on public.players for select to anon, authenticated using ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_can_see()));
create policy players_insert on public.players for insert to authenticated with check ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host())
  or ('00000000-0000-4000-8000-000000000001' in (select public.groups_im_in()) and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and lower(u.player_name) = lower(players.name))));
create policy players_update on public.players for update to authenticated using ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host())
  or ('00000000-0000-4000-8000-000000000001' in (select public.groups_im_in()) and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and lower(u.player_name) = lower(players.name))))
  with check ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host())
  or ('00000000-0000-4000-8000-000000000001' in (select public.groups_im_in()) and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and lower(u.player_name) = lower(players.name))));
create policy players_delete on public.players for delete to authenticated using ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host()));

create policy users_see on public.users for select to anon, authenticated using (user_id = (select auth.uid()) or user_id in (select public.people_i_host()));
create policy users_insert_own on public.users for insert to authenticated with check (user_id = (select auth.uid()) and is_admin = false);
create policy users_update_own_non_admin_fields on public.users for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and is_admin = (select public.current_user_is_admin()));

-- The app's own things.
create policy feedback_insert_own on public.feedback for insert to authenticated with check (user_id = (select auth.uid()) and status = 'new'
  and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and u.player_name is not null and u.player_name = feedback.player_name));
create policy feedback_owner_see on public.feedback for select to authenticated using ((select public.i_own_the_app()));
create policy feedback_owner_update on public.feedback for update to authenticated using ((select public.i_own_the_app())) with check ((select public.i_own_the_app()));
create policy cron_runs_owner on public.cron_runs for select to authenticated using ((select public.i_own_the_app()));
create policy site_visits_owner_see on public.site_visits for select to authenticated using ((select public.i_own_the_app()));
create policy site_visits_owner_delete on public.site_visits for delete to authenticated using ((select public.i_own_the_app()));
create policy game_records_owner on public.game_records for all to authenticated using ((select public.i_own_the_app())) with check ((select public.i_own_the_app()));

drop policy if exists backups_admin_select on storage.objects;
create policy backups_admin_select on storage.objects for select to authenticated using (bucket_id = 'backups' and (select public.i_own_the_app()));
-- A photo is changed by whoever put it there. In Toby's group the host can too,
-- as before; other groups get folders of their own.
drop policy if exists avatars_delete_owner_or_admin on storage.objects;
create policy avatars_delete_owner_or_admin on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (owner_id = (select auth.uid())::text
    or ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host()) and exists (select 1 from public.group_members m
      where m.group_id = '00000000-0000-4000-8000-000000000001' and m.user_id::text = storage.objects.owner_id))));
drop policy if exists avatars_update_owner_or_admin on storage.objects;
create policy avatars_update_owner_or_admin on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (owner_id = (select auth.uid())::text
    or ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host()) and exists (select 1 from public.group_members m
      where m.group_id = '00000000-0000-4000-8000-000000000001' and m.user_id::text = storage.objects.owner_id))))
  with check (bucket_id = 'avatars' and (owner_id = (select auth.uid())::text
    or ('00000000-0000-4000-8000-000000000001' in (select public.groups_i_host()) and exists (select 1 from public.group_members m
      where m.group_id = '00000000-0000-4000-8000-000000000001' and m.user_id::text = storage.objects.owner_id))) and position('/' in name) = 0
    and lower(storage.extension(name)) = any (array['jpg', 'jpeg', 'png', 'webp', 'gif']));

-- ---- What a phone can read about a group's people ----------------------------

grant select on public.groups to authenticated;
grant select on public.group_members to anon, authenticated;

-- The names in a group are for anyone who can see it; `users` itself isn't
-- readable by players, so this one looks for them and does its own checking.
create or replace view public.group_directory with (security_invoker = false, security_barrier = true) as
  select m.group_id, m.user_id, m.display_name as player_name, m.role in ('host', 'cohost') as is_admin, u.created_at,
    case when m.role in ('host', 'cohost') then u.revolut_handle end as revolut_handle, case when m.role in ('host', 'cohost') then u.monzo_handle end as monzo_handle,
    case when m.role in ('host', 'cohost') then u.paypal_handle end as paypal_handle
  from public.group_members m join public.users u on u.user_id = m.user_id
  where m.left_at is null and (current_user = 'service_role' or m.group_id in (select public.groups_i_can_see()));
-- Emails and everyone's payment names: your own, or your group's if you host it.
-- Somebody can be in two groups, so it checks the group as well as the person.
create or replace view public.group_people with (security_invoker = true) as
  select m.group_id, m.id as member_id, u.id, m.user_id, u.email, m.display_name as player_name, m.role in ('host', 'cohost') as is_admin,
    u.created_at, u.updated_at, u.revolut_handle, u.monzo_handle, u.paypal_handle
  from public.group_members m join public.users u on u.user_id = m.user_id
  where m.left_at is null and (current_user = 'service_role' or m.user_id = (select auth.uid()) or m.group_id in (select public.groups_i_host()));
grant select on public.group_people, public.group_directory, public.group_players to anon, authenticated;

-- The old list of everyone with a login: only those in Toby's group.
create or replace view public.user_directory with (security_invoker = false) as
  select user_id, player_name, is_admin, created_at, case when is_admin then revolut_handle else null::text end as revolut_handle,
    case when is_admin then monzo_handle else null::text end as monzo_handle, case when is_admin then paypal_handle else null::text end as paypal_handle
  from public.users u where exists (select 1 from public.group_members m where m.user_id = u.user_id and m.group_id = '00000000-0000-4000-8000-000000000001');

-- ---- Saving a night ----------------------------------------------------------

drop function if exists public.save_game(jsonb, jsonb);
create or replace function public.save_game(p_game jsonb, p_players jsonb, p_group uuid default '00000000-0000-4000-8000-000000000001') returns text
language plpgsql set search_path to 'public', 'pg_temp' as $f$
declare
  v_id   text;
  v_buy  numeric;
  v_cash numeric;
  v_n    integer;
begin
  if p_group is null or not exists (select 1 from public.groups_i_host() h where h = p_group) then
    raise exception 'save_game: only a host can save a game' using errcode = '42501';
  end if;
  if p_game is null or jsonb_typeof(p_game) <> 'object' then
    raise exception 'save_game: p_game must be a JSON object' using errcode = '22023';
  end if;
  if p_players is null or jsonb_typeof(p_players) <> 'array' then
    raise exception 'save_game: p_players must be a JSON array' using errcode = '22023';
  end if;
  v_id := nullif(btrim(p_game ->> 'id'), '');
  if v_id is null then
    raise exception 'save_game: game id is required' using errcode = '22023';
  end if;
  -- Somebody hosting two groups can't save one's night over the other's.
  if exists (select 1 from public.games where id = v_id and group_id <> p_group) then
    raise exception 'save_game: that night belongs to another group' using errcode = '42501';
  end if;

  select count(*), coalesce(sum(round(x.buy_in, 2)), 0), coalesce(sum(round(x.cash_out, 2)), 0)
    into v_n, v_buy, v_cash
    from jsonb_to_recordset(p_players) as x(player_name text, buy_in numeric, cash_out numeric, food numeric, is_guest boolean);

  if v_n = 0 then
    raise exception 'save_game: a game needs at least one player' using errcode = '23514';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_players) as x(player_name text, buy_in numeric, cash_out numeric, food numeric, is_guest boolean)
     where nullif(btrim(x.player_name), '') is null or x.buy_in is null or x.cash_out is null
        or x.buy_in < 0 or x.cash_out < 0 or coalesce(x.food, 0) < 0
  ) then
    raise exception 'save_game: every player needs a name and non-negative amounts' using errcode = '23514';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_players) as x(player_name text, buy_in numeric, cash_out numeric, food numeric, is_guest boolean)
     group by lower(btrim(x.player_name)) having count(*) > 1
  ) then
    raise exception 'save_game: the same player appears twice' using errcode = '23505';
  end if;

  if v_buy <> v_cash then
    raise exception 'save_game: buy-ins (%) must equal cash-outs (%)', v_buy, v_cash using errcode = '23514';
  end if;

  -- One save per game at a time (a double-tapped End Game); released at the
  -- end of the transaction.
  perform pg_advisory_xact_lock(hashtext('save_game:' || v_id));

  insert into public.games (
    group_id, id, played_at, date_label, duration_label, blinds_label,
    small_blind, big_blind, location, total_pot, created_by, chip_discrepancy_pence, tournament
  )
  values (
    p_group, v_id,
    (p_game ->> 'played_at')::timestamptz,
    p_game ->> 'date_label',
    p_game ->> 'duration_label',
    p_game ->> 'blinds_label',
    nullif(p_game ->> 'small_blind', '')::numeric,
    nullif(p_game ->> 'big_blind', '')::numeric,
    p_game ->> 'location',
    v_buy,
    auth.uid(),
    nullif(p_game ->> 'chip_discrepancy_pence', '')::integer,
    nullif(p_game -> 'tournament', 'null'::jsonb)
  )
  on conflict (id) do update set
    played_at      = excluded.played_at,
    date_label     = excluded.date_label,
    duration_label = excluded.duration_label,
    blinds_label   = excluded.blinds_label,
    small_blind    = excluded.small_blind,
    big_blind      = excluded.big_blind,
    location       = excluded.location,
    total_pot      = excluded.total_pot,
    created_by     = coalesce(public.games.created_by, excluded.created_by),
    chip_discrepancy_pence = excluded.chip_discrepancy_pence,
    -- Editing a night later doesn't send its places, so keep the ones it has.
    tournament     = coalesce(excluded.tournament, public.games.tournament);

  delete from public.game_players where game_id = v_id;
  insert into public.game_players (group_id, game_id, player_name, buy_in, cash_out, food, is_guest)
  select p_group, v_id, x.player_name, round(x.buy_in, 2), round(x.cash_out, 2), round(coalesce(x.food, 0), 2), coalesce(x.is_guest, false)
    from jsonb_to_recordset(p_players) as x(player_name text, buy_in numeric, cash_out numeric, food numeric, is_guest boolean);
  return v_id;
end $f$;

drop function if exists public.save_live_game_cas(text, jsonb, text, timestamptz, integer);
create or replace function public.save_live_game_cas(p_id text, p_state jsonb, p_device_id text, p_updated_at timestamptz, p_expected_version integer, p_group uuid default '00000000-0000-4000-8000-000000000001') returns jsonb
language plpgsql set search_path to 'public', 'pg_temp' as $f$
declare v_row public.live_games%rowtype;
begin
  if p_group is null or not exists (select 1 from public.groups_i_host() h where h = p_group) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_row from public.live_games where id = p_id for update;
  if not found then
    if p_expected_version is not null then
      return jsonb_build_object('ok', false, 'row', null);
    end if;
    insert into public.live_games (group_id, id, state, device_id, updated_at, version)
    values (p_group, p_id, p_state, p_device_id, p_updated_at, 1) returning * into v_row;
    return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
  end if;
  if v_row.group_id <> p_group then
    raise exception 'That table belongs to another group.' using errcode = '42501';
  end if;
  if p_expected_version is not null and v_row.version <> p_expected_version then
    return jsonb_build_object('ok', false, 'row', to_jsonb(v_row));
  end if;
  update public.live_games set state = p_state, device_id = p_device_id, updated_at = p_updated_at, version = v_row.version + 1
  where id = p_id returning * into v_row;
  return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
end $f$;

revoke all on function public.save_game(jsonb, jsonb, uuid), public.save_live_game_cas(text, jsonb, text, timestamptz, integer, uuid) from public, anon;
grant execute on function public.save_game(jsonb, jsonb, uuid), public.save_live_game_cas(text, jsonb, text, timestamptz, integer, uuid) to authenticated, service_role;

-- By member, not by name: a Tom in one group isn't the Tom in the next.
create or replace function public.is_player_in_game(p_game_id text) returns boolean
language sql stable security definer set search_path to '' as $f$
  select exists (select 1 from public.game_players p join public.group_members m on m.id = p.member_id
      where p.game_id = p_game_id and m.user_id = (select auth.uid()) and m.left_at is null)
    or exists (select 1 from public.live_games g, jsonb_array_elements(case when jsonb_typeof(g.state -> 'players') = 'array' then g.state -> 'players' else '[]' end) p
      where g.id = p_game_id and public.is_me_in(g.group_id, p ->> 'name'))
$f$;

-- ---- A vote's date, and a poll's chosen date, are the group's own ------------

create or replace function public.same_group_as_its_date() returns trigger
language plpgsql security definer set search_path to '' as $f$
declare opt uuid := coalesce(to_jsonb(new) ->> 'poll_option_id', to_jsonb(new) ->> 'confirmed_option_id')::uuid;
begin
  if exists (select 1 from public.poll_options where id = opt and group_id is distinct from new.group_id) then
    raise exception 'That date belongs to another group.' using errcode = '42501';
  end if;
  return new;
end $f$;
revoke all on function public.same_group_as_its_date() from public, anon, authenticated;
drop trigger if exists a_same_group_as_its_date on public.rsvps;
create trigger a_same_group_as_its_date before insert or update of poll_option_id, group_id on public.rsvps for each row execute function public.same_group_as_its_date();
drop trigger if exists a_same_group_as_its_date on public.polls;
create trigger a_same_group_as_its_date before insert or update of confirmed_option_id, group_id on public.polls for each row execute function public.same_group_as_its_date();

-- ---- Nothing without a group --------------------------------------------------
-- Except a TV that's waiting for a host to say whose it is.

do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'group_id' and b.table_type = 'BASE TABLE' and c.is_nullable = 'YES' and c.table_name <> 'tv_screens' loop
    execute format('alter table public.%I alter column group_id set not null', t);
  end loop;
end $$;

commit;
