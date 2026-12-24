-- STATUS: APPLIED 24 Dec 2026 (approved by Toby)
-- Photos from the night. The place for them has been there since the start but was never used (no files, no
-- rows, checked 24 Dec 2026), and it was public: anyone with a link could have opened a picture. These are
-- pictures of people in somebody's home, so this shuts it: only the site's own server can reach the files or
-- the list (src/app/api/games/[id]/photos), and it only shows them to people who are logged in.
-- Safe to run twice. Profile photos aren't touched.

UPDATE storage.buckets SET public = false WHERE id = 'game-photos';

DROP POLICY IF EXISTS "game_photos_public_read"  ON storage.objects;
DROP POLICY IF EXISTS "game_photos_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "game_photos_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "game_photos_admin_delete" ON storage.objects;

DROP POLICY IF EXISTS "game_photos_select_all"            ON public.game_photos;
DROP POLICY IF EXISTS "game_photos_insert_admin"          ON public.game_photos;
DROP POLICY IF EXISTS "game_photos_delete_owner_or_admin" ON public.game_photos;
ALTER TABLE public.game_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_photos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_photos TO service_role;
GRANT USAGE ON SEQUENCE public.game_photos_id_seq TO service_role;

-- So the page can leave the right gap while a picture loads. The site also takes these being here as the
-- sign that everything above has been done, and hides photos until then.
ALTER TABLE public.game_photos ADD COLUMN IF NOT EXISTS width  integer;
ALTER TABLE public.game_photos ADD COLUMN IF NOT EXISTS height integer;
