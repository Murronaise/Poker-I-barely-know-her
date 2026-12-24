-- Takes 20261230_groups_groundwork.sql back out. Names, amounts and dates were
-- never touched by it, so nothing else needs putting back.
-- Only while there's one group: after that, group_id is the only record of whose is whose.
begin;
do $$
declare c record;
begin
  if (select count(*) from public.groups) > 1 then raise exception 'There is more than one group. Do not run this.'; end if;
  for c in select table_name, column_name from information_schema.columns
           where table_schema = 'public' and column_name in ('group_id', 'member_id', 'winner_member_id') and table_name <> 'group_members' loop
    execute format('alter table public.%I drop column %I cascade', c.table_name, c.column_name);
  end loop;
end $$;
drop function if exists public.rebuild_members();
drop table if exists public.group_members;
drop table if exists public.groups;
commit;
