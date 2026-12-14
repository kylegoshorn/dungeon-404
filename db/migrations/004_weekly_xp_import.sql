-- Weekly XP CSV import (port of OASIS 20261118220112_weekly_xp_csv_import.sql).
-- Additive only: two new columns on students with safe defaults, three new server-only tables.
--
-- Rules carried over from OASIS:
--   * one stable student identifier per student (OASIS "oasis_id", format NEMS-###); the CSV never contains names
--   * per-student "include in weekly XP" flag; excluded students keep their account and history
--   * awards are recorded per season, student and week; the same week cannot be posted twice and overlapping
--     weeks are flagged for review instead of being added
--   * every posting is one batch keyed by a client request id, so retrying a posting returns the original receipt

create sequence student_code_seq start 9001 minvalue 1;
-- Demo and new students get fictional codes from NEMS-9001 upward, far from real OASIS rosters.
-- Teachers can change a code to match their own roster export; codes are unique.
alter table students add column student_code text not null default ('NEMS-' || nextval('student_code_seq')::text)
  check (student_code ~ '^NEMS-[0-9]{3,10}$');
alter sequence student_code_seq owned by students.student_code;
alter table students add constraint students_student_code_key unique (student_code);
alter table students add column include_in_weekly_xp boolean not null default true;

create table weekly_xp_import_batches (
  request_id uuid primary key,
  teacher_id uuid not null references app_users(id) on delete restrict,
  season_id uuid not null references seasons(id) on delete restrict,
  intent jsonb not null,
  receipt jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp()
);
create index weekly_xp_import_batches_recent on weekly_xp_import_batches(created_at desc);

create table weekly_xp_import_awards (
  season_id uuid not null references seasons(id) on delete cascade,
  student_id uuid not null references students(user_id) on delete cascade,
  week_start date not null,
  week_end date not null,
  regular_xp integer not null check (regular_xp between 1 and 500),
  request_id uuid not null references weekly_xp_import_batches(request_id),
  primary key (season_id, student_id, week_start, week_end),
  check (week_end between week_start and week_start + 6)
);
create index weekly_xp_import_awards_student on weekly_xp_import_awards(student_id, week_start);

-- Server-side signing key for import previews (OASIS signs with its service key; this keeps Dungeon 404 independent
-- of any credential). 244 random bits from gen_random_uuid(); readable only by the server connection.
create table app_secrets (
  name text primary key,
  value text not null check (char_length(value) >= 64),
  created_at timestamptz not null default now()
);
insert into app_secrets(name, value) values ('weekly_xp_preview', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

alter table weekly_xp_import_batches enable row level security;
alter table weekly_xp_import_awards enable row level security;
alter table app_secrets enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on weekly_xp_import_batches, weekly_xp_import_awards, app_secrets from anon, authenticated';
    execute 'revoke all on sequence student_code_seq from anon, authenticated';
  end if;
end $$;
