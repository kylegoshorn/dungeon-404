-- Classroom experience Phase D: The Anarchist's Cookbook (additive; no existing table is altered).
--   cookbook_notes            private teaching notes per curriculum lesson (keyed by the stable curriculum key, so they
--                             survive re-imports and future quarters); every save keeps the previous version.
--   cookbook_reflections      dated "after teaching" reflections.
--   cookbook_quarter_lessons  a lesson's display content changed for one quarter only (master curriculum untouched).
--   cookbook_sequence_changes every reorder (quarter and/or permanent) with the order before and after, for undo.
-- Teacher-only data. Nothing here is read by student pages, the projector or student API responses. No student data.

create table if not exists cookbook_notes (
  owner_id uuid not null references app_users(id) on delete cascade,
  curriculum_key text not null,
  grade text not null check (grade in ('6th','7th','8th')),
  notes jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (owner_id, curriculum_key)
);
create table if not exists cookbook_note_versions (
  owner_id uuid not null references app_users(id) on delete cascade,
  curriculum_key text not null,
  version integer not null,
  notes jsonb not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, curriculum_key, version)
);
create table if not exists cookbook_reflections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users(id) on delete cascade,
  curriculum_key text not null,
  taught_on date not null,
  classroom_id uuid references classrooms(id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists cookbook_reflections_key on cookbook_reflections(owner_id, curriculum_key, taught_on desc);

create table if not exists cookbook_quarter_lessons (
  quarter_id uuid not null references curriculum_quarters(id) on delete cascade,
  item_id uuid not null references curriculum_items(id),
  content jsonb not null,
  version integer not null default 1,
  updated_by uuid references app_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (quarter_id, item_id)
);

create table if not exists cookbook_sequence_changes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users(id) on delete cascade,
  grade text not null check (grade in ('6th','7th','8th')),
  scope text not null check (scope in ('quarter','permanent','both')),
  before jsonb not null,
  after jsonb not null,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  undo_of uuid references cookbook_sequence_changes(id)
);
create index if not exists cookbook_sequence_changes_owner on cookbook_sequence_changes(owner_id, grade, created_at desc);

alter table cookbook_notes enable row level security;
alter table cookbook_note_versions enable row level security;
alter table cookbook_reflections enable row level security;
alter table cookbook_quarter_lessons enable row level security;
alter table cookbook_sequence_changes enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on cookbook_notes, cookbook_note_versions, cookbook_reflections, cookbook_quarter_lessons, cookbook_sequence_changes from anon, authenticated';
  end if;
end $$;
