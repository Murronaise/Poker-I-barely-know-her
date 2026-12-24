-- Undoes 20270103_groups_settings.sql. Only while nobody has changed who holds
-- the money: after that, the names written on old nights would be lost.
do $$ begin
  if exists (select 1 from public.games where banker is not null or food_payer is not null) then
    raise exception 'Some nights have a name written on them. Undoing this would move their debts.';
  end if;
end $$;
-- The list of changes keeps allowing "settings": there may be some on it.
drop function if exists public.save_group_settings(uuid, jsonb, text, boolean);
drop function if exists public.member_or(uuid, text, uuid);
alter table public.games drop column if exists banker, drop column if exists food_payer;
