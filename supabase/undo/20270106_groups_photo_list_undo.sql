drop policy if exists avatars_see_owner_or_admin on storage.objects;
drop policy if exists avatars_public_read on storage.objects;
create policy avatars_public_read on storage.objects for select to public using (bucket_id = 'avatars');
