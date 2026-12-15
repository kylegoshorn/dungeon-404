-- Dungeon 404 · Phase 3 rollback: removes 013_student_identity_minimization and 014_east_time ONLY.
--
-- Use it only if Phase 3 must be undone and the teacher has decided so. It refuses to run once either
-- migration is in use: any East Time row, a team_teacher account, an East Time connection key, or a student
-- with a structured first name / last initial. After that, restore the Phase 3 backup instead.
-- 013 and 014 only add tables, two nullable columns and a widened role check, so removing them leaves every
-- earlier table, student, XP event, Bell Work response and account exactly as it was.
--
-- One transaction: if any statement fails, nothing is removed.
begin;
set local lock_timeout = '5s';

do $$
declare t text; n bigint;
begin
  foreach t in array array['east_time_teams','east_time_teachers','east_time_team_teachers','east_time_members',
                           'east_time_reports','east_time_notifications','east_time_mail','east_time_nonces'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then raise exception 'rollback refused: % holds % row(s). Restore the Phase 3 backup instead.', t, n; end if;
    end if;
  end loop;
  if exists (select 1 from app_users where role = 'team_teacher') then
    raise exception 'rollback refused: core team teacher accounts exist. Restore the Phase 3 backup instead.';
  end if;
  if exists (select 1 from app_secrets where name = 'east_time_mail_hmac') then
    raise exception 'rollback refused: an East Time connection key exists. Restore the Phase 3 backup instead.';
  end if;
  if exists (select 1 from information_schema.columns where table_name = 'students' and column_name = 'first_name') then
    execute 'select count(*) from students where first_name is not null or last_initial is not null' into n;
    if n > 0 then raise exception 'rollback refused: % student(s) have structured names. Restore the Phase 3 backup instead.', n; end if;
  end if;
end $$;

drop table if exists east_time_nonces, east_time_mail, east_time_notifications, east_time_reports,
  east_time_members, east_time_team_teachers, east_time_teachers, east_time_teams;
alter table app_users drop constraint if exists app_users_role_check;
alter table app_users add constraint app_users_role_check check (role in ('admin','teacher','student'));
drop table if exists identity_policy;
alter table students drop constraint if exists students_minimal_name_pair;
alter table students drop column if exists first_name, drop column if exists last_initial;
delete from schema_migrations where name in ('013_student_identity_minimization.sql', '014_east_time.sql');
commit;
