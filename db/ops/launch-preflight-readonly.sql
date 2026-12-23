-- Dungeon 404 · launch upgrade (100–102) · READ-ONLY hosted preflight, independent of the scripts.
-- Run on the teacher's Mac (docs/premium-experience/LAUNCH_RUNBOOK_MAC.md, step 1):
--   psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f db/ops/launch-preflight-readonly.sql
-- Everything runs inside a READ ONLY transaction: PostgreSQL itself rejects any write. It prints aggregate facts only
-- (counts, names of migration files, the marker text); no student names, credentials or row contents.
begin transaction read only;
select 'database'::text        as check, current_database()::text as value
union all select 'server_version',        current_setting('server_version')
union all select 'migrations_recorded',   (select count(*)::text from schema_migrations)
union all select 'migrations_first_last', (select min(name) || ' .. ' || max(name) from schema_migrations)
union all select 'migrations_sha256',     (select encode(sha256(convert_to(string_agg(name, ',' order by name), 'UTF8')), 'hex') from schema_migrations)
union all select 'launch_files_recorded', (select count(*)::text from schema_migrations where name in ('100_student_registration.sql','101_academic_calendar.sql','102_cookbook.sql'))
union all select 'production_marker',     coalesce(left(obj_description(to_regclass('public.settings'), 'pg_class'), 21), 'none')
union all select 'accounts_by_role',      (select format('admin=%s teacher=%s team_teacher=%s student=%s',
                                             count(*) filter (where not is_demo and role = 'admin'), count(*) filter (where not is_demo and role = 'teacher'),
                                             count(*) filter (where not is_demo and role = 'team_teacher'), count(*) filter (where not is_demo and role = 'student')) from app_users)
union all select 'demo_accounts',         (select count(*)::text from app_users where is_demo)
union all select 'unknown_roles',         (select count(*)::text from app_users where role not in ('admin','teacher','team_teacher','student'))
union all select 'active_admin_teacher',  (select format('%s/%s', count(*) filter (where not is_demo and active and role = 'admin'), count(*) filter (where not is_demo and active and role = 'teacher')) from app_users)
union all select 'launch_tables_present', (select count(*)::text from pg_tables where schemaname = 'public' and tablename in ('classroom_registration','student_registrations','academic_calendar_exceptions','academic_semesters','cookbook_notes','cookbook_note_versions','cookbook_reflections','cookbook_quarter_lessons','cookbook_sequence_changes'))
union all select 'tables_without_rls',    (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity and c.relname <> 'schema_migrations')
union all select 'data_api_grants',       (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated'));
commit;
-- Expected BEFORE the upgrade: migrations_recorded 22 (001_dungeon_core.sql .. 091_…), launch_files_recorded 0,
-- migrations_sha256 = ea99f8adfeaf548549ccea5ccce1861b20b6c31b5e48fa1d87fc1ad4a1940278 (the approved 22-file history), production_marker
-- dungeon404:production, demo_accounts 0, unknown_roles 0, active_admin_teacher at least 1/1, launch_tables_present 0,
-- tables_without_rls 0, data_api_grants 0. AFTER: 25, 3, launch_tables_present 9, the rest unchanged.
