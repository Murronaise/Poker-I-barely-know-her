-- ============================================================================
-- M1: guest / one-off players (`game_players.is_guest`)
-- ----------------------------------------------------------------------------
-- STATUS: NOT APPLIED - written for Toby's review. Do NOT run on production
-- until he says so (docs/HANDOFF.md rule 4).
--
-- Roadmap item M1: let an unregistered friend-of-a-friend play ONE night. They
-- are tracked in that game's buy-ins, cash-outs and rebuy log like anyone else,
-- but they have no account, no push notifications and no lifetime stats.
--
-- What it does, in plain English:
--   * Adds one column, `game_players.is_guest` (true / false, default false).
--     Every existing row becomes false, so nothing about past games changes.
--   * A guest is just a normal row in that game's player list with the flag
--     switched on. Their name is whatever the host typed on the night; it is
--     NOT added to the `players` table and no account is created.
--   * The app reads the flag and keeps guests out of every lifetime screen
--     (Home, Leaderboards, Stats, Players, Profiles, Rivals, Recaps, awards,
--     attendance, balances and settlements). They still appear on that one
--     game's own results and history page, because that is the game's record.
--   * Replaces the `save_game` function (same name, same arguments, same
--     all-or-nothing behaviour as chip_discrepancy.sql) so it also stores the
--     flag. The only change is that each player in `p_players` may now carry
--     `"is_guest": true`; a missing value means false. Money checks are
--     unchanged: guests' buy-ins and cash-outs count towards the pot and the
--     "buy-ins must equal cash-outs" check like everyone else's.
--
-- Security: no new policies. The existing rules on `game_players` already
-- decide who may write it (admins only) and read it (everyone). `save_game`
-- stays SECURITY INVOKER, admin-only, executable by signed-in users only.
--
-- Until this is applied nothing breaks: the app reads the new column in a way
-- that falls back to "nobody is a guest", and it HIDES the "Guest" option on
-- the live table (so a guest can never be saved as an ordinary player by
-- mistake). Run this, and the option appears.
--
-- Safe to re-run: ADD COLUMN IF NOT EXISTS and CREATE OR REPLACE. One
-- transaction.
-- ============================================================================

begin;

alter table public.game_players
  add column if not exists is_guest boolean not null default false;

comment on column public.game_players.is_guest is
  'True for a one-night guest (no account, no lifetime stats). Their row '
  'belongs to this game only; the app leaves them out of every cross-game '
  'screen. See supabase/migrations/20261215_game_players_is_guest.sql.';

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
    chip_discrepancy_pence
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
    nullif(p_game ->> 'chip_discrepancy_pence', '')::integer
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
    chip_discrepancy_pence = excluded.chip_discrepancy_pence;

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

revoke all on function public.save_game(jsonb, jsonb) from public;
revoke all on function public.save_game(jsonb, jsonb) from anon;
grant execute on function public.save_game(jsonb, jsonb) to authenticated;

commit;

-- Make the new column and function visible to the API straight away.
notify pgrst, 'reload schema';
