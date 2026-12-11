-- ============================================================================
-- save_game(p_game jsonb, p_players jsonb): save a game all-or-nothing
-- ----------------------------------------------------------------------------
-- NOT YET APPLIED — needs Toby's approval.
--
-- What it does
--   Saving or editing a game used to be three separate requests from the
--   phone: write the game row, delete all of its players, insert the new
--   players (src/lib/games-db.ts). If the connection dropped after the delete,
--   the game was left with nobody in it and vanished from every balance and
--   leaderboard (review items MON-1 / BUG-12, plan item B1).
--
--   This function does all of it inside ONE transaction (a Postgres function
--   call is a single transaction): either the game and its full player list
--   are saved, or nothing at all changes. It also:
--     * refuses to save unless total buy-ins equal total cash-outs to the
--       penny (food is not part of that check, same as the app),
--     * refuses an empty player list, blank or duplicate names (case-
--       insensitive), and negative amounts,
--     * computes total_pot itself (sum of buy-ins) and stamps created_by from
--       the signed-in user, so the caller can't send a pot that disagrees
--       with the players,
--     * takes a per-game lock, so a double-tapped End Game runs one save after
--       the other instead of interleaving.
--
-- Security model
--   SECURITY INVOKER: it runs as the calling user, so the existing row level
--   security on public.games and public.game_players (admins only can insert,
--   update and delete; everyone can read) still applies exactly as before. The
--   function also checks public.current_user_is_admin() up front so a
--   non-admin gets a clear "not allowed" error instead of a silent no-op
--   delete. Execute is revoked from anon and public and granted to
--   authenticated only. Changes no tables, columns, policies or existing data.
--
-- How the app uses it
--   The app calls it with supabase.rpc('save_game', { p_game, p_players }).
--   Until this migration is applied the call reports "function not found"
--   (PGRST202 / 42883) and the app falls back to the old three-step write, so
--   the code can ship before this is applied.
--
--   p_game    = { id, played_at, date_label, duration_label, blinds_label,
--                 small_blind, big_blind, location }
--   p_players = [ { player_name, buy_in, cash_out, food }, ... ]
--   Returns the game id.
--
-- Safe to re-run: CREATE OR REPLACE, and revoke/grant are idempotent.
-- Does not touch game_settlements (paid ticks), so editing a game keeps them.
-- ============================================================================

create or replace function public.save_game(p_game jsonb, p_players jsonb)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_id   text;
  v_buy  numeric;
  v_cash numeric;
  v_n    integer;
begin
  if not public.current_user_is_admin() then
    raise exception 'save_game: only an admin can save a game'
      using errcode = '42501';
  end if;

  if p_game is null or jsonb_typeof(p_game) <> 'object' then
    raise exception 'save_game: p_game must be a JSON object'
      using errcode = '22023';
  end if;
  if p_players is null or jsonb_typeof(p_players) <> 'array' then
    raise exception 'save_game: p_players must be a JSON array'
      using errcode = '22023';
  end if;

  v_id := nullif(btrim(p_game ->> 'id'), '');
  if v_id is null then
    raise exception 'save_game: game id is required'
      using errcode = '22023';
  end if;

  select count(*),
         coalesce(sum(round(x.buy_in, 2)), 0),
         coalesce(sum(round(x.cash_out, 2)), 0)
    into v_n, v_buy, v_cash
    from jsonb_to_recordset(p_players)
      as x(player_name text, buy_in numeric, cash_out numeric, food numeric);

  if v_n = 0 then
    raise exception 'save_game: a game needs at least one player'
      using errcode = '23514';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_players)
        as x(player_name text, buy_in numeric, cash_out numeric, food numeric)
     where nullif(btrim(x.player_name), '') is null
        or x.buy_in is null or x.cash_out is null
        or x.buy_in < 0 or x.cash_out < 0 or coalesce(x.food, 0) < 0
  ) then
    raise exception 'save_game: every player needs a name and non-negative amounts'
      using errcode = '23514';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_players)
        as x(player_name text, buy_in numeric, cash_out numeric, food numeric)
     group by lower(btrim(x.player_name))
    having count(*) > 1
  ) then
    raise exception 'save_game: the same player appears twice'
      using errcode = '23505';
  end if;

  if v_buy <> v_cash then
    raise exception 'save_game: buy-ins (%) must equal cash-outs (%)', v_buy, v_cash
      using errcode = '23514';
  end if;

  -- One save per game at a time (a double-tapped End Game); released at the
  -- end of the transaction.
  perform pg_advisory_xact_lock(hashtext('save_game:' || v_id));

  insert into public.games (
    id, played_at, date_label, duration_label, blinds_label,
    small_blind, big_blind, location, total_pot, created_by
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
    auth.uid()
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
    created_by     = coalesce(public.games.created_by, excluded.created_by);

  delete from public.game_players where game_id = v_id;

  insert into public.game_players (game_id, player_name, buy_in, cash_out, food)
  select v_id,
         x.player_name,
         round(x.buy_in, 2),
         round(x.cash_out, 2),
         round(coalesce(x.food, 0), 2)
    from jsonb_to_recordset(p_players)
      as x(player_name text, buy_in numeric, cash_out numeric, food numeric);

  return v_id;
end;
$$;

revoke all on function public.save_game(jsonb, jsonb) from public;
revoke all on function public.save_game(jsonb, jsonb) from anon;
grant execute on function public.save_game(jsonb, jsonb) to authenticated;

-- Make the new function visible to the API straight away.
notify pgrst, 'reload schema';
