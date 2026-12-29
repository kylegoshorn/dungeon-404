-- Calendar release candidate. Additive only: no existing table, row, constraint or rule changes; two nullable columns are added
-- to pacing_class_makeups (migration 104).
--
-- 1. A day that becomes Off after its Bell Work was prepared, but before it opened and before anyone answered. The prepared
--    work moves out of the Bell Work tables, so no page, grade book or export can count it as missing. It is kept here, row by
--    row, and goes back with the same ids and the same approved student times if the day opens again.
-- 2. Which makeup a class was really prepared for (its Bell Work session), separate from the lesson's own earlier record.
create table if not exists bell_day_closures (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references classrooms(id),
  day date not null,
  -- the prepared session, unchanged; both null when the lesson was prepared without written Bell Work
  session_id uuid,
  session jsonb,
  -- the class display as it was, and the display version this closure left behind
  display jsonb,
  display_version integer,
  -- the class plan's lessons that were recorded as prepared for this day: [{id, published_at}]
  entries jsonb not null default '[]'::jsonb,
  makeup_id uuid references pacing_class_makeups(id) on delete set null,
  students integer not null default 0,
  approved_times integer not null default 0,
  closed_by uuid references app_users(id) on delete set null,
  closed_at timestamptz not null default now(),
  reopened_at timestamptz,
  superseded_at timestamptz,
  check ((session_id is null) = (session is null))
);
create unique index if not exists bell_day_closures_live on bell_day_closures(classroom_id, day) where reopened_at is null and superseded_at is null;

create table if not exists bell_day_closure_rows (
  id bigint generated always as identity primary key,
  closure_id uuid not null references bell_day_closures(id) on delete cascade,
  source text not null check (source in ('bell_roster', 'bell_attendance', 'bell_makeups', 'bell_guidance_revisions')),
  -- deleting a student's records (district retention) also removes them here
  student_id uuid references students(user_id) on delete cascade,
  data jsonb not null
);
create index if not exists bell_day_closure_rows_closure on bell_day_closure_rows(closure_id, source);
create index if not exists bell_day_closure_rows_student on bell_day_closure_rows(student_id) where student_id is not null;

alter table pacing_class_makeups add column if not exists prepared_at timestamptz;
alter table pacing_class_makeups add column if not exists bell_session_id uuid references bell_sessions(id);

alter table bell_day_closures enable row level security;
alter table bell_day_closure_rows enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on bell_day_closures, bell_day_closure_rows from anon, authenticated';
  end if;
end $$;
