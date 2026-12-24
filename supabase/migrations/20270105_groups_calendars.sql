-- Each member's own address for their group's calendar (src/lib/groups/calendar-link.ts).
-- STATUS: on the live database since 24 December 2026. Goes on after 20270104_groups_screens.sql.
-- A calendar app can't log in, so the address is the key. Only the server ever reads this.
create table if not exists public.calendar_links (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  key      text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  made_at  timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists idx_calendar_links_user_id on public.calendar_links (user_id);
alter table public.calendar_links enable row level security;
revoke all on public.calendar_links from public, anon, authenticated;
grant select, insert, update, delete on public.calendar_links to service_role;
