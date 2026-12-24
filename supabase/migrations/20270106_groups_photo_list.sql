-- A photo's file name has the player's name in it, and anybody could ask the store for the
-- whole list, so a private group's players could be read from it.
-- STATUS: on the live database since 24 December 2026. Goes on after 20270105_groups_calendars.sql.
-- A photo still opens for anyone given its address: that's the bucket being public, not this rule.
drop policy if exists avatars_public_read on storage.objects;
drop policy if exists avatars_see_owner_or_admin on storage.objects;
-- The same people who can change or delete one, as the store looks it up first.
create policy avatars_see_owner_or_admin on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (owner_id = (select auth.uid())::text
    or ('00000000-0000-4000-8000-000000000001'::uuid in (select public.groups_i_host())
      and exists (select 1 from public.group_members m where m.group_id = '00000000-0000-4000-8000-000000000001'::uuid and m.user_id::text = objects.owner_id))));
