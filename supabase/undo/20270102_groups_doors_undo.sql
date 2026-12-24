-- Undo for 20270102_groups_doors.sql: the rules as they were before groups.
-- Only for while there's one group. With a second one in there, this would let
-- each see the other's things, so it refuses.

begin;

do $$ begin
  if (select count(*) from public.groups) > 1 and current_setting('groups.undo_anyway', true) is distinct from 'yes' then
    raise exception 'There is more than one group. Undoing this would open them to each other.';
  end if;
end $$;

do $$ declare p record; begin
  for p in select tablename, policyname from pg_policies where schemaname = 'public' and tablename = any (array['app_settings','audit_log','chip_count_requests','cron_runs','deleted_games','feedback','game_events','game_notes','game_players','game_reactions',
    'game_records','game_settlements','game_side_bets','games','group_members','groups','live_games','payment_claims','player_aliases','players',
    'points_nights','poll_options','polls','push_sends','rsvps','site_visits','users']) loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

do $$
declare t text; v text; rule text[]; admin constant text := '(select public.current_user_is_admin())'; me constant text := '(select auth.uid())';
begin
  foreach rule slice 1 in array array[
    ['games', 'true', 'insert update delete'], ['game_players', 'true', 'insert update delete'], ['game_events', 'true', 'insert'],
    ['game_settlements', 'true', 'insert delete'], ['deleted_games', 'true', 'insert delete'], ['player_aliases', 'true', 'insert delete'],
    ['points_nights', 'true', 'insert update delete'], ['polls', 'true', 'insert update delete'], ['poll_options', 'true', 'insert update delete'],
    ['rsvps', 'true', ''], ['game_reactions', 'true', ''], ['game_side_bets', 'true', 'update delete'], ['players', 'true', 'delete'],
    ['live_games', 'auth.uid() is not null', 'insert update delete'],
    ['game_notes', admin, 'insert update delete'], ['app_settings', admin, ''], ['audit_log', admin, ''], ['cron_runs', admin, ''],
    ['feedback', admin, 'update'], ['site_visits', admin, 'delete'], ['game_records', admin, 'insert update delete'],
    ['chip_count_requests', 'user_id = '||me||' or '||admin, 'update'], ['payment_claims', 'claimed_by = '||me||' or '||admin, 'update delete'],
    ['push_sends', 'kind = '||quote_literal('game-confirmed'), ''], ['users', 'user_id = '||me||' or '||admin, '']
  ] loop
    t := rule[1];
    execute format('create policy %I on public.%I for select to anon, authenticated using (%s)', t||'_select', t, rule[2]);
    foreach v in array string_to_array(rule[3], ' ') loop
      execute format('create policy %I on public.%I for %s to authenticated %s', t||'_'||v||'_admin', t, v,
        case v when 'insert' then 'with check ('||admin||')' when 'delete' then 'using ('||admin||')' else 'using ('||admin||') with check ('||admin||')' end);
    end loop;
  end loop;
end $$;

create policy rsvps_insert_self on public.rsvps for insert to authenticated with check (user_id = (select auth.uid()));
create policy rsvps_update_self on public.rsvps for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy rsvps_delete_self on public.rsvps for delete to authenticated using (user_id = (select auth.uid()));
create policy game_reactions_insert_self on public.game_reactions for insert to authenticated with check (user_id = (select auth.uid()) and (select public.is_player_in_game(game_id)));
create policy game_reactions_delete_self on public.game_reactions for delete to authenticated using (user_id = (select auth.uid()));
create policy game_side_bets_insert_self on public.game_side_bets for insert to authenticated
  with check (proposed_by = (select auth.uid()) and (select public.is_player_in_game(game_id)) and winner_name is null and resolved_at is null and resolved_by is null);
create policy chip_count_requests_insert_own on public.chip_count_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and resolved_at is null and resolved_by is null and resolved is null
    and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and u.player_name is not null and u.player_name = chip_count_requests.player_name));
create policy chip_count_requests_cancel_own on public.chip_count_requests for update to authenticated
  using (user_id = (select auth.uid()) and status = 'pending')
  with check (user_id = (select auth.uid()) and status = 'cancelled' and resolved_at is null and resolved_by is null and resolved is null);
create policy payment_claims_insert_own on public.payment_claims for insert to authenticated
  with check (claimed_by = (select auth.uid()) and status = 'pending' and resolved_at is null and resolved_by is null
    and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and u.player_name is not null and (lower(u.player_name) = payment_claims.player_key
      or exists (select 1 from public.player_aliases a where a.alias_lower = payment_claims.player_key and lower(a.canonical_name) = lower(u.player_name))))
    and not exists (select 1 from public.game_settlements s where s.game_id = payment_claims.game_id and s.player_key = payment_claims.player_key));
create policy payment_claims_delete_own on public.payment_claims for delete to authenticated using (claimed_by = (select auth.uid()) and status = 'pending');
create policy audit_log_insert_own on public.audit_log for insert to authenticated with check (actor_id is not null and actor_id = (select auth.uid()));
create policy players_insert_admin_or_owner on public.players for insert to authenticated with check ((select public.current_user_is_admin())
  or exists (select 1 from public.users u where u.user_id = (select auth.uid()) and lower(u.player_name) = lower(players.name)));
create policy players_update_admin_or_owner on public.players for update to authenticated using ((select public.current_user_is_admin())
  or exists (select 1 from public.users u where u.user_id = (select auth.uid()) and lower(u.player_name) = lower(players.name)))
  with check ((select public.current_user_is_admin())
  or exists (select 1 from public.users u where u.user_id = (select auth.uid()) and lower(u.player_name) = lower(players.name)));
create policy users_insert_own on public.users for insert to authenticated with check (user_id = (select auth.uid()) and is_admin = false);
create policy users_update_own_non_admin_fields on public.users for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and is_admin = (select public.current_user_is_admin()));
create policy feedback_insert_own on public.feedback for insert to authenticated with check (user_id = (select auth.uid()) and status = 'new'
  and exists (select 1 from public.users u where u.user_id = (select auth.uid()) and u.player_name is not null and u.player_name = feedback.player_name));

drop policy if exists backups_admin_select on storage.objects;
create policy backups_admin_select on storage.objects for select to authenticated using (bucket_id = 'backups' and (select public.current_user_is_admin()));
drop policy if exists avatars_delete_owner_or_admin on storage.objects;
create policy avatars_delete_owner_or_admin on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (owner_id = (select auth.uid())::text or (select public.current_user_is_admin())));
drop policy if exists avatars_update_owner_or_admin on storage.objects;
create policy avatars_update_owner_or_admin on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (owner_id = (select auth.uid())::text or (select public.current_user_is_admin())))
  with check (bucket_id = 'avatars' and (owner_id = (select auth.uid())::text or (select public.current_user_is_admin())) and position('/' in name) = 0
    and lower(storage.extension(name)) = any (array['jpg', 'jpeg', 'png', 'webp', 'gif']));

do $$ declare t text; begin
  -- Not the ones it's part of the key of (20270101): those never could be empty.
  for t in select c.table_name from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'group_id' and b.table_type = 'BASE TABLE' and c.table_name not in ('tv_screens', 'group_members')
             and not exists (select 1 from pg_index i join pg_attribute k on k.attrelid = i.indrelid and k.attnum = any (i.indkey)
               where i.indisprimary and i.indrelid = format('public.%I', c.table_name)::regclass and k.attname = 'group_id') loop
    execute format('alter table public.%I alter column group_id drop not null', t);
  end loop;
end $$;

create or replace view public.user_directory with (security_invoker = false) as
  select user_id, player_name, is_admin, created_at, case when is_admin then revolut_handle else null::text end as revolut_handle,
    case when is_admin then monzo_handle else null::text end as monzo_handle, case when is_admin then paypal_handle else null::text end as paypal_handle
  from public.users u;
create or replace view public.group_people with (security_invoker = true) as
  select m.group_id, m.id as member_id, u.id, m.user_id, u.email, m.display_name as player_name, m.role in ('host', 'cohost') as is_admin,
    u.created_at, u.updated_at, u.revolut_handle, u.monzo_handle, u.paypal_handle
  from public.group_members m join public.users u on u.user_id = m.user_id where m.left_at is null;
create or replace view public.group_directory with (security_invoker = true, security_barrier = false) as
  select group_id, user_id, player_name, is_admin, created_at,
    case when is_admin then revolut_handle end as revolut_handle, case when is_admin then monzo_handle end as monzo_handle,
    case when is_admin then paypal_handle end as paypal_handle
  from public.group_people;
revoke all on public.groups, public.group_members, public.group_people, public.group_directory, public.group_players from anon, authenticated;

drop function if exists public.save_game(jsonb, jsonb, uuid);
create or replace function public.save_game(p_game jsonb, p_players jsonb) returns text
language plpgsql set search_path to 'public', 'pg_temp' as $f$
declare
  v_id   text;
  v_buy  numeric;
  v_cash numeric;
  v_n    integer;
begin
  if not public.current_user_is_admin() then
    raise exception 'save_game: only an admin can save a game' using errcode = '42501';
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
    id, played_at, date_label, duration_label, blinds_label,
    small_blind, big_blind, location, total_pot, created_by, chip_discrepancy_pence, tournament
  )
  values (
    v_id,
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
  insert into public.game_players (game_id, player_name, buy_in, cash_out, food, is_guest)
  select v_id, x.player_name, round(x.buy_in, 2), round(x.cash_out, 2), round(coalesce(x.food, 0), 2), coalesce(x.is_guest, false)
    from jsonb_to_recordset(p_players) as x(player_name text, buy_in numeric, cash_out numeric, food numeric, is_guest boolean);
  return v_id;
end $f$;

drop function if exists public.save_live_game_cas(text, jsonb, text, timestamptz, integer, uuid);
create or replace function public.save_live_game_cas(p_id text, p_state jsonb, p_device_id text, p_updated_at timestamptz, p_expected_version integer) returns jsonb
language plpgsql set search_path to 'public', 'pg_temp' as $f$
declare v_row public.live_games%rowtype;
begin
  if not public.current_user_is_admin() then
    raise exception 'not allowed';
  end if;
  select * into v_row from public.live_games where id = p_id for update;
  if not found then
    if p_expected_version is not null then
      return jsonb_build_object('ok', false, 'row', null);
    end if;
    insert into public.live_games (id, state, device_id, updated_at, version)
    values (p_id, p_state, p_device_id, p_updated_at, 1) returning * into v_row;
    return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
  end if;
  if p_expected_version is not null and v_row.version <> p_expected_version then
    return jsonb_build_object('ok', false, 'row', to_jsonb(v_row));
  end if;
  update public.live_games set state = p_state, device_id = p_device_id, updated_at = p_updated_at, version = v_row.version + 1
  where id = p_id returning * into v_row;
  return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
end $f$;

revoke all on function public.save_game(jsonb, jsonb), public.save_live_game_cas(text, jsonb, text, timestamptz, integer) from public, anon;
grant execute on function public.save_game(jsonb, jsonb), public.save_live_game_cas(text, jsonb, text, timestamptz, integer) to authenticated, service_role;

create or replace function public.is_player_in_game(p_game_id text) returns boolean
language sql stable security definer set search_path to 'public' as $f$
  with me as (select lower(u.player_name) name_lower from public.users u where u.user_id = auth.uid() and u.player_name is not null),
  mine as (select name_lower from me union select a.alias_lower from public.player_aliases a join me on lower(a.canonical_name) = me.name_lower)
  select exists (select 1 from public.live_games g, jsonb_array_elements(g.state -> 'players') p
      where g.id = p_game_id and jsonb_typeof(g.state -> 'players') = 'array' and lower(btrim(p ->> 'name')) in (select name_lower from mine))
    or exists (select 1 from public.game_players gp where gp.game_id = p_game_id and lower(btrim(gp.player_name)) in (select name_lower from mine))
$f$;

drop trigger if exists a_same_group_as_its_date on public.rsvps;
drop trigger if exists a_same_group_as_its_date on public.polls;
drop function if exists public.same_group_as_its_date();
drop function if exists public.is_me_in(uuid, text), public.people_i_host(), public.groups_i_can_see(), public.groups_i_host(), public.groups_im_in(), public.i_own_the_app();

commit;
