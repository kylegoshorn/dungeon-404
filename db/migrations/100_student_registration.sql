-- Classroom experience sprint · Phase A: student self-registration ("Create Your Crawler").
-- Additive only. Depends on 001 (classrooms, app_users), 060 (enrollment_history) and 080 (six-digit PINs).
--
-- * classroom_registration: one row per classroom. Registration is LOCKED by default (no row, or is_open = false).
--   The join code is shown to the class on the projector and as a QR code, so it is stored in plain text; it only
--   lets a student REQUEST a place while the teacher has registration open. Regenerating replaces it (the old code
--   stops working immediately) and bumps code_version.
-- * student_registrations: pending requests. A pending student has NO account and NO session: an account is created
--   only when the teacher approves. Only first name + last initial are stored (never a surname, lunch code, school ID
--   or e-mail). The PIN is stored only as a scrypt hash while pending and is cleared on any decision.
-- Rows that do not become students are removed by the application after their retention window (see
-- src/lib/enrollment/registration.ts: pruneRegistrations). Nothing here is exposed through the Data API.

create table classroom_registration (
  classroom_id uuid primary key references classrooms(id) on delete cascade,
  join_code text not null unique check (join_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  code_version integer not null default 1 check (code_version > 0),
  is_open boolean not null default false,
  open_until timestamptz,
  changed_by uuid references app_users(id) on delete set null,
  changed_at timestamptz not null default now()
);

create table student_registrations (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references classrooms(id) on delete cascade,
  code_version integer not null,
  first_name text not null check (char_length(first_name) between 1 and 40),
  last_initial text not null check (char_length(last_initial) = 1),
  pin_hash text check (pin_hash is null or pin_hash like 'scrypt$%'),
  -- The chosen PIN matches a same-name student (sign-in could not tell them apart) or the same-name group is too
  -- large for name sign-in. Approval is refused until the student registers again with another PIN.
  pin_conflict boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','rejected','expired')),
  ticket_hash text not null unique check (ticket_hash ~ '^[0-9a-f]{64}$'),
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references app_users(id) on delete set null,
  -- The account created on approval. Named student_id so student deletion (retention.ts) removes this row too.
  student_id uuid references app_users(id) on delete cascade,
  check ((status = 'pending') = (pin_hash is not null)),
  check ((status = 'approved') = (student_id is not null))
);
create index student_registrations_pending on student_registrations(classroom_id, created_at) where status = 'pending';
create index student_registrations_name on student_registrations(lower(first_name), lower(last_initial)) where status = 'pending';

-- Enrollment history records self-registration as its own reason.
alter table enrollment_history drop constraint if exists enrollment_history_reason_check;
alter table enrollment_history add constraint enrollment_history_reason_check
  check (reason in ('initial','import','returning','transfer','manual','deactivated','registration'));

alter table classroom_registration enable row level security;
alter table student_registrations enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on classroom_registration, student_registrations from anon, authenticated';
  end if;
end $$;
