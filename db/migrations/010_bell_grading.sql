-- Convergence: Bell Work weekly grading, Gemini batches, Canvas export log.
-- Additive only. Local rehearsal only; hosted application requires explicit approval.
-- Suggestions (completion-based or imported from the teacher's own Gemini review) are stored apart from
-- teacher-approved grades. Nothing here writes response text, timestamps or attendance.

-- Versioned teacher grading policies. A version is never edited: saving creates the next version.
create table grading_policies (
  id uuid primary key default gen_random_uuid(),
  policy_key uuid not null,
  version integer not null check (version > 0),
  owner_id uuid not null references app_users(id),
  name text not null check (char_length(name) between 1 and 80),
  config jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (policy_key, version)
);

-- Teacher-approved daily evaluations, one per roster row. The evaluated revision is recorded so a later
-- student revision is visible as "changed since approval".
create table bell_evaluations (
  session_id uuid not null,
  student_id uuid not null,
  policy_id uuid not null references grading_policies(id),
  points numeric(7,2) not null check (points >= 0),
  max_points numeric(7,2) not null check (max_points > 0 and points <= max_points),
  evaluated_revision integer,
  comment text not null default '' check (char_length(comment) <= 1000),
  source text not null check (source in ('manual','suggestion accepted')),
  approved_by uuid not null references app_users(id),
  approved_at timestamptz not null default clock_timestamp(),
  primary key (session_id, student_id),
  foreign key (session_id, student_id) references bell_roster(session_id, student_id)
);

-- Teacher-approved weekly grade per student, classroom, season and instructional week.
create table bell_week_grades (
  classroom_id uuid not null references classrooms(id),
  season_id uuid not null references seasons(id),
  week integer not null check (week between 1 and 9),
  student_id uuid not null references students(user_id),
  policy_id uuid not null references grading_policies(id),
  points numeric(7,2) not null check (points >= 0),
  max_points numeric(7,2) not null check (max_points > 0),
  completion text not null check (char_length(completion) <= 20),
  comment text not null default '' check (char_length(comment) <= 1000),
  approved_by uuid not null references app_users(id),
  approved_at timestamptz not null default clock_timestamp(),
  primary key (classroom_id, season_id, week, student_id)
);

-- Review flags: from the teacher or from an imported Gemini red-flag row. A flag is a prompt for
-- teacher review, never a finding of misconduct.
create table bell_review_flags (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  student_id uuid not null,
  category text not null check (category in ('idk only','irrelevant','nonsense','insufficient','unusually similar','possible outside assistance','teacher note','other')),
  explanation text not null default '' check (char_length(explanation) <= 1000),
  source text not null check (source in ('teacher','gemini import')),
  batch_id uuid,
  resolved_at timestamptz,
  resolved_by uuid references app_users(id),
  created_by uuid not null references app_users(id),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (session_id, student_id) references bell_roster(session_id, student_id)
);
create index bell_review_flags_open on bell_review_flags(session_id, student_id) where resolved_at is null;

-- Export batches for the manual Gemini workflow. The snapshot maps opaque per-batch references
-- (student refs and daily evaluation ids) to internal ids; it never leaves the app.
create table grading_batches (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) <= 120),
  season_id uuid not null references seasons(id),
  week integer not null check (week between 1 and 9),
  policy_id uuid not null references grading_policies(id),
  classroom_ids uuid[] not null,
  snapshot jsonb not null,
  created_by uuid not null references app_users(id),
  created_at timestamptz not null default clock_timestamp()
);

-- Provisional scores imported from the teacher's Gemini CSV. Separate from approved evaluations.
create table bell_suggestions (
  batch_id uuid not null references grading_batches(id),
  daily_id text not null check (char_length(daily_id) <= 40),
  session_id uuid not null,
  student_id uuid not null,
  response_revision integer,
  score numeric(7,2) not null check (score >= 0),
  max_points numeric(7,2) not null check (max_points > 0 and score <= max_points),
  flag_category text,
  flag_explanation text not null default '' check (char_length(flag_explanation) <= 1000),
  imported_by uuid not null references app_users(id),
  imported_at timestamptz not null default clock_timestamp(),
  primary key (batch_id, daily_id),
  foreign key (session_id, student_id) references bell_roster(session_id, student_id)
);

-- Canvas CSV exports: a log only. The file itself is generated on demand and not stored.
create table canvas_exports (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references app_users(id),
  assignment_header text not null check (char_length(assignment_header) <= 300),
  season_id uuid not null references seasons(id),
  week integer not null check (week between 1 and 9),
  matched integer not null,
  unmatched integer not null,
  ambiguous integer not null,
  created_at timestamptz not null default clock_timestamp()
);

alter table grading_policies enable row level security;
alter table bell_evaluations enable row level security;
alter table bell_week_grades enable row level security;
alter table bell_review_flags enable row level security;
alter table grading_batches enable row level security;
alter table bell_suggestions enable row level security;
alter table canvas_exports enable row level security;
do $$ begin if exists (select 1 from pg_roles where rolname = 'anon') then
  revoke all on grading_policies, bell_evaluations, bell_week_grades, bell_review_flags, grading_batches, bell_suggestions, canvas_exports from anon, authenticated;
end if; end $$;
