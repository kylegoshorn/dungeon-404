-- Dungeon 404 · hosted upgrade POST-CHECK (read-only). Run right after `npm run db:migrate`.

-- 1. All 13 migrations recorded, the 9 new ones with today's time.
select name, applied_at from schema_migrations order by name;

-- 2. Security. Expected: every count 0.
select
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
      and c.relname <> 'schema_migrations')                                  as tables_without_rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon','authenticated'))     as data_api_grants,
  (select count(*) from pg_policies where schemaname = 'public')               as policies,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef)                                as security_definer_functions;

-- 3. 29 new tables present. Expected: 29.
select count(*) as new_tables from pg_tables where schemaname = 'public' and tablename in (
  'season_calendars','season_deliveries','classroom_presentation','lesson_templates','classroom_lessons',
  'classroom_schedules','bell_sessions','bell_roster','bell_responses','bell_response_revisions',
  'bell_attendance','bell_checkins','bell_makeups','grading_policies','bell_evaluations','bell_week_grades',
  'bell_review_flags','grading_batches','bell_suggestions','canvas_exports','recognition_settings',
  'recognition_prefs','weekly_awards','recognition_dismissals','showcase_entries','enrollment_history',
  'student_contacts','roster_imports','quarter_plans');

-- 4. 070 columns present with safe defaults. Expected: 3 rows; must_change_password false for everyone.
select column_name, data_type, column_default from information_schema.columns
 where table_schema = 'public' and table_name = 'app_users'
   and column_name in ('short_code_seen_at','must_change_password','credential_changed_at') order by 1;
select count(*) filter (where must_change_password) as forced_password_changes from app_users;

-- 5. 060 backfill: one open enrollment per existing student. Expected: equal numbers.
select (select count(*) from students) as students,
       (select count(*) from enrollment_history where ended_at is null) as open_enrollments;

-- 6. Same row counts and checksums as the pre-check (sections 6 and 7 there).
select 'app_users' t, count(*) from app_users union all
select 'students', count(*) from students union all
select 'classrooms', count(*) from classrooms union all
select 'xp_events', count(*) from xp_events union all
select 'inventory', count(*) from inventory union all
select 'achievements_earned', count(*) from achievements_earned union all
select 'live_responses', count(*) from live_responses union all
select 'audit_log', count(*) from audit_log
order by 1;
select md5(string_agg(concat_ws('|', user_id, real_name, crawler_name, classroom_id, xp, lifetime_xp, level, student_code), ',' order by user_id)) as students_md5,
       (select md5(string_agg(concat_ws('|', id, student_id, delta, resulting_xp), ',' order by id)) from xp_events) as xp_md5
  from students;
