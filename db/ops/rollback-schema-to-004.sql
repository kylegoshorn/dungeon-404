-- Dungeon 404 · LAST-RESORT schema rollback from 070 back to 004. NOT part of the normal plan.
--
-- Do not run this unless the teacher has decided to roll the DATABASE back (not only the app)
-- and a verified backup exists. It permanently deletes everything stored in the new features
-- (Bell Work, attendance, grading, Gemini batches, Canvas exports, recognition, enrollment history,
-- contacts, roster imports, quarter plans, lesson library, season automation, quiet mode) and the
-- three account-security columns. Existing students, XP, inventory and achievements are untouched.
-- Rolling back the APP alone (redeploying the previous preview) is safe without this script,
-- because the previous code ignores the new tables and columns.
--
-- Everything is one transaction: if any statement fails, nothing is dropped.
begin;
set local lock_timeout = '5s';

-- 070
drop index if exists app_users_short_code;
alter table app_users drop column if exists short_code_seen_at,
                      drop column if exists must_change_password,
                      drop column if exists credential_changed_at;
-- 060
drop table if exists quarter_plans, roster_imports, student_contacts, enrollment_history;
-- 050
drop table if exists showcase_entries, recognition_dismissals, weekly_awards, recognition_prefs, recognition_settings;
-- 010
drop table if exists canvas_exports, bell_suggestions, grading_batches, bell_review_flags, bell_week_grades, bell_evaluations, grading_policies;
-- 009 (its columns live on 008 tables, which are dropped next)
drop table if exists bell_makeups, bell_checkins, bell_attendance cascade;
-- 008
drop table if exists bell_response_revisions, bell_responses, bell_roster, bell_sessions, classroom_schedules;
-- 007
drop table if exists classroom_lessons, lesson_templates;
-- 006
drop table if exists classroom_presentation;
-- 005
drop table if exists season_deliveries, season_calendars;

delete from schema_migrations where name in (
  '005_season_automation.sql','006_classroom_quiet.sql','007_lesson_library.sql','008_bell_work.sql',
  '009_bell_attendance.sql','010_bell_grading.sql','050_hall_of_legends.sql','060_crawler_intake.sql',
  '070_account_security.sql');

-- Review the result before committing: expect exactly 001–004.
select name from schema_migrations order by name;
commit;
