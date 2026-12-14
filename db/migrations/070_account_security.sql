-- Convergence H: account security. Additive only: no existing account, code or session is invalidated.
-- short_code_seen_at: set when a student signs in successfully with a legacy 4–5 digit code, so the
--   teacher can replace it with a 6-digit code on their own schedule (the old code keeps working until then).
-- must_change_password: set by an administrator's audited teacher-account recovery; cleared when the
--   teacher chooses a new password.
alter table app_users add column if not exists short_code_seen_at timestamptz;
alter table app_users add column if not exists must_change_password boolean not null default false;
alter table app_users add column if not exists credential_changed_at timestamptz;
create index if not exists app_users_short_code on app_users(short_code_seen_at) where short_code_seen_at is not null;
