-- STATUS: NOT YET APPLIED — review before running.
--
-- Backlog item A4: weekly backup + "Export everything" admin button.
--
-- What it does, in plain English:
--   * Creates a new Storage bucket called `backups`, for the zipped
--     database backups the weekly cron writes (see
--     src/app/api/cron/weekly-backup/route.ts). Unlike `avatars`, this
--     bucket is NOT public — a backup contains every player's full
--     history, so nobody should be able to read it just by knowing (or
--     guessing) a filename.
--   * Limits files in that bucket to 20 MB and to the `application/zip`
--     type, enforced by Supabase Storage itself. The backups themselves
--     are expected to be a few hundred KB at most (about nine games'
--     worth of history today) — 20 MB is headroom, not an expectation.
--   * Adds Storage policies for `backups`: an admin can SELECT (list and
--     download) past backups directly from Supabase Storage if that's ever
--     needed. No INSERT/UPDATE/DELETE policy is added for any ordinary
--     role — the weekly cron and the admin export route both use the
--     service-role key, which bypasses RLS entirely, so they don't need
--     one. Nobody signed in as a normal "authenticated" user, and nobody
--     anonymous/public, can read, write or delete anything in this bucket.
--
-- Safe to re-run: the bucket insert is ON CONFLICT DO NOTHING, and every
-- policy is dropped (IF EXISTS) before it's created. Runs as one
-- transaction.
-- ============================================================================

BEGIN;

-- 1. The bucket itself — private, small size cap, zip-only.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('backups', 'backups', false, 20971520, ARRAY['application/zip'])
  ON CONFLICT (id) DO UPDATE
    SET public = false,
        file_size_limit = 20971520,
        allowed_mime_types = ARRAY['application/zip'];

-- 2. Admin-only SELECT — lets an admin list/download past backups straight
--    from Supabase Storage. Everyone else (including any signed-in
--    non-admin) gets nothing: there is deliberately no policy for
--    INSERT/UPDATE/DELETE for the `authenticated` or `public` roles, and
--    RLS defaults to deny when no policy matches.
DROP POLICY IF EXISTS "backups_admin_select" ON storage.objects;
CREATE POLICY "backups_admin_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'backups'
    AND (select public.current_user_is_admin())
  );

COMMIT;
