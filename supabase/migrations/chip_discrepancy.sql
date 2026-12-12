-- ============================================================================
-- chip_discrepancy_pence: record when a chip-count mismatch was auto-balanced
-- ----------------------------------------------------------------------------
-- STATUS: NOT APPLIED — written by a helper session, reviewed and applied by
-- hand by the orchestrating session (see docs/HANDOFF.md, "real money" rule).
--
-- What it does
--   When a live game ends, calculateResults() in LiveGameBoard.tsx requires
--   every player's buy-ins to exactly equal their cash-outs, in pence. If
--   chips were mis-counted at the table, the "Auto-Balance" toast action now
--   splits the gap as an EQUAL £ amount across every player in the game (it's
--   a chip-counting error, not any one player's fault) instead of the old
--   behaviour of scaling everyone's cash-out proportionally to their own
--   stack, which made the biggest winner absorb the biggest share.
--
--   This migration adds one column so a game's history can say that this
--   happened and roughly by how much:
--
--     chip_discrepancy_pence  integer, nullable.
--       Sign convention:
--         positive = chips were counted OVER the buy-in pot (the auto-balance
--                    removed this many pence, split evenly, before saving)
--         negative = chips were SHORT of the buy-in pot (the auto-balance
--                    added this many pence, split evenly, before saving)
--         null     = no auto-balance was needed — buy-ins and cash-outs
--                    already matched to the penny when the game was saved.
--
--   `save_game` (supabase/migrations/save_game_rpc.sql) is replaced whole
--   (Postgres functions can't be altered piecemeal) with the same body as
--   before, plus:
--     * an optional `chip_discrepancy_pence` key read from `p_game`, same
--       style as `small_blind` / `big_blind` (nullif(...)::integer), so an
--       older client that doesn't send it still works and the column stays
--       null;
--     * that value threaded into the `insert ... on conflict do update`
--       for public.games.
--   No other behaviour changes: same validation, same per-game advisory
--   lock, same SECURITY INVOKER model, same grants/revokes.
--
-- Safe to re-run
--   The ALTER TABLE uses IF NOT EXISTS. The function is CREATE OR REPLACE and
--   the revoke/grant calls are idempotent. Changes no existing data: every
--   current row's new column defaults to null (equivalent to "no auto-balance
--   recorded for this game", which is accurate — the column didn't exist when
--   those games were saved). Changes no RLS policies.
-- ============================================================================

alter table public.games
  add column if not exists chip_discrepancy_pence integer null;

comment on column public.games.chip_discrepancy_pence is
  'Pence the chip count was off from the buy-in pot when this game was saved, '
  'before the Auto-Balance even split. Positive = chips counted OVER the pot, '
  'negative = SHORT, null = buy-ins and cash-outs already matched (no '
  'auto-balance needed).';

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

-- Make the new column and function visible to the API straight away.
notify pgrst, 'reload schema';
