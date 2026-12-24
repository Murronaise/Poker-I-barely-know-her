-- A fingerprint of the database's structure: columns, limits, indexes, functions, rules, triggers, rights. Reads only, and no player's data.
-- Run it on two databases and compare. docs/groups-go-live.md says what to expect.
with x as (
select 'col' k, table_name::text t, string_agg(column_name||data_type||is_nullable||coalesce(column_default,''),',' order by column_name) d from information_schema.columns where table_schema='public' group by 2
union all select 'con', conrelid::regclass::text, string_agg(pg_get_constraintdef(oid),',' order by pg_get_constraintdef(oid)) from pg_constraint where connamespace='public'::regnamespace and contype<>'n' group by 2
union all select 'idx', tablename, string_agg(indexdef,',' order by indexdef) from pg_indexes where schemaname='public' group by 2
union all select 'fn', p.oid::regprocedure::text, md5(p.prosrc)||p.prosecdef||coalesce(p.proconfig::text,'')||coalesce((select string_agg(r,',' order by r) from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,p.oid,'execute')),'') from pg_proc p where pronamespace='public'::regnamespace
union all select 'pol', schemaname||'.'||tablename, string_agg(policyname||cmd||roles::text||coalesce(qual,'')||coalesce(with_check,''),',' order by policyname,cmd) from pg_policies where schemaname in ('public','storage') group by 2
union all select 'trg', tgrelid::regclass::text, string_agg(pg_get_triggerdef(oid),',' order by tgname) from pg_trigger where not tgisinternal and tgrelid::regclass::text !~ '^(realtime|storage|cron|net)\.' group by 2
union all select 'grt', table_name, string_agg(grantee||privilege_type,',' order by grantee,privilege_type) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated','service_role') group by 2
union all select 'rls', 'all', string_agg(relname||relrowsecurity,',' order by relname) from pg_class where relnamespace='public'::regnamespace and relkind='r')
select k, t, left(md5(d),5) h from x order by 1, 2;
