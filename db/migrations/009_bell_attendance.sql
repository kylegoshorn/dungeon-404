-- Teacher reconciliation aid only. No official attendance or grade integration.
create table bell_attendance (
 session_id uuid not null,student_id uuid not null,
 status text not null check(status in ('unconfirmed','present','absent','late arrival')),
 note text not null default '',updated_by uuid not null references app_users(id),updated_at timestamptz not null default clock_timestamp(),
 primary key(session_id,student_id),foreign key(session_id,student_id) references bell_roster(session_id,student_id)
);
create table bell_checkins (
 session_id uuid not null,student_id uuid not null,reason text not null check(reason in ('still working','forgot to submit','just arrived','technical problem','need help')),
 created_at timestamptz not null default clock_timestamp(),primary key(session_id,student_id),
 foreign key(session_id,student_id) references bell_roster(session_id,student_id)
);
create table bell_makeups (
 id uuid primary key default gen_random_uuid(),session_id uuid not null,student_id uuid not null,
 opens_at timestamptz not null,deadline timestamptz not null,closes_at timestamptz not null,
 reason text not null,created_by uuid not null references app_users(id),created_at timestamptz not null default clock_timestamp(),
 foreign key(session_id,student_id) references bell_roster(session_id,student_id),check(opens_at<deadline and deadline<=closes_at)
);
alter table bell_roster add column technical_problem boolean not null default false;
alter table bell_roster add column makeup_id uuid references bell_makeups(id);
alter table bell_sessions add column recap_finalized_at timestamptz;
alter table bell_attendance enable row level security;
alter table bell_checkins enable row level security;
alter table bell_makeups enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then revoke all on bell_attendance,bell_checkins,bell_makeups from anon,authenticated; end if; end $$;
