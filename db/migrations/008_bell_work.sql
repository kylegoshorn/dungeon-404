-- Local preparation only; hosted application requires explicit approval.
create table classroom_schedules (
 classroom_id uuid primary key references classrooms(id),config jsonb not null,updated_by uuid references app_users(id),updated_at timestamptz not null default now()
);
create table bell_sessions (
 id uuid primary key default gen_random_uuid(),classroom_id uuid not null references classrooms(id),season_id uuid not null references seasons(id),
 instructional_date date not null,template_id uuid references lesson_templates(id),snapshot jsonb not null,
 opens_at timestamptz not null,deadline timestamptz not null,closes_at timestamptz not null,
 created_by uuid not null references app_users(id),created_at timestamptz not null default now(),
 unique(classroom_id,instructional_date),check(opens_at<deadline and deadline<=closes_at)
);
create table bell_roster (
 session_id uuid not null references bell_sessions(id),student_id uuid not null references students(user_id),
 classroom_id uuid not null references classrooms(id),deadline timestamptz not null,closes_at timestamptz not null,
 disposition text not null default 'required' check(disposition in ('required','excused','not required')),
 exception_note text not null default '',primary key(session_id,student_id)
);
create table bell_responses (
 id uuid primary key default gen_random_uuid(),session_id uuid not null,student_id uuid not null,
 original_response text not null,response text not null,submitted_at timestamptz not null default clock_timestamp(),
 revised_at timestamptz,revision integer not null default 1,deadline timestamptz not null,
 status text not null check(status in ('on time','late','makeup submitted')),unique(session_id,student_id),
 foreign key(session_id,student_id) references bell_roster(session_id,student_id)
);
create table bell_response_revisions (
 response_id uuid not null references bell_responses(id),revision integer not null,response text not null,
 submitted_at timestamptz not null default clock_timestamp(),deadline timestamptz not null,status text not null,primary key(response_id,revision)
);
alter table classroom_schedules enable row level security;
alter table bell_sessions enable row level security;
alter table bell_roster enable row level security;
alter table bell_responses enable row level security;
alter table bell_response_revisions enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then revoke all on classroom_schedules,bell_sessions,bell_roster,bell_responses,bell_response_revisions from anon,authenticated; end if; end $$;
