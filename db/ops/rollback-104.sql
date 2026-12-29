-- Dungeon 404 · ROLLBACK of migration 104 (only if the Curriculum Pacing Calendar must be withdrawn completely).
-- Prefer FORWARD recovery: redeploy the previous app version; the additive tables are ignored by older code and can stay.
-- Lesson dates live in the class plans and are not touched by this file.
-- One transaction: all or nothing. It REFUSES if either table holds data, so it never deletes a planned makeup or history.
--   psql "<connection string>" -X -v ON_ERROR_STOP=1 -f db/ops/rollback-104.sql
begin;
do $$
declare t text; n bigint; total bigint := 0; detail text := '';
begin
  if to_regclass('public.bell_day_closures') is not null then raise exception 'Refusing: migration 105 builds on 104. Run db/ops/rollback-105.sql first. Nothing was changed.'; end if;
  foreach t in array array['pacing_calendar_changes','pacing_class_makeups'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then total := total + n; detail := detail || format(' %s=%s', t, n); end if;
    end if;
  end loop;
  if total > 0 then raise exception 'Refusing: the pacing calendar tables hold data (%). Nothing was changed.', trim(detail); end if;
end $$;
drop table if exists pacing_class_makeups, pacing_calendar_changes;
delete from schema_migrations where name = '104_pacing_calendar.sql';
select 'ROLLBACK 104 DONE' as result;
commit;
