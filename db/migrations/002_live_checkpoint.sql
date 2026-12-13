-- Check for Understanding (teacher-facing) / Live Checkpoint (student-facing).
-- Ported from OASIS (kylegoshorn/theoasis migrations 20261009* – 20261101*), adapted to Dungeon 404:
--   class_period -> classroom_id, OASIS season key -> seasons.id, profiles -> students.
-- The rules (timers, shuffled snapshots, canonical answers, rounds/attempts, once-only XP receipts,
-- moderation and close-before-reveal) are enforced in src/lib/cfu/server.ts inside transactions.
-- Additive only: no existing table is changed.

create table cfu_lessons (
  id uuid primary key default gen_random_uuid(),
  grade smallint not null check (grade in (6,7,8)),
  world text not null check (char_length(world) between 1 and 160),
  world_group text not null check (world_group in ('Boot Sector','Code Caverns','Nexus Heights')),
  lesson_number integer not null check (lesson_number > 0),
  pacing_day text not null,
  lesson_title text not null check (char_length(lesson_title) between 1 and 300),
  learning_objective text not null,
  archived boolean not null default false,
  display_order integer not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (grade, lesson_number)
);
create index cfu_lesson_filter on cfu_lessons(grade, world_group, archived, display_order);

create table cfu_questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references cfu_lessons(id) on delete restrict,
  question_order integer not null check (question_order > 0),
  kind text not null check (kind in ('multiple','boolean','short')),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 1000),
  choices jsonb not null check (jsonb_typeof(choices) = 'array'),
  correct_choice integer,
  archived boolean not null default false,
  variant text not null default 'primary' check (variant in ('primary','alternate','recheck')),
  base_question_id uuid references cfu_questions(id) on delete restrict,
  source_key text unique,
  teacher_notes jsonb not null default '{}'::jsonb check (jsonb_typeof(teacher_notes) = 'object'),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((variant = 'primary' and base_question_id is null) or (variant <> 'primary' and base_question_id is not null)),
  check ((kind = 'short' and choices = '[]'::jsonb and correct_choice is null) or
         (kind in ('multiple','boolean') and jsonb_array_length(choices) between 2 and 6 and correct_choice is not null
          and correct_choice >= 0 and correct_choice < jsonb_array_length(choices))),
  check (kind <> 'boolean' or choices = '["True","False"]'::jsonb),
  check (variant <> 'primary' or question_order > 4 or (question_order <= 3 and kind <> 'short') or (question_order = 4 and kind = 'short'))
);
create unique index cfu_primary_order on cfu_questions(lesson_id, question_order) where variant = 'primary';
create index cfu_question_filter on cfu_questions(lesson_id, archived, question_order);

-- Append-only bank history (OASIS cfu_question_revisions).
create table cfu_question_revisions (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references cfu_questions(id) on delete restrict,
  revision integer not null check (revision > 0),
  question_snapshot jsonb not null,
  change_source text not null,
  actor_id uuid references app_users(id) on delete set null,
  recorded_at timestamptz not null default clock_timestamp(),
  unique (question_id, revision)
);

-- Launch-time snapshots. Editing or archiving the bank never changes these rows or their responses.
create table live_questions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references app_users(id),
  classroom_id uuid not null references classrooms(id) on delete cascade,
  season_id uuid not null references seasons(id),
  mode text not null check (mode in ('check','poll')),
  kind text not null check (kind in ('multiple','boolean','short','confidence')),
  question text not null check (char_length(question) between 1 and 1000),
  choices jsonb not null default '[]'::jsonb check (jsonb_typeof(choices) = 'array'),
  correct_choice integer,
  canonical_answer text,
  show_live boolean not null default false,
  revealed boolean not null default false,
  status text not null default 'open' check (status in ('open','closed','archived')),
  round integer not null default 1,
  attempt integer not null default 1,
  participation_xp integer not null default 2 check (participation_xp between 0 and 5),
  auto_correct_xp boolean not null default true,
  reflection_bonus_xp smallint not null default 0 check (reflection_bonus_xp in (0,5)),
  ready_threshold integer not null default 80,
  review_threshold integer not null default 60,
  response_seconds integer check (response_seconds between 5 and 600),
  expires_at timestamptz,
  cfu_lesson_id uuid references cfu_lessons(id) on delete restrict,
  cfu_question_id uuid references cfu_questions(id) on delete restrict,
  lesson_snapshot jsonb,
  teacher_notes_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(teacher_notes_snapshot) = 'object'),
  curriculum_order integer,
  objective_set_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check (review_threshold between 1 and 99 and ready_threshold > review_threshold and ready_threshold <= 100),
  check (correct_choice is null or (mode = 'check' and kind in ('multiple','boolean') and correct_choice >= 0 and correct_choice < jsonb_array_length(choices))),
  check (canonical_answer is null or (correct_choice is not null and canonical_answer = choices->>correct_choice)),
  check (objective_set_id is null or (cfu_lesson_id is not null and cfu_question_id is not null and curriculum_order between 1 and 3 and mode = 'check' and kind in ('multiple','boolean')))
);
create index live_current_class on live_questions(classroom_id, created_at) where status <> 'archived';
create index live_history on live_questions(classroom_id, created_at desc);
create unique index live_set_order on live_questions(objective_set_id, curriculum_order) where objective_set_id is not null;

create table live_roster (
  question_id uuid not null references live_questions(id) on delete cascade,
  student_id uuid not null references students(user_id) on delete cascade,
  student_name text not null,
  primary key (question_id, student_id)
);
create index live_roster_student on live_roster(student_id);

create table live_responses (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null,
  student_id uuid not null,
  round integer not null,
  attempt integer not null,
  choice integer,
  response_text text,
  correct boolean,
  submitted_at timestamptz not null default clock_timestamp(),
  foreign key (question_id, student_id) references live_roster(question_id, student_id) on delete cascade,
  unique (question_id, round, student_id, attempt),
  check ((choice is not null and response_text is null) or (choice is null and char_length(response_text) between 1 and 500))
);
create index live_response_read on live_responses(question_id, round, student_id, attempt desc);

-- Only teacher-approved (and optionally redacted) text ever reaches the projector.
create table live_board_cards (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references live_questions(id) on delete cascade,
  round integer not null,
  response_id uuid not null unique references live_responses(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default clock_timestamp()
);

-- XP receipts: each reward at most once per question per student across reopen/reset/retry.
create table live_xp_awards (
  question_id uuid not null references live_questions(id) on delete cascade,
  student_id uuid not null references students(user_id) on delete cascade,
  reflection_bonus_awarded boolean not null default false,
  primary key (question_id, student_id)
);
create table live_correct_awards (
  question_id uuid not null references live_questions(id) on delete cascade,
  student_id uuid not null references students(user_id) on delete cascade,
  awarded_round integer not null,
  awarded_at timestamptz not null default clock_timestamp(),
  primary key (question_id, student_id)
);

alter table cfu_lessons enable row level security;
alter table cfu_questions enable row level security;
alter table cfu_question_revisions enable row level security;
alter table live_questions enable row level security;
alter table live_roster enable row level security;
alter table live_responses enable row level security;
alter table live_board_cards enable row level security;
alter table live_xp_awards enable row level security;
alter table live_correct_awards enable row level security;

-- Same deny-by-default as 001 for Supabase's Data API roles (skipped where they do not exist).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on cfu_lessons, cfu_questions, cfu_question_revisions, live_questions, live_roster, live_responses, live_board_cards, live_xp_awards, live_correct_awards from anon, authenticated';
  end if;
end $$;
