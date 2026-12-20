-- Preserve every teacher revision separately from immutable published session snapshots.
create table bell_guidance_revisions (
  id bigint generated always as identity primary key,
  session_id uuid not null references bell_sessions(id) on delete cascade,
  expected_answer text not null default '' check (char_length(expected_answer) <= 6000),
  grading_guidance text not null default '' check (char_length(grading_guidance) <= 6000),
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index bell_guidance_revisions_session on bell_guidance_revisions(session_id,id desc);
alter table bell_guidance_revisions enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then revoke all on bell_guidance_revisions from anon,authenticated; end if; end $$;
