-- Dungeon 404 · Phase 2 rollback: removes 011_curriculum_engine and 012_mission_timer ONLY.
--
-- Use it only if Phase 2 must be undone and the teacher has decided so. It refuses to run if any of the
-- eight new tables holds a row: once teachers have imported a pacing guide or used the Mission Timer,
-- restore the Phase 2 backup instead (bash scripts/activate.sh explains how).
-- 011 and 012 only create new tables, so dropping them leaves every Sprint 17 table, student, XP event,
-- Bell Work response and account exactly as it was.
--
-- One transaction: if any statement fails, nothing is dropped.
begin;
set local lock_timeout = '5s';

do $$
declare t text; n bigint;
begin
  foreach t in array array['curriculum_imports','curriculum_quarters','curriculum_items','curriculum_item_versions',
                           'pacing_plans','pacing_entries','curriculum_links','mission_timers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then
        raise exception 'rollback refused: % holds % row(s). Restore the Phase 2 backup instead.', t, n;
      end if;
    end if;
  end loop;
end $$;

drop table if exists mission_timers;
drop table if exists curriculum_links, pacing_entries, pacing_plans, curriculum_item_versions,
                     curriculum_items, curriculum_quarters, curriculum_imports;
delete from schema_migrations where name in ('011_curriculum_engine.sql', '012_mission_timer.sql');

commit;
