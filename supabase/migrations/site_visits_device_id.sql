-- STATUS: APPLIED - recorded in the live migration history as version 20261210124105.
-- Browser/device id (the pt_visitor_id cookie) on every visit, signed in or
-- not, so anonymous visits from a device can be credited to whoever later
-- signs in on it. Anonymous rows already carry it in visitor_key ("a:<id>").
alter table public.site_visits add column if not exists device_id text;
update public.site_visits set device_id = substring(visitor_key from 3)
  where device_id is null and visitor_key like 'a:%';
create index if not exists site_visits_device_id_idx on public.site_visits (device_id);
