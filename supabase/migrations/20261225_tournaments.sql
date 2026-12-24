-- STATUS: APPLIED to production on 24 December 2026.
--
-- Tournament nights: keeps who finished where with a saved game, for the wins
-- and podiums board. One new, empty column on `games`; the money is saved on
-- `game_players` exactly as for a cash game.
--
-- `save_game` is the live version (20261215_game_players_is_guest.sql) with
-- that one column added. Its checks (admins only, money in equals money out,
-- no blank or repeated names) are unchanged.
--
-- To undo: run the function from 20261215_game_players_is_guest.sql again, then
--   ALTER TABLE public.games DROP COLUMN tournament;

BEGIN;

ALTER TABLE public.games ADD COLUMN IF NOT EXISTS tournament jsonb;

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
      as x(player_name text, buy_in numeric, cash_out numeric, food numeric, is_guest boolean);

  if v_n = 0 then
    raise exception 'save_game: a game needs at least one player'
      using errcode = '23514';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_players)
        as x(player_name text, buy_in numeric, cash_out numeric, food numeric, is_guest boolean)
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
        as x(player_name text, buy_in numeric, cash_out numeric, food numeric, is_guest boolean)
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
    small_blind, big_blind, location, total_pot, created_by,
    chip_discrepancy_pence, tournament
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
  select v_id,
         x.player_name,
         round(x.buy_in, 2),
         round(x.cash_out, 2),
         round(coalesce(x.food, 0), 2),
         coalesce(x.is_guest, false)
    from jsonb_to_recordset(p_players)
      as x(player_name text, buy_in numeric, cash_out numeric, food numeric, is_guest boolean);

  return v_id;
end;
$$;

COMMIT;
