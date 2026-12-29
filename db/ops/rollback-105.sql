-- Dungeon 404 · ROLLBACK of migration 105 (only if the calendar release candidate must be withdrawn completely).
-- Prefer FORWARD recovery: redeploy the previous app version; the additive tables and columns are ignored by older code and can stay.
-- One transaction: all or nothing. It REFUSES if a closed day or a prepared makeup is recorded, so prepared Bell Work and
-- approved student times are never deleted.
--   psql "<connection string>" -X -v ON_ERROR_STOP=1 -f db/ops/rollback-105.sql
begin;
do $$
declare t text; n bigint; total bigint := 0; detail text := '';
begin
  foreach t in array array['bell_day_closures','bell_day_closure_rows'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then total := total + n; detail := detail || format(' %s=%s', t, n); end if;
    end if;
  end loop;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pacing_class_makeups' and column_name = 'prepared_at') then
    execute 'select count(*) from public.pacing_class_makeups where prepared_at is not null or bell_session_id is not null' into n;
    if n > 0 then total := total + n; detail := detail || format(' prepared makeups=%s', n); end if;
  end if;
  if total > 0 then raise exception 'Refusing: closed days or prepared makeups are recorded (%). Nothing was changed.', trim(detail); end if;
end $$;
drop table if exists bell_day_closure_rows, bell_day_closures;
alter table if exists pacing_class_makeups drop column if exists bell_session_id, drop column if exists prepared_at;
delete from schema_migrations where name = '105_day_closures_and_class_makeups.sql';
select 'ROLLBACK 105 DONE' as result;
commit;
