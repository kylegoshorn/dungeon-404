-- 014 · East Time team portal (study hall accountability reports).
--
-- NOT part of Phase 2 (which stays exactly 011 + 012). Additive: new tables only, plus one widened
-- check constraint on app_users.role so core team teachers can have their own restricted accounts
-- ('team_teacher'). No existing row or column is changed or removed.
--
-- Privacy: students are referenced by their internal account UUID with first name + last initial.
-- No student email, surname, school ID, Canvas or SIS identifier is stored. Core teacher names and
-- school email addresses are staff data and are stored so the daily notification can be addressed.

alter table app_users drop constraint if exists app_users_role_check;
alter table app_users add constraint app_users_role_check
  check (role in ('admin','teacher','student','team_teacher'));

create table if not exists east_time_teams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  active boolean not null default true,
  -- ISO weekdays (1 = Monday … 7 = Sunday) that are instructional; holidays are cancelled dates.
  weekdays smallint[] not null default '{1,2,3,4,5}' check (weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]),
  holidays date[] not null default '{}',
  report_deadline time not null default '15:30',
  notify_time time not null default '15:45',
  copy_owner boolean not null default false,
  email_enabled boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists east_time_teams_name on east_time_teams (owner_id, lower(name));

-- Core teachers. One record per person; the optional restricted login lives in app_users.
create table if not exists east_time_teachers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users(id) on delete restrict,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 80),
  email text not null check (email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' and char_length(email) <= 120),
  user_id uuid unique references app_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists east_time_teachers_email on east_time_teachers (owner_id, lower(email));

-- Exactly one teacher per core subject per team (assigned at the team level).
create table if not exists east_time_team_teachers (
  team_id uuid not null references east_time_teams(id) on delete cascade,
  subject text not null check (subject in ('Math','English/Language Arts','Science','Social Studies')),
  teacher_id uuid not null references east_time_teachers(id) on delete restrict,
  primary key (team_id, subject)
);

create table if not exists east_time_members (
  team_id uuid not null references east_time_teams(id) on delete cascade,
  user_id uuid not null references app_users(id) on delete cascade,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 40 and first_name !~ '[0-9@,;:/\\<>"]'),
  last_initial text not null check (char_length(last_initial) = 1 and last_initial = upper(last_initial)),
  active boolean not null default true,
  added_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index if not exists east_time_members_user on east_time_members (user_id);

-- One final report per student per instructional date. Self-reported; never edited after submission.
create table if not exists east_time_reports (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references east_time_teams(id) on delete cascade,
  user_id uuid not null references app_users(id) on delete cascade,
  report_date date not null,
  subjects text[] not null check (cardinality(subjects) between 1 and 5
    and subjects <@ '{Math,English/Language Arts,Science,Social Studies,Other}'::text[]),
  assignments text not null check (char_length(assignments) between 1 and 2000),
  accomplishments text not null check (char_length(accomplishments) between 1 and 2000),
  progress text not null check (progress in ('Completed my work','Made progress','Attempted my work but got stuck','Did not complete work','Already caught up')),
  needed_assistance boolean not null,
  assistance text not null check (assistance in ('No assistance needed','Requested and received assistance','Requested assistance but did not receive it','Needed assistance but did not ask')),
  remaining text not null check (char_length(remaining) between 1 and 2000),
  submitted_at timestamptz not null default now(),
  unique (user_id, report_date)
);
create index if not exists east_time_reports_team_date on east_time_reports (team_id, report_date);

-- One daily notification per team per date (the unique key prevents duplicate sends).
-- pending → claimed (handed to Apps Script) → sent | failed. A claim with no result is "uncertain"
-- and is never retried automatically. simulated = development preview, nothing sent.
create table if not exists east_time_notifications (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references east_time_teams(id) on delete cascade,
  report_date date not null,
  status text not null check (status in ('pending','claimed','sent','failed','uncertain','simulated')),
  recipients text[] not null default '{}',
  subject text not null,
  body text not null,
  claim_id uuid,
  claimed_at timestamptz,
  finished_at timestamptz,
  error text check (error is null or char_length(error) <= 500),
  quota_remaining integer,
  attempts integer not null default 0,
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (team_id, report_date)
);

-- Mail connection: off until the teacher records district approval and turns it on.
create table if not exists east_time_mail (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  district_approved boolean not null default false,
  approved_note text check (approved_note is null or char_length(approved_note) <= 200),
  allowed_domain text check (allowed_domain is null or allowed_domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  updated_by uuid references app_users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Signed-request nonces (replay protection for the Apps Script connection).
create table if not exists east_time_nonces (
  nonce text primary key check (char_length(nonce) between 16 and 64),
  seen_at timestamptz not null default now()
);

alter table east_time_teams enable row level security;
alter table east_time_teachers enable row level security;
alter table east_time_team_teachers enable row level security;
alter table east_time_members enable row level security;
alter table east_time_reports enable row level security;
alter table east_time_notifications enable row level security;
alter table east_time_mail enable row level security;
alter table east_time_nonces enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on east_time_teams, east_time_teachers, east_time_team_teachers, east_time_members,
      east_time_reports, east_time_notifications, east_time_mail, east_time_nonces from anon, authenticated;
  end if;
end $$;
