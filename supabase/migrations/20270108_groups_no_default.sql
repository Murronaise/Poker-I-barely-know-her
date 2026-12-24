-- NOT APPLIED to the live database. Needs Toby's yes.
-- Until now, anything saved without saying whose it was landed in Toby's group. After this it's refused.
--
-- LAST OF ALL, and not on the same day as the others: only once the new site's been up long enough that no phone
-- still has the old one open (a week is plenty), because the old one doesn't say. Before another group is let in.
-- Undo: supabase/undo/20270108_groups_no_default_undo.sql
begin;

do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'group_id' and b.table_type = 'BASE TABLE' and c.column_default is not null loop
    execute format('alter table public.%I alter column group_id drop default', t);
  end loop;
end $$;

-- These already refuse if they're not told.
do $$ declare f regprocedure; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('save_game', 'save_live_game_cas') loop
    execute replace(pg_get_functiondef(f), 'p_group uuid DEFAULT ''00000000-0000-4000-8000-000000000001''::uuid', 'p_group uuid DEFAULT NULL::uuid');
  end loop;
end $$;

commit;
