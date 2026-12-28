-- Academic Calendar redesign (Stage A): grade and class exceptions, an explicit "normal" day, and school years with four
-- quarter slots. Additive only: no existing table, column, constraint, index or row is changed. No student data.
--
-- academic_day_overrides holds what academic_calendar_exceptions (101) cannot express: a day set for one grade or one class,
-- and a school-wide "normal" day. Every other school-wide exception stays in 101, so a day is never recorded twice. Older
-- application code ignores this table; the bell schedules and lesson dates it already produced stay as they are.
create table if not exists academic_day_overrides (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users(id) on delete cascade,
  day date not null,
  grade text check (grade in ('6th', '7th', '8th')),
  classroom_id uuid references classrooms(id) on delete cascade,
  kind text not null check (kind in (
    'holiday','break','teacher-workday','weather-closure','school-closure','non-instructional',
    'wednesday','two-hour-delay','normal','custom')),
  label text not null default '' check (char_length(label) <= 80),
  custom_type text check (custom_type is null or char_length(custom_type) between 1 and 40),
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  check (kind <> 'custom' or custom_type is not null),
  check (grade is null or classroom_id is null),
  check (grade is not null or classroom_id is not null or kind = 'normal')
);
-- One live setting per teacher, date and scope; removed rows stay as history.
create unique index if not exists academic_day_overrides_live
  on academic_day_overrides(owner_id, day, (coalesce(grade, '')), (coalesce(classroom_id::text, ''))) where removed_at is null;
create index if not exists academic_day_overrides_owner_day on academic_day_overrides(owner_id, day);

-- One row per teacher and school year (start_year 2026 = "2026–2027").
create table if not exists academic_school_years (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users(id) on delete cascade,
  start_year integer not null check (start_year between 2000 and 2100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, start_year)
);
-- The four quarter slots. Dates may be missing until the teacher knows them. A slot that is connected to an imported
-- curriculum quarter has no dates of its own: the curriculum quarter's dates (which drive lesson pacing) are the only ones.
-- These dates never start a season, a quarter transition, a reward or an achievement.
create table if not exists academic_year_quarters (
  id uuid primary key default gen_random_uuid(),
  school_year_id uuid not null references academic_school_years(id) on delete cascade,
  number integer not null check (number between 1 and 4),
  starts_on date,
  ends_on date,
  curriculum_quarter_id uuid references curriculum_quarters(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_year_id, number),
  check (starts_on is null or ends_on is null or starts_on <= ends_on),
  check (curriculum_quarter_id is null or (starts_on is null and ends_on is null))
);
create unique index if not exists academic_year_quarters_curriculum
  on academic_year_quarters(curriculum_quarter_id) where curriculum_quarter_id is not null;

alter table academic_day_overrides enable row level security;
alter table academic_school_years enable row level security;
alter table academic_year_quarters enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on academic_day_overrides, academic_school_years, academic_year_quarters from anon, authenticated';
  end if;
end $$;
