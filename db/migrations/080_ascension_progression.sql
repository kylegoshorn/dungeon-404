-- Additive only. Existing XP, inventory, race, class and academic records are untouched.
create table ascension_progress (
  student_id uuid primary key references students(user_id) on delete cascade,
  highest_level integer not null check (highest_level between 1 and 100),
  allocated jsonb not null default '{"str":0,"dex":0,"con":0,"int":0,"wis":0,"cha":0}'::jsonb,
  version integer not null default 0 check (version >= 0),
  selected_stage text check (selected_stage in ('initiate','adventurer','vanguard','champion','ascended')),
  updated_at timestamptz not null default now()
);
create table ascension_events (
  id bigserial primary key,
  student_id uuid not null references students(user_id) on delete cascade,
  actor_id uuid references app_users(id) on delete set null,
  kind text not null check (kind in ('level','allocate','reset','appearance')),
  request_id uuid unique,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index ascension_events_student on ascension_events(student_id, id);
-- Backfill from current verified level; old seasons without level history cannot be inferred.
insert into ascension_progress(student_id, highest_level) select user_id, greatest(1, level) from students;
