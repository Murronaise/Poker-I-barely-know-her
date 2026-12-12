-- STATUS: APPLIED - recorded in the live migration history as version 20261210144806.
-- Performance tidy-up, no behaviour change:
--  1. Adds indexes covering 14 foreign keys that had none (advisor:
--     unindexed_foreign_keys), so deletes/joins on the parent tables stay fast.
--  2. Adds a surrogate primary key `id` to public.game_players (advisor:
--     no_primary_key). Existing code inserts/selects by explicit column names,
--     so the extra auto-filled column does not affect it. The existing unique
--     index on (game_id, lower(player_name)) is left untouched.
-- Changes no data and no access rules. Applied to the live database 2026-12-10.

begin;

CREATE INDEX IF NOT EXISTS audit_log_actor_id_idx ON public.audit_log (actor_id);
CREATE INDEX IF NOT EXISTS deleted_games_deleted_by_idx ON public.deleted_games (deleted_by);
CREATE INDEX IF NOT EXISTS game_notes_updated_by_idx ON public.game_notes (updated_by);
CREATE INDEX IF NOT EXISTS game_photos_uploaded_by_idx ON public.game_photos (uploaded_by);
CREATE INDEX IF NOT EXISTS game_records_player_idx ON public.game_records (player);
CREATE INDEX IF NOT EXISTS game_settlements_settled_by_idx ON public.game_settlements (settled_by);
CREATE INDEX IF NOT EXISTS games_created_by_idx ON public.games (created_by);
CREATE INDEX IF NOT EXISTS live_games_created_by_idx ON public.live_games (created_by);
CREATE INDEX IF NOT EXISTS payment_claims_resolved_by_idx ON public.payment_claims (resolved_by);
CREATE INDEX IF NOT EXISTS player_aliases_created_by_idx ON public.player_aliases (created_by);
CREATE INDEX IF NOT EXISTS polls_confirmed_option_id_idx ON public.polls (confirmed_option_id);
CREATE INDEX IF NOT EXISTS polls_created_by_idx ON public.polls (created_by);
CREATE INDEX IF NOT EXISTS polls_parent_poll_id_idx ON public.polls (parent_poll_id);
CREATE INDEX IF NOT EXISTS site_visits_user_id_idx ON public.site_visits (user_id);

-- game_players: 50 rows, no duplicate (game_id, player_name), all columns NOT NULL.
-- Identity column auto-fills existing rows and any future insert.
ALTER TABLE public.game_players
  ADD COLUMN IF NOT EXISTS id bigint GENERATED ALWAYS AS IDENTITY;
ALTER TABLE public.game_players
  ADD CONSTRAINT game_players_pkey PRIMARY KEY (id);

commit;
