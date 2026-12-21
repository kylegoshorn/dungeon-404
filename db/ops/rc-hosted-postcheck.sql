-- Dungeon 404 · release-candidate hosted upgrade POST-CHECK (read-only; saved by scripts/hosted-upgrade.sh migrate).
-- Every statement is a SELECT. Nothing is written. No student names, answers or credentials are selected.

-- 1. Expected: 22 recorded migrations, the last five being 015, 016, 080, 090, 091.
select count(*) as recorded from schema_migrations;
select name, applied_at from schema_migrations where name in
  ('015_bell_guidance_history.sql','016_non_bell_attendance.sql','080_student_pin_policy.sql','090_ascension_progression.sql','091_ascension_row_security.sql')
 order by name;

-- 2. Expected: four table names, the PIN column, and Ascension progress for every student.
select to_regclass('public.bell_guidance_revisions') as m015, to_regclass('public.classroom_non_bell_attendance') as m016,
       to_regclass('public.ascension_progress') as m090_progress, to_regclass('public.ascension_events') as m090_events;
select (select count(*) from information_schema.columns where table_schema='public' and table_name='app_users' and column_name='pin_six_digit_at') as pin_policy_column,
       (select count(*) from students) as students, (select count(*) from ascension_progress) as ascension_rows;

-- 3. Security. Expected: 0, 0.
select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity and c.relname <> 'schema_migrations') as tables_without_rls,
       (select count(*) from information_schema.role_table_grants
         where table_schema = 'public' and grantee in ('anon','authenticated')) as data_api_grants;
