-- Dungeon 404 · ROLLBACK of the launch migrations 100, 101, 102 (only if the launch release must be withdrawn).
-- Prefer FORWARD recovery: redeploy the previous app version; the additive tables are ignored by older code and can stay.
-- Use this only when the 22-file schema itself must be restored. One transaction: all or nothing.
-- It REFUSES if any of the nine new tables holds data, or if an enrollment row already uses the new 'registration'
-- reason, so it can never silently delete classroom data. Export or remove that data first, deliberately.
--   psql "<connection string>" -X -v ON_ERROR_STOP=1 -f db/ops/rollback-100-102.sql
begin;
do $$
declare t text; n bigint; total bigint := 0; detail text := '';
begin
  foreach t in array array['classroom_registration','student_registrations','academic_calendar_exceptions','academic_semesters',
    'cookbook_notes','cookbook_note_versions','cookbook_reflections','cookbook_quarter_lessons','cookbook_sequence_changes'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then total := total + n; detail := detail || format(' %s=%s', t, n); end if;
    end if;
  end loop;
  select count(*) into n from enrollment_history where reason = 'registration';
  if n > 0 then total := total + n; detail := detail || format(' enrollment_history(registration)=%s', n); end if;
  if total > 0 then raise exception 'Refusing: the launch tables hold data (%). Nothing was changed.', trim(detail); end if;
end $$;
drop table if exists cookbook_sequence_changes, cookbook_quarter_lessons, cookbook_reflections, cookbook_note_versions, cookbook_notes;
drop table if exists academic_semesters, academic_calendar_exceptions;
drop table if exists student_registrations, classroom_registration;
alter table enrollment_history drop constraint if exists enrollment_history_reason_check;
alter table enrollment_history add constraint enrollment_history_reason_check
  check (reason in ('initial','import','returning','transfer','manual','deactivated'));
delete from schema_migrations where name in ('100_student_registration.sql','101_academic_calendar.sql','102_cookbook.sql');
select 'ROLLBACK 100-102 DONE' as result;
commit;
