-- STATUS: NOT YET APPLIED — needs Toby's approval
--
-- Review item A1 (findings SEC-1 and SEC-3): lock down photo storage.
--
-- Why: on the live database (checked read-only on 11 Dec 2026) the avatars
-- bucket has four "For full customization 1oj01fe_*" policies for role
-- PUBLIC with no condition except bucket_id = 'avatars'. Anyone holding the
-- public anon key (it ships in the website) can, without signing in, delete
-- or overwrite any of the 18 profile photos, or dump unlimited files of any
-- type or size into the bucket. Both buckets have no size or type limits.
-- Any signed-in user can also delete anything in the unused game-photos
-- bucket, and insert game_photos rows with uploaded_by = NULL.
--
-- What it does, in plain English:
--   * Profile photos (avatars bucket):
--       - everyone can still view them (public read stays);
--       - only signed-in people can upload, and only an image file
--         (.jpg/.jpeg/.png/.webp/.gif) at the top level of the bucket.
--         This matches how the app names uploads: "<name>-<random>.<ext>",
--         with no folders (src/app/profile/[player]/ProfileClient.tsx and
--         src/app/players/new/page.tsx). Uploads never use upsert, so no
--         UPDATE is needed for the app to work;
--       - only the person who uploaded a file, or an admin, can replace or
--         delete it. Storage records the uploader as owner_id
--         automatically. 17 of the 18 existing files have no owner, so only
--         an admin can touch those.
--   * Game photos (game-photos bucket and game_photos table, not used by
--     the app yet): anyone can still view; only an admin can upload,
--     replace or delete, and a new game_photos row must name its uploader.
--   * Both buckets: files limited to 5 MB and to JPEG, PNG, WEBP or GIF,
--     enforced by Supabase Storage itself. Existing files are not touched.
--     (The profile page already refuses files over 4 MB in the browser.)
--
-- Supersedes section 6 ("storage.objects") of harden_rls.sql, which was
-- never applied and would have let any signed-in user replace any photo.
-- That section has been removed from harden_rls.sql.
--
-- Safe to re-run: every policy is dropped (IF EXISTS) before it is created,
-- and the bucket settings are plain UPDATEs. Runs as one transaction.
-- ============================================================================

BEGIN;

-- 1. Remove the wide-open rules.
DROP POLICY IF EXISTS "For full customization 1oj01fe_0" ON storage.objects;
DROP POLICY IF EXISTS "For full customization 1oj01fe_1" ON storage.objects;
DROP POLICY IF EXISTS "For full customization 1oj01fe_2" ON storage.objects;
DROP POLICY IF EXISTS "For full customization 1oj01fe_3" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload avatars" ON storage.objects;
-- Names used by the never-applied harden_rls.sql, in case it was run since.
DROP POLICY IF EXISTS "avatars_public_select" ON storage.objects;
DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS "avatars_authed_insert" ON storage.objects;
DROP POLICY IF EXISTS "avatars_authed_update" ON storage.objects;

-- 2. Avatars: public read (pages, posters and share images load photos
--    without signing in).
DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'avatars');

-- 3. Avatars: signed-in upload of an image file at the top of the bucket.
DROP POLICY IF EXISTS "avatars_insert_signed_in" ON storage.objects;
CREATE POLICY "avatars_insert_signed_in"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (select auth.uid()) IS NOT NULL
    AND position('/' in name) = 0
    AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'gif')
  );

-- 4. Avatars: replace / delete only your own files (admins: any file).
DROP POLICY IF EXISTS "avatars_update_owner_or_admin" ON storage.objects;
CREATE POLICY "avatars_update_owner_or_admin"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (owner_id = (select auth.uid())::text OR (select public.current_user_is_admin()))
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (owner_id = (select auth.uid())::text OR (select public.current_user_is_admin()))
    AND position('/' in name) = 0
    AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'gif')
  );

DROP POLICY IF EXISTS "avatars_delete_owner_or_admin" ON storage.objects;
CREATE POLICY "avatars_delete_owner_or_admin"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (owner_id = (select auth.uid())::text OR (select public.current_user_is_admin()))
  );

-- 5. Game photos bucket: unused, so writes are admin-only until the feature
--    exists. game_photos_public_read (SELECT) is left as it is.
DROP POLICY IF EXISTS "game_photos_authed_insert" ON storage.objects;
DROP POLICY IF EXISTS "game_photos_authed_delete" ON storage.objects;

DROP POLICY IF EXISTS "game_photos_admin_insert" ON storage.objects;
CREATE POLICY "game_photos_admin_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'game-photos' AND (select public.current_user_is_admin()));

DROP POLICY IF EXISTS "game_photos_admin_update" ON storage.objects;
CREATE POLICY "game_photos_admin_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'game-photos' AND (select public.current_user_is_admin()))
  WITH CHECK (bucket_id = 'game-photos' AND (select public.current_user_is_admin()));

DROP POLICY IF EXISTS "game_photos_admin_delete" ON storage.objects;
CREATE POLICY "game_photos_admin_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'game-photos' AND (select public.current_user_is_admin()));

-- 6. game_photos table (SEC-3): new rows only from an admin, and they must
--    name the uploader (a NULL uploader could never be deleted except by
--    an admin). SELECT and the owner-or-admin DELETE policy are unchanged.
DROP POLICY IF EXISTS "game_photos_insert_authenticated" ON public.game_photos;
DROP POLICY IF EXISTS "game_photos_insert_admin" ON public.game_photos;
CREATE POLICY "game_photos_insert_admin"
  ON public.game_photos FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = (select auth.uid())
    AND (select public.current_user_is_admin())
  );

-- 7. Size and type limits, enforced by Supabase Storage itself.
UPDATE storage.buckets
SET file_size_limit = 5242880, -- 5 MB
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id IN ('avatars', 'game-photos');

COMMIT;
