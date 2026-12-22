-- Classroom experience Phase C: academic calendar exceptions and semesters (additive; no existing table is altered).
-- Exceptions are the teacher's single record of non-instructional and modified-schedule days. Saving them drives the
-- existing systems through their existing services: closures go into curriculum quarter days off (pacing shifts the
-- remaining lessons to the next instructional day) and into class bell schedules ("No school"); modified schedules
-- (Wednesday, two-hour delay, custom) only change bell times. Removed exceptions are kept with removed_at (history).
-- No student data.

create table if not exists academic_calendar_exceptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users(id) on delete cascade,
  day date not null,
  kind text not null check (kind in (
    'holiday','break','teacher-workday','weather-closure','school-closure','non-instructional',
    'wednesday','two-hour-delay','custom')),
  label text not null default '' check (char_length(label) <= 80),
  custom_type text check (custom_type is null or char_length(custom_type) between 1 and 40),
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  check (kind <> 'custom' or custom_type is not null)
);
-- One live exception per teacher and date; removed rows stay as history.
create unique index if not exists academic_calendar_exceptions_live
  on academic_calendar_exceptions(owner_id, day) where removed_at is null;
create index if not exists academic_calendar_exceptions_owner_day on academic_calendar_exceptions(owner_id, day);

create table if not exists academic_semesters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_on <= ends_on)
);
create index if not exists academic_semesters_owner on academic_semesters(owner_id, starts_on);

alter table academic_calendar_exceptions enable row level security;
alter table academic_semesters enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on academic_calendar_exceptions, academic_semesters from anon, authenticated';
  end if;
end $$;
