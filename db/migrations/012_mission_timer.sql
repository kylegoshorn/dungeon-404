-- Sprint 18 · Mission Timer. Additive; hosted application requires approval (see docs/CURRICULUM_WORKFLOW.md).
-- One classroom timer per class period. Timing is server-stored (ends_at / remaining_ms) so a refresh, a second
-- device or the projector all show the same countdown. Completely separate from Bell Work deadlines.
create table mission_timers (
 classroom_id uuid primary key references classrooms(id) on delete cascade,
 state text not null default 'idle' check (state in ('idle','running','paused')),
 duration_ms integer not null default 0 check (duration_ms between 0 and 10800000),
 ends_at timestamptz,
 remaining_ms integer not null default 0 check (remaining_ms between 0 and 10800000),
 label text not null default '' check (char_length(label) <= 80),
 sound boolean not null default false,
 version integer not null default 0,
 updated_by uuid references app_users(id),
 updated_at timestamptz not null default now(),
 check (state <> 'running' or ends_at is not null)
);
alter table mission_timers enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then
 revoke all on mission_timers from anon,authenticated;
end if; end $$;
