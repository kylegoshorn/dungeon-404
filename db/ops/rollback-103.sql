-- Dungeon 404 · ROLLBACK of migration 103 (only if the Academic Calendar redesign must be withdrawn completely).
-- Prefer FORWARD recovery: redeploy the previous app version; the additive tables are ignored by older code and can stay.
-- One transaction: all or nothing. It REFUSES if any of the three tables holds data, so it never deletes a teacher's calendar.
--   psql "<connection string>" -X -v ON_ERROR_STOP=1 -f db/ops/rollback-103.sql
begin;
do $$
declare t text; n bigint; total bigint := 0; detail text := '';
begin
  foreach t in array array['academic_day_overrides','academic_school_years','academic_year_quarters'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then total := total + n; detail := detail || format(' %s=%s', t, n); end if;
    end if;
  end loop;
  if total > 0 then raise exception 'Refusing: the calendar tables hold data (%). Nothing was changed.', trim(detail); end if;
end $$;
drop table if exists academic_year_quarters, academic_school_years, academic_day_overrides;
delete from schema_migrations where name = '103_school_day_scopes_and_school_years.sql';
select 'ROLLBACK 103 DONE' as result;
commit;
