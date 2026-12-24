-- Undo for 20270108_groups_no_default.sql.
begin;
do $$ declare t text; begin
  foreach t in array array['app_settings', 'audit_log', 'blind_alerts', 'chip_count_requests', 'deleted_games', 'game_events', 'game_notes', 'game_photos', 'game_players', 'game_reactions', 'game_settlements',
    'game_side_bets', 'games', 'live_games', 'night_changes', 'payment_claims', 'player_aliases', 'player_invites', 'points_nights', 'poll_options', 'polls', 'push_sends', 'rsvps', 'tv_screens'] loop
    execute format('alter table public.%I alter column group_id set default ''00000000-0000-4000-8000-000000000001''', t);
  end loop;
end $$;
do $$ declare f regprocedure; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('save_game', 'save_live_game_cas') loop
    execute replace(pg_get_functiondef(f), 'p_group uuid DEFAULT NULL::uuid', 'p_group uuid DEFAULT ''00000000-0000-4000-8000-000000000001''::uuid');
  end loop;
end $$;
commit;
