-- Sprint 12 · Hall of Legends: weekly awards, recognition privacy, opt-in boards, Student Showcase.
-- Additive only. Depends solely on 001 core tables, so it can be renumbered before hosted
-- application if the Intelligent Classroom branch claims this ID (see PARALLEL_INTEGRATION.md).
-- NOT applied to hosted Supabase. AUTO_MIGRATE stays false.

-- Per-classroom recognition switches. Everything public starts OFF.
create table recognition_settings (
  classroom_id uuid primary key references classrooms(id) on delete cascade,
  hall_enabled boolean not null default false,
  showcase_enabled boolean not null default false,
  grade_board boolean not null default false,
  school_board boolean not null default false,
  board_size integer not null default 5 check (board_size between 3 and 10),
  updated_by uuid references app_users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Student privacy choices (student-controlled; teacher may also set them).
create table recognition_prefs (
  student_id uuid primary key references students(user_id) on delete cascade,
  hide_from_boards boolean not null default false,
  hide_from_hall boolean not null default false,
  updated_at timestamptz not null default now()
);

create table weekly_awards (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references classrooms(id) on delete cascade,
  student_id uuid not null references students(user_id) on delete cascade,
  category text not null check (category in ('effort','creativity','improvement','collaboration','problem-solving','contribution','academic','custom')),
  title text not null check (char_length(title) between 2 and 60),
  detail text not null default '' check (char_length(detail) <= 220),
  week_start date not null,
  week_label text not null check (char_length(week_label) between 2 and 40),
  season_id uuid references seasons(id) on delete set null,
  xp_bonus integer not null default 0 check (xp_bonus between 0 and 500),
  xp_event_id bigint references xp_events(id) on delete set null,
  status text not null default 'active' check (status in ('draft','active','revoked')),
  publish_on date,
  hall_visible boolean not null default true,
  featured boolean not null default true,
  recommendation_key text check (char_length(recommendation_key) <= 120),
  request_id uuid not null unique,
  awarded_by uuid references app_users(id) on delete set null,
  awarded_at timestamptz not null default now(),
  revoked_by uuid references app_users(id) on delete set null,
  revoked_at timestamptz,
  revoke_reason text check (char_length(revoke_reason) <= 200),
  updated_at timestamptz not null default now()
);
create index weekly_awards_class on weekly_awards(classroom_id, week_start desc);
create index weekly_awards_student on weekly_awards(student_id, week_start desc);
-- The same award title cannot be granted twice to one student in one week (case-insensitive).
create unique index weekly_awards_once on weekly_awards(student_id, week_start, lower(title)) where status <> 'revoked';

-- Recommendations the teacher dismissed, so they do not reappear the same week.
create table recognition_dismissals (
  classroom_id uuid not null references classrooms(id) on delete cascade,
  recommendation_key text not null check (char_length(recommendation_key) <= 120),
  dismissed_by uuid references app_users(id) on delete set null,
  dismissed_at timestamptz not null default now(),
  primary key (classroom_id, recommendation_key)
);

-- Teacher-moderated showcase. No file uploads: links only, from an allowlist, shown after approval.
create table showcase_entries (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references classrooms(id) on delete cascade,
  student_id uuid not null references students(user_id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  lesson text not null default '' check (char_length(lesson) <= 80),
  description text not null default '' check (char_length(description) <= 600),
  project_url text check (project_url is null or (char_length(project_url) <= 300 and project_url like 'https://%')),
  screenshot_url text check (screenshot_url is null or (char_length(screenshot_url) <= 300 and screenshot_url like 'https://%')),
  teacher_feedback text not null default '' check (char_length(teacher_feedback) <= 400),
  status text not null default 'submitted' check (status in ('submitted','approved','featured','archived','removed')),
  submitted_by uuid references app_users(id) on delete set null,
  reviewed_by uuid references app_users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index showcase_class on showcase_entries(classroom_id, status, updated_at desc);
create index showcase_student on showcase_entries(student_id, created_at desc);

alter table recognition_settings enable row level security;
alter table recognition_prefs enable row level security;
alter table weekly_awards enable row level security;
alter table recognition_dismissals enable row level security;
alter table showcase_entries enable row level security;
