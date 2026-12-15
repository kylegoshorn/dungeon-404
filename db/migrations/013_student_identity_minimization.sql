-- 013 · Student identity minimization (additive; NOT part of Phase 2, which stays exactly 011 + 012).
-- Requires its own approval, verified backup and rehearsal before it is applied to any hosted database.
--
-- Adds structured, minimal student names: first name and a single uppercase last initial. Once this
-- migration is present the application stores only these (plus the random account UUID, crawler name,
-- hashed sign-in code, grade and period) for NEW students: roster import refuses school IDs, surnames,
-- e-mail addresses and Canvas IDs; manual creation asks for first name + last initial; the legacy
-- Canvas export is disabled. Nothing existing is changed, rewritten or deleted here: removing legacy
-- values (students.real_name surnames, imported school IDs in students.student_code, student_contacts)
-- is a SEPARATE destructive step described in docs/SCHOOL_GEMINI_CSV_PLAN.md and needs its own approval.
alter table students add column if not exists first_name text
  check (first_name is null or (char_length(btrim(first_name)) between 1 and 40 and first_name = btrim(first_name)
         and first_name !~ '[0-9@,;:/\\<>"]'));
alter table students add column if not exists last_initial text
  check (last_initial is null or (char_length(last_initial) = 1 and last_initial = upper(last_initial)
         and last_initial !~ '[0-9[:space:][:punct:]]'));
alter table students add constraint students_minimal_name_pair
  check ((first_name is null) = (last_initial is null));

-- Opt-out row for legacy (pre-minimization) behaviour, used only by tests of the legacy workflow.
-- No row = minimized. Conversion to production truncates this table, so production is always minimized.
create table if not exists identity_policy (
  id boolean primary key default true check (id),
  legacy_identity boolean not null default false
);
alter table identity_policy enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on identity_policy from anon, authenticated;
  end if;
end $$;
