-- Sprint 13 · Crawler intake: roster imports, enrollment history, optional school contacts, quarter plans.
-- Additive only (new tables + a one-time backfill of current enrollments). Depends on 001 and 004
-- (students.student_code is the stable identifier). Reserved block 060–069; see PARALLEL_INTEGRATION.md.
-- NOT applied to hosted Supabase. AUTO_MIGRATE stays false.

-- One row per stretch of time a student spent in a classroom. Exactly one open row per student.
create table enrollment_history (
  id bigint generated always as identity primary key,
  student_id uuid not null references students(user_id) on delete cascade,
  classroom_id uuid not null references classrooms(id) on delete cascade,
  season_id uuid references seasons(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  reason text not null check (reason in ('initial','import','returning','transfer','manual','deactivated')),
  end_reason text check (end_reason in ('transfer','deactivated','import')),
  actor_id uuid references app_users(id) on delete set null,
  import_id uuid
);
create unique index enrollment_open on enrollment_history(student_id) where ended_at is null;
create index enrollment_student on enrollment_history(student_id, started_at desc);
create index enrollment_classroom on enrollment_history(classroom_id, started_at desc);
-- Backfill: every existing student's current classroom becomes their first recorded enrollment.
insert into enrollment_history(student_id, classroom_id, season_id, started_at, reason)
  select s.user_id, s.classroom_id, (select id from seasons where status = 'active' limit 1), s.created_at, 'initial' from students s;

-- Optional school contacts supplied by a roster. Server-only; never shown to other students.
create table student_contacts (
  student_id uuid primary key references students(user_id) on delete cascade,
  school_email text check (school_email is null or (char_length(school_email) <= 120 and school_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  canvas_user_id text check (canvas_user_id is null or canvas_user_id ~ '^[0-9]{1,20}$'),
  updated_at timestamptz not null default now()
);
create unique index student_contacts_email on student_contacts(lower(school_email)) where school_email is not null;
create unique index student_contacts_canvas on student_contacts(canvas_user_id) where canvas_user_id is not null;

-- Roster import previews and receipts. Sign-in codes are never stored here (hashes live in app_users only).
create table roster_imports (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references app_users(id) on delete set null,
  file_name text not null default '' check (char_length(file_name) <= 120),
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  rows jsonb not null check (jsonb_typeof(rows) = 'array'),
  plan_hash text not null check (plan_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'preview' check (status in ('preview','committed')),
  request_id uuid unique,
  receipt jsonb,
  created_at timestamptz not null default now(),
  committed_at timestamptz
);
create index roster_imports_actor on roster_imports(actor_id, created_at desc);

-- Quarterly Setup Wizard drafts. Activation reuses the existing season start; nothing here resets data.
create table quarter_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  status text not null default 'draft' check (status in ('draft','activated','cancelled')),
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  activated_season_id uuid references seasons(id) on delete set null,
  activated_at timestamptz,
  request_id uuid unique
);

alter table enrollment_history enable row level security;
alter table student_contacts enable row level security;
alter table roster_imports enable row level security;
alter table quarter_plans enable row level security;

-- Defense in depth on Supabase: no Data API access to intake tables (RLS is on with no policies; also revoke grants).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on enrollment_history, student_contacts, roster_imports, quarter_plans from anon, authenticated';
  end if;
end $$;
