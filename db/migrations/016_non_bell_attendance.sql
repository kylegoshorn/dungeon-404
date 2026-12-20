-- Attendance for an authorized period with no written Bell Work (sixth grade).
-- This does not create a Bell Work session or change official school attendance.
create table classroom_non_bell_attendance (
 classroom_id uuid not null references classrooms(id), instructional_date date not null,
 student_id uuid not null references students(user_id),
 status text not null check(status in ('unconfirmed','present','absent','late arrival')),
 note text not null default '', updated_by uuid not null references app_users(id),
 updated_at timestamptz not null default clock_timestamp(),
 primary key(classroom_id,instructional_date,student_id)
);
alter table classroom_non_bell_attendance enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then revoke all on classroom_non_bell_attendance from anon,authenticated; end if; end $$;
