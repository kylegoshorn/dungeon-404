-- Dungeon 404 · hosted upgrade PRE-CHECK (read-only).
-- Run in the Supabase SQL editor or with psql BEFORE the backup and migration.
-- Every statement is a SELECT. Nothing is written.

-- 1. Which migrations are recorded? Expected before the upgrade: 001–004 only.
select name, applied_at from schema_migrations order by name;

-- 2. Demo-only data. Expected: non_demo_users = 0, unusual_student_names = 0.
select
  (select count(*) from app_users)                                             as users,
  (select count(*) from app_users where username !~ '^demo\.' and role <> 'student') as non_demo_users,
  (select count(*) from students)                                              as students,
  (select count(*) from students where real_name !~ '^[A-Z][a-z]+ [A-Z][a-z]+$') as unusual_student_names,
  (select count(*) from classrooms)                                            as classrooms;

-- 3. None of the new tables may exist yet (a partial manual run would show up here). Expected: 0 rows.
select tablename from pg_tables where schemaname = 'public' and tablename in (
  'season_calendars','season_deliveries','classroom_presentation','lesson_templates','classroom_lessons',
  'classroom_schedules','bell_sessions','bell_roster','bell_responses','bell_response_revisions',
  'bell_attendance','bell_checkins','bell_makeups','grading_policies','bell_evaluations','bell_week_grades',
  'bell_review_flags','grading_batches','bell_suggestions','canvas_exports','recognition_settings',
  'recognition_prefs','weekly_awards','recognition_dismissals','showcase_entries','enrollment_history',
  'student_contacts','roster_imports','quarter_plans');

-- 4. The columns 070 adds must not exist yet. Expected: 0 rows.
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'app_users'
   and column_name in ('short_code_seen_at','must_change_password','credential_changed_at');

-- 5. Security baseline. Expected: both counts 0.
select
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
      and c.relname <> 'schema_migrations')                                  as tables_without_rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon','authenticated'))     as data_api_grants;

-- 6. Row counts to compare after the upgrade (copy this output into your notes).
select 'app_users' t, count(*) from app_users union all
select 'students', count(*) from students union all
select 'classrooms', count(*) from classrooms union all
select 'xp_events', count(*) from xp_events union all
select 'inventory', count(*) from inventory union all
select 'achievements_earned', count(*) from achievements_earned union all
select 'live_responses', count(*) from live_responses union all
select 'audit_log', count(*) from audit_log
order by 1;

-- 7. Checksums of existing student records (must be identical after the upgrade).
select md5(string_agg(concat_ws('|', user_id, real_name, crawler_name, classroom_id, xp, lifetime_xp, level, student_code), ',' order by user_id)) as students_md5,
       (select md5(string_agg(concat_ws('|', id, student_id, delta, resulting_xp), ',' order by id)) from xp_events) as xp_md5
  from students;

-- 8. Server version (the backup client must be this major version or newer).
select version();
