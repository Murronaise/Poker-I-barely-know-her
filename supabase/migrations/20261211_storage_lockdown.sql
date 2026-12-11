-- STATUS: NOT YET APPLIED (needs Toby's approval)
--
-- Review item A1 (findings SEC-1 and SEC-3): lock down photo storage.
--
-- What it does, in plain English:
--   * Removes the four "For full customization 1oj01fe_*" rules that let
--     anyone on the internet (not even signed in) upload, replace or delete
--     any profile photo, plus the older "Authenticated users can upload
--     avatars" rule (replaced below).
--   * Profile photos (avatars bucket):
--       - everyone can still view them (public read stays);
--       - only signed-in people can upload, and only an image file
--         (.jpg/.jpeg/.png/.webp/.gif) at the top level of the bucket,
--         which is how the app names uploads ("<name>-<random>.<ext>");
--       - only the person who uploaded a file, or an admin, can replace or
--         delete it. (The app never replaces or deletes files today: every
--         new photo is a new file. Storage records the uploader as the
--         file's owner automatically. The 17 older files have no owner, so
--         only an admin can touch them.)
--   * Game photos (game-photos bucket, not used by the app yet): anyone can
--     still view, but only an admin can upload, replace or delete.
--   * Both buckets: files limited to 5 MB and to JPEG, PNG, WEBP or GIF.
--     (Existing files are not touched; the limits apply to new uploads.)
--
-- Supersedes section 6 ("storage.objects") of harden_rls.sql, which was
-- never applied and would have let any signed-in user replace any photo.
--
-- Safe to re-run: every policy is dropped (IF EXISTS) before it is created,
-- and the bucket settings are plain UPDATEs.
-- ============================================================================

-- 1. Remove the wide-open rules.
DROP POLICY IF EXISTS "For full customization 1oj01fe_0" ON storage.objects;
DROP POLICY IF EXISTS "For full customization 1oj01fe_1" ON storage.objects;
DROP POLICY IF EXISTS "For full customization 1oj01fe_2" ON storage.objects;
DROP POLICY IF EXISTS "For full customization 1oj01fe_3" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload avatars" ON storage.objects;
-- Names used by the never-applied harden_rls.sql, in case it is run later.
DROP POLICY IF EXISTS "avatars_authed_insert" ON storage.objects;
DROP POLICY IF EXISTS "avatars_authed_update" ON storage.objects;

-- 2. Avatars: public read.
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

-- 5. Game photos: unused, so writes are admin-only until the feature exists.
--    game_photos_public_read (SELECT) is left as it is.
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

-- 6. Size and type limits, enforced by Supabase Storage itself.
UPDATE storage.buckets
SET file_size_limit = 5242880, -- 5 MB
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id IN ('avatars', 'game-photos');
