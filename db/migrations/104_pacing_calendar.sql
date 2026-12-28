-- Curriculum Pacing Calendar (Stage B). Additive only: no existing table, row or rule changes.
-- The class plan (pacing_plans, pacing_entries) stays the only lesson order and the only dates. These tables hold what the
-- plan cannot say: what one change on the calendar did (so it can be undone safely) and when one class makes up a lesson
-- the other classes of its grade already had.

create table if not exists pacing_calendar_changes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_users(id),
  grade text not null check (grade in ('6th','7th','8th')),
  quarter_id uuid not null references curriculum_quarters(id),
  kind text not null check (char_length(kind) <= 40),
  summary text not null check (char_length(summary) <= 300),
  school_day date not null,
  -- per class: the touched entries before and after (id, date, status, position); null before = added by this change
  detail jsonb not null,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index if not exists pacing_calendar_changes_recent on pacing_calendar_changes(owner_id, grade, quarter_id, created_at desc);

create table if not exists pacing_class_makeups (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references classrooms(id),
  entry_id uuid not null references pacing_entries(id) on delete cascade,
  planned_for date not null,
  created_by uuid not null references app_users(id),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create unique index if not exists pacing_class_makeups_live on pacing_class_makeups(entry_id) where removed_at is null;

alter table pacing_calendar_changes enable row level security;
alter table pacing_class_makeups enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on pacing_calendar_changes, pacing_class_makeups from anon, authenticated';
  end if;
end $$;
