-- STATUS: APPLIED - recorded in the live migration history as version 20261210144742.
-- Wrap auth.uid() in (select ...) inside 27 RLS policies so Postgres evaluates it
-- once per query instead of once per row (advisor: auth_rls_initplan).
-- Each policy is dropped and recreated with the same name, table, command,
-- roles (public), permissive type and logically identical USING / WITH CHECK.
-- Changes NO behaviour: same rows allowed/denied for every role, only faster.
-- Applied to the live database 2026-12-10.

begin;

DROP POLICY IF EXISTS "game_settlements_insert_admin" ON public.game_settlements;
CREATE POLICY "game_settlements_insert_admin" ON public.game_settlements
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "game_settlements_delete_admin" ON public.game_settlements;
CREATE POLICY "game_settlements_delete_admin" ON public.game_settlements
  AS PERMISSIVE FOR DELETE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "site_visits_delete_admin" ON public.site_visits;
CREATE POLICY "site_visits_delete_admin" ON public.site_visits
  AS PERMISSIVE FOR DELETE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "site_visits_select_admin" ON public.site_visits;
CREATE POLICY "site_visits_select_admin" ON public.site_visits
  AS PERMISSIVE FOR SELECT TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "game_notes_select_admin" ON public.game_notes;
CREATE POLICY "game_notes_select_admin" ON public.game_notes
  AS PERMISSIVE FOR SELECT TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "game_notes_insert_admin" ON public.game_notes;
CREATE POLICY "game_notes_insert_admin" ON public.game_notes
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "game_notes_update_admin" ON public.game_notes;
CREATE POLICY "game_notes_update_admin" ON public.game_notes
  AS PERMISSIVE FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))))
  WITH CHECK ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "game_notes_delete_admin" ON public.game_notes;
CREATE POLICY "game_notes_delete_admin" ON public.game_notes
  AS PERMISSIVE FOR DELETE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "deleted_games_insert_admin" ON public.deleted_games;
CREATE POLICY "deleted_games_insert_admin" ON public.deleted_games
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "deleted_games_delete_admin" ON public.deleted_games;
CREATE POLICY "deleted_games_delete_admin" ON public.deleted_games
  AS PERMISSIVE FOR DELETE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "player_aliases_insert_admin" ON public.player_aliases;
CREATE POLICY "player_aliases_insert_admin" ON public.player_aliases
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "player_aliases_delete_admin" ON public.player_aliases;
CREATE POLICY "player_aliases_delete_admin" ON public.player_aliases
  AS PERMISSIVE FOR DELETE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "games_insert_admin" ON public.games;
CREATE POLICY "games_insert_admin" ON public.games
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "games_update_admin" ON public.games;
CREATE POLICY "games_update_admin" ON public.games
  AS PERMISSIVE FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "games_delete_admin" ON public.games;
CREATE POLICY "games_delete_admin" ON public.games
  AS PERMISSIVE FOR DELETE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "game_players_insert_admin" ON public.game_players;
CREATE POLICY "game_players_insert_admin" ON public.game_players
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "game_players_update_admin" ON public.game_players;
CREATE POLICY "game_players_update_admin" ON public.game_players
  AS PERMISSIVE FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "game_players_delete_admin" ON public.game_players;
CREATE POLICY "game_players_delete_admin" ON public.game_players
  AS PERMISSIVE FOR DELETE TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "audit_log_select_admin" ON public.audit_log;
CREATE POLICY "audit_log_select_admin" ON public.audit_log
  AS PERMISSIVE FOR SELECT TO public
  USING ((EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true)))));

DROP POLICY IF EXISTS "audit_log_insert_authenticated" ON public.audit_log;
CREATE POLICY "audit_log_insert_authenticated" ON public.audit_log
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((((select auth.uid()) IS NOT NULL) AND ((actor_id IS NULL) OR (actor_id = (select auth.uid())))));

DROP POLICY IF EXISTS "game_photos_delete_owner_or_admin" ON public.game_photos;
CREATE POLICY "game_photos_delete_owner_or_admin" ON public.game_photos
  AS PERMISSIVE FOR DELETE TO public
  USING (((uploaded_by = (select auth.uid())) OR (EXISTS ( SELECT 1 FROM public.users u WHERE ((u.user_id = (select auth.uid())) AND (u.is_admin = true))))));

DROP POLICY IF EXISTS "game_photos_insert_authenticated" ON public.game_photos;
CREATE POLICY "game_photos_insert_authenticated" ON public.game_photos
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((((select auth.uid()) IS NOT NULL) AND ((uploaded_by IS NULL) OR (uploaded_by = (select auth.uid())))));

DROP POLICY IF EXISTS "rsvps_delete_self" ON public.rsvps;
CREATE POLICY "rsvps_delete_self" ON public.rsvps
  AS PERMISSIVE FOR DELETE TO public
  USING ((user_id = (select auth.uid())));

DROP POLICY IF EXISTS "rsvps_insert_self" ON public.rsvps;
CREATE POLICY "rsvps_insert_self" ON public.rsvps
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((user_id = (select auth.uid())));

DROP POLICY IF EXISTS "rsvps_update_self" ON public.rsvps;
CREATE POLICY "rsvps_update_self" ON public.rsvps
  AS PERMISSIVE FOR UPDATE TO public
  USING ((user_id = (select auth.uid())))
  WITH CHECK ((user_id = (select auth.uid())));

DROP POLICY IF EXISTS "users_insert_own" ON public.users;
CREATE POLICY "users_insert_own" ON public.users
  AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((user_id = (select auth.uid())));

DROP POLICY IF EXISTS "users_update_own_non_admin_fields" ON public.users;
CREATE POLICY "users_update_own_non_admin_fields" ON public.users
  AS PERMISSIVE FOR UPDATE TO public
  USING ((user_id = (select auth.uid())))
  WITH CHECK (((user_id = (select auth.uid())) AND (is_admin = ( SELECT u.is_admin FROM public.users u WHERE (u.user_id = (select auth.uid()))))));

commit;
