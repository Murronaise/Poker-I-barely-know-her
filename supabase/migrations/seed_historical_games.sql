-- STATUS: APPLIED - recorded in the live migration history as version 20261203180653.
-- ============================================================================
-- Seed the hardcoded historical games into games / game_players
-- ----------------------------------------------------------------------------
-- Copies every game in src/lib/historical-games.ts into the tables created by
-- create_games_tables.sql, with the SAME ids, so the DB becomes the single
-- source of truth. game-store.ts already lets a DB row win over the seed game
-- with the same id, so once this is applied the hardcoded array is redundant
-- (kept only as an offline fallback until it is deleted).
--
-- Ids matter: game_settlements already has rows keyed by these ids
-- ("2026-05-01", "2026-03-27", "2026-03-01", "2020-12-31"), so they must not
-- change.
--
-- Values:
--   * date_label / duration_label use the canonical display formats
--     ("1 May 2026", "4h 00m") from src/lib/format.ts.
--   * played_at: exact times were never logged, so each game is stamped
--     22:00 Europe/London on its date (same calendar day as date_label).
--   * total_pot = sum of buy-ins (matches saveFinalizedGame); every game is
--     zero-sum (buy-ins = cash-outs).
--   * created_by is NULL (seeded, not created by a user).
--
-- Idempotent and non-destructive: one statement, so it is atomic.
--   * games: ON CONFLICT (id) DO NOTHING — an existing row (e.g. a seed game
--     an admin already edited via the history page, which upserts it) is
--     left untouched.
--   * game_players: only inserted for games THIS run inserted (via the
--     RETURNING CTE), so an edited roster is never topped back up with seed
--     players, and a re-run inserts nothing.
--   * Soft-deleted ids (deleted_games) are still inserted; the soft-delete
--     overlay keeps hiding them, exactly as it hides the seed copy today.
-- ============================================================================

WITH seed_games (id, played_at, date_label, duration_label, blinds_label, small_blind, big_blind, location, total_pot) AS (
  VALUES
    ('2026-05-01', '2026-05-01 22:00:00 Europe/London', '1 May 2026',  '4h 00m', '£0.25 / £0.50', 0.25, 0.50, 'Toby''s House', 250.00),
    ('2026-03-27', '2026-03-27 22:00:00 Europe/London', '27 Mar 2026', '2h 30m', '£0.10 / £0.20', 0.10, 0.20, 'Toby''s House', 160.00),
    ('2026-03-01', '2026-03-01 22:00:00 Europe/London', '1 Mar 2026',  '2h 00m', '£0.10 / £0.20', 0.10, 0.20, 'Toby''s House', 100.00),
    -- Genuine 2020 game (confirmed by the host): older games that didn't
    -- tally were dropped, so this is the only one kept from before 2026.
    ('2020-12-31', '2020-12-31 22:00:00 Europe/London', '31 Dec 2020', '2h 30m', '£0.10 / £0.20', 0.10, 0.20, 'Toby''s House', 105.00)
),
seed_players (game_id, player_name, buy_in, cash_out, food) AS (
  VALUES
    ('2026-05-01', 'Connor',  25.00, 38.50,  0.00),
    ('2026-05-01', 'Harry',   50.00,  7.70, 13.55),
    ('2026-05-01', 'Jake',    25.00, 81.50, 11.80),
    ('2026-05-01', 'Kai',     25.00, 20.50, 11.80),
    ('2026-05-01', 'Tony',    25.00, 67.50, 11.80),
    ('2026-05-01', 'Tristan', 75.00,  0.00, 11.80),
    ('2026-05-01', 'Toby',    25.00, 34.30, 11.80),

    ('2026-03-27', 'Connor',  20.00, 34.30,  0.00),
    ('2026-03-27', 'Harry',   40.00, 23.50,  0.00),
    ('2026-03-27', 'Kai',     20.00, 23.20,  0.00),
    ('2026-03-27', 'Tristan', 40.00, 41.50,  0.00),
    ('2026-03-27', 'Toby',    40.00, 37.50,  0.00),

    ('2026-03-01', 'Liam',    20.00, 22.00,  0.00),
    ('2026-03-01', 'Kai',     40.00,  5.50,  0.00),
    ('2026-03-01', 'Tristan', 20.00, 44.40,  0.00),
    ('2026-03-01', 'Toby',    20.00, 28.10,  0.00),

    ('2020-12-31', 'Harry',   15.00, 21.35,  3.07),
    ('2020-12-31', 'Jake',    25.00, 25.15, 37.15),
    ('2020-12-31', 'Kai',     15.00, 18.50, 28.86),
    ('2020-12-31', 'Tristan', 35.00,  8.70,  8.07),
    ('2020-12-31', 'Toby',    15.00, 31.30, 24.90)
),
inserted_games AS (
  INSERT INTO games (id, played_at, date_label, duration_label, blinds_label, small_blind, big_blind, location, total_pot, created_by)
  SELECT id, played_at::timestamptz, date_label, duration_label, blinds_label, small_blind, big_blind, location, total_pot, NULL
  FROM seed_games
  ON CONFLICT (id) DO NOTHING
  RETURNING id
)
INSERT INTO game_players (game_id, player_name, buy_in, cash_out, food)
SELECT sp.game_id, sp.player_name, sp.buy_in, sp.cash_out, sp.food
FROM seed_players sp
JOIN inserted_games ig ON ig.id = sp.game_id
ON CONFLICT DO NOTHING;

-- Verify (read-only):
--   SELECT g.id, g.date_label, g.total_pot, count(p.*) AS players,
--          sum(p.buy_in) AS buy_ins, sum(p.cash_out) AS cash_outs
--   FROM games g LEFT JOIN game_players p ON p.game_id = g.id
--   WHERE g.id IN ('2026-05-01', '2026-03-27', '2026-03-01', '2020-12-31')
--   GROUP BY g.id, g.date_label, g.total_pot ORDER BY g.id;
-- Expected: 7 / 5 / 4 / 5 players; buy_ins = cash_outs = total_pot
-- (250 / 160 / 100 / 105).
