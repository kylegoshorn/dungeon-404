-- P2-H: six-digit student PIN policy metadata. Additive only: no credential, session or student record is changed.
-- pin_six_digit_at: set when the server KNOWS the account's PIN is exactly six digits, never from the hash:
--   * the PIN was generated or validated as six digits by a creation/reset path after this migration, or
--   * the student signed in successfully by typing exactly six digits (the length of the typed value is known then).
-- NULL means legacy or unknown length, which is treated conservatively as "needs replacement" before launch.
-- No plaintext PIN and no PIN length beyond this yes/unknown flag is ever stored.
alter table app_users add column if not exists pin_six_digit_at timestamptz;
create index if not exists app_users_pin_unknown on app_users(id) where role = 'student' and pin_six_digit_at is null;
