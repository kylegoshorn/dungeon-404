#!/usr/bin/env bash
# Real native PG17, no vault emulation, no hosted connections. Test the exact transaction emitter.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
for k in $(env | sed -n 's/^\(PG[A-Z0-9_]*\)=.*/\1/p'); do unset "$k"; done
unset DATABASE_URL D404_TEST_DATABASE_URL D404_VAULT D404_VAULT_IMAGE VERCEL
export NEXT_TELEMETRY_DISABLED=1
[ "$(id -u)" != 0 ] || { echo 'Refuse root'; exit 1; }
source scripts/calendar-pg-version.sh
calendar_require_pg17 pg_ctl initdb postgres psql pg_dump pg_restore || { echo 'PG17 required'; exit 1; }
T=$(mktemp -d /tmp/d404-core.XXXXXX)
PORT=${D404_CORE_PORT:-55790}
source scripts/calendar-rehearsal-cleanup.sh
trap 'calendar_cluster_exit "$?" "$T" "$T/pg"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
[[ "$PORT" =~ ^[0-9]+$ ]] || exit 1

initdb -D "$T/pg" -U postgres -A trust --no-locale -E UTF8 >/dev/null
pg_ctl -D "$T/pg" -l "$T/server.log" -o "-h 127.0.0.1 -p $PORT -c unix_socket_directories=" -w start >/dev/null || { cat "$T/server.log"; exit 1; }
BASE="postgresql://postgres@127.0.0.1:$PORT"
export DATABASE_URL="$BASE/postgres"
sql(){ psql "$DATABASE_URL" -XqAt -v ON_ERROR_STOP=1 -c "$1"; }
core(){ node scripts/calendar-operation.mjs "$@"; }
up(){ D404_TEST_DATABASE_URL="$DATABASE_URL" D404_VAULT="$T/never-a-vault" bash scripts/hosted-upgrade-calendar.sh "$@"; }
pass=0; fail=0
check(){ local title=$1 want=$2 needle=$3; shift 3; local rc=0 out; out=$("$@" 2>&1)||rc=$?; if { { [ "$want" = pass ] && [ "$rc" = 0 ]; } || { [ "$want" = fail ] && [ "$rc" != 0 ]; }; } && [[ "$out" == *"$needle"* ]]; then echo "PASS $title"; pass=$((pass+1)); else echo "FAIL $title ($rc): $out"; fail=$((fail+1)); fi; }
sql 'create role anon nologin; create role authenticated nologin; create role rogue nologin'
sql 'create table schema_migrations(name text primary key, applied_at timestamptz not null default now()); alter table schema_migrations enable row level security'
files=(db/migrations/*.sql)
apply_raw(){ local from=$1 to=$2 i f; for ((i=from;i<to;i++)); do f=${files[i]}; psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$f" >/dev/null; sql "insert into schema_migrations(name) values ('$(basename "$f")')"; done; }
apply_raw 0 22
sql "comment on table settings is 'dungeon404:production-fictional'; insert into app_users(role,username,display_name,is_demo) values ('admin','fictional.admin','Fictional Admin',false),('teacher','fictional.teacher','Fictional Teacher',false)"
check 'corrected pristine preflight' pass 'PREFLIGHT PASSED' up production-preflight
# Original failure reproductions are separate, never added to corrected regression counts.
ORIG="$T/original"; mkdir -p "$ORIG/scripts"
if [ -n "${D404_ORIGINAL_UPGRADE_SCRIPT:-}" ]; then cp "$D404_ORIGINAL_UPGRADE_SCRIPT" "$ORIG/scripts/hosted-upgrade-calendar.sh"
elif git rev-parse --verify e1a02b036ea7a426b1225a532b7efaec8dc8b82e >/dev/null 2>&1; then git show e1a02b036ea7a426b1225a532b7efaec8dc8b82e:scripts/hosted-upgrade-calendar.sh > "$ORIG/scripts/hosted-upgrade-calendar.sh"; fi
if [ -s "$ORIG/scripts/hosted-upgrade-calendar.sh" ]; then
  for x in db src node_modules package.json; do ln -s "$PWD/$x" "$ORIG/$x"; done
  cp scripts/d404-backup.sh scripts/student-records.ts "$ORIG/scripts/"
fi
original(){ D404_TEST_DATABASE_URL="$DATABASE_URL" bash "$ORIG/scripts/hosted-upgrade-calendar.sh" "$1"; }
old_false_accept(){ local label=$1 command=$2 alter=$3 undo=$4 rc=0; [ -s "$ORIG/scripts/hosted-upgrade-calendar.sh" ] || return 0
  sql "$alter"; original "$command" > "$T/old.log" 2>&1 || rc=$?; sql "$undo"
  echo "ORIGINAL REPRODUCTION $label exit=$rc (expected historical defect: 0)"
  if [ "$rc" != 0 ]; then cat "$T/old.log"; return 1; fi
}
old_false_accept ledger-RLS production-preflight 'alter table schema_migrations disable row level security' 'alter table schema_migrations enable row level security'
old_false_accept security-definer production-preflight "create function public.rogue_fn() returns integer language sql security definer as 'select 1'" 'drop function public.rogue_fn()'
mutate(){ local name=$1 alter=$2 undo=$3; sql "$alter"; check "$name" fail 'exact catalog mismatch' core diagnostic production; sql "$undo"; }
mutate 'ledger RLS disabled' 'alter table schema_migrations disable row level security' 'alter table schema_migrations enable row level security'
mutate 'extra SECURITY DEFINER function' "create function public.rogue_fn() returns integer language sql security definer as 'select 1'" 'drop function public.rogue_fn()'
mutate 'PUBLIC table grant' 'grant select on app_users to public' 'revoke select on app_users from public'
mutate 'PUBLIC sequence grant' 'grant usage on student_code_seq to public' 'revoke usage on student_code_seq from public'
mutate 'column default drift' "alter table app_users alter column active set default false" "alter table app_users alter column active set default true"
mutate 'unapproved table owner' 'alter table app_users owner to rogue' 'alter table app_users owner to postgres'
mutate 'unexpected RLS policy' 'create policy rogue on app_users using (true)' 'drop policy rogue on app_users'
mutate 'unknown schema' 'create schema rogue' 'drop schema rogue'
mutate 'owner role membership' 'grant postgres to rogue' 'revoke postgres from rogue'
mutate 'extra table' 'create table public.rogue_tbl(x int)' 'drop table public.rogue_tbl'
check 'no final verify without genuine prepare receipt' fail 'vault' up production-verify
core snapshot 22 production > "$T/pre.json"
D404_OPERATION_FILE="$T/op.json" core operation "$T/pre.json" 22 production fictional-test local-test
core sql "$T/pre.json" "$T/op.json" > "$T/tx.sql"
# Test archive encryption and decryption in disposable folder, explicitly NOT a mounted encrypted vault.
pg_dump "$DATABASE_URL" -Fc --schema=public --no-owner --no-privileges -f "$T/fixture.dump"
openssl rand -base64 32 > "$T/pass"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$T/fixture.dump" -out "$T/fixture.enc" -pass file:"$T/pass"
openssl dgst -sha256 "$T/fixture.enc" > "$T/enc.sha"
check 'encrypted archive not a readable PG dump' fail 'valid archive' pg_restore -l "$T/fixture.enc"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$T/fixture.enc" -out "$T/decrypted.dump" -pass file:"$T/pass"
check 'encrypted archive round trip bytes' pass '' cmp "$T/fixture.dump" "$T/decrypted.dump"
check 'encrypted archive checksum stable' pass '' bash -c 'openssl dgst -sha256 "$1" | cmp - "$2"' _ "$T/fixture.enc" "$T/enc.sha"
cp "$T/fixture.enc" "$T/damaged.enc"; printf X | dd of="$T/damaged.enc" bs=1 seek=100 count=1 conv=notrunc 2>/dev/null
check 'changed ciphertext checksum rejected' fail '' bash -c '[ "$(openssl dgst -sha256 -r "$1" | cut -d" " -f1)" = "$(openssl dgst -sha256 -r "$2" | cut -d" " -f1)" ]' _ "$T/fixture.enc" "$T/damaged.enc"
sql 'create database restored template template0'
psql "$BASE/restored" -Xq -c 'drop schema public'
pg_restore --exit-on-error --no-owner --no-privileges -d "$BASE/restored" "$T/decrypted.dump"
psql "$BASE/restored" -Xq -c 'alter schema public owner to pg_database_owner; grant usage on schema public to public'
DATABASE_URL="$BASE/restored" core snapshot 22 production > "$T/restored.json"
check 'real restored exact catalog ledger row and sequence state' pass '' core compare "$T/pre.json" "$T/restored.json"
# Exact stale-state assertion after confirmation; do not run any actual wrapper writes without vault.
sql "update app_users set display_name='Fictional Changed' where role='teacher'"
check 'stale prepared state refused atomically' fail 'locked pre-state differs' psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$T/tx.sql"
sql "update app_users set display_name='Fictional Teacher' where role='teacher'"
old_stamp=$(sql "select applied_at from schema_migrations where name='001_dungeon_core.sql'")
sql "update schema_migrations set applied_at=applied_at+interval '1 second' where name='001_dungeon_core.sql'"
check 'edited applied ledger timestamp refused atomically' fail 'locked pre-state differs' psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$T/tx.sql"
sql "update schema_migrations set applied_at='$old_stamp'::timestamptz where name='001_dungeon_core.sql'"
check 'stale refusal leaves exact pre-state' pass 'NOT_COMMITTED' core reconcile "$T/pre.json" "$T/op.json"
# Separate connections hold conflicting actual locks, to prove maintenance gate.
PGAPPNAME=d404_external_lock psql "$DATABASE_URL" -Xq -c 'begin; select pg_advisory_xact_lock(404001); select pg_sleep(30); commit' > "$T/hold" 2>&1 & hold=$!
for _ in $(seq 1 100); do [ "$(sql "select count(*) from pg_locks l join pg_stat_activity a using(pid) where a.application_name='d404_external_lock' and l.locktype='advisory' and granted")" = 1 ] && break; sleep .05; done
check 'reconciliation refuses while an operator holds migration lock' fail 'migration still active' core reconcile "$T/pre.json" "$T/op.json"
check 'concurrent migration operator refused' fail 'another migration/operator is active' psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$T/tx.sql"
sql "select pg_terminate_backend(pid) from pg_stat_activity where application_name='d404_external_lock'" >/dev/null; wait "$hold" || true
PGAPPNAME=d404_external_writer psql "$DATABASE_URL" -Xq -c 'begin; lock app_users in row exclusive mode; select pg_sleep(30); commit' > "$T/hold" 2>&1 & hold=$!
for _ in $(seq 1 100); do [ "$(sql "select count(*) from pg_locks l join pg_stat_activity a using(pid) where a.application_name='d404_external_writer' and l.relation='app_users'::regclass and granted")" = 1 ] && break; sleep .05; done
check 'live writer lock refused' fail 'could not obtain lock' psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$T/tx.sql"
sql "select pg_terminate_backend(pid) from pg_stat_activity where application_name='d404_external_writer'" >/dev/null; wait "$hold" || true
# Interrupt real backend before and after COMMIT (no mocks). Use exact SQL, delaying only at boundary.
sed 's/^commit;$/select pg_sleep(30); commit;/' "$T/tx.sql" > "$T/before.sql"
PGAPPNAME=d404_before psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$T/before.sql" > "$T/before.log" 2>&1 & hold=$!
for _ in $(seq 1 200); do [ "$(sql "select count(*) from pg_stat_activity where application_name='d404_before' and wait_event='PgSleep'")" = 1 ] && break; sleep .05; done
if [ "$(sql "select count(*) from pg_stat_activity where application_name='d404_before' and wait_event='PgSleep'")" != 1 ]; then cat "$T/before.log"; exit 1; fi
sql "select pg_terminate_backend(pid) from pg_stat_activity where application_name='d404_before'" >/dev/null; wait "$hold" || true
check 'actual interruption before COMMIT' pass 'NOT_COMMITTED' core reconcile "$T/pre.json" "$T/op.json"
# New operation for the next attempt.
D404_OPERATION_FILE="$T/op2.json" core operation "$T/pre.json" 22 production fictional-test local-test
core sql "$T/pre.json" "$T/op2.json" > "$T/tx2.sql"
{ cat "$T/tx2.sql"; echo 'select pg_sleep(30);'; } > "$T/after.sql"
PGAPPNAME=d404_after psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$T/after.sql" > "$T/after.log" 2>&1 & hold=$!
for _ in $(seq 1 200); do [ "$(sql "select count(*) from pg_stat_activity where application_name='d404_after' and wait_event='PgSleep'")" = 1 ] && break; sleep .05; done
if [ "$(sql "select count(*) from pg_stat_activity where application_name='d404_after' and wait_event='PgSleep'")" != 1 ]; then cat "$T/after.log"; exit 1; fi
sql "select pg_terminate_backend(pid) from pg_stat_activity where application_name='d404_after'" >/dev/null; wait "$hold" || true
check 'actual interruption after COMMIT exact operation recognized' pass 'COMMITTED' core reconcile "$T/pre.json" "$T/op2.json"
check 'different operation identity cannot claim committed state' pass 'UNKNOWN' core reconcile "$T/pre.json" "$T/op.json"
check 'repeat exact transaction refused' fail 'locked pre-state differs' psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$T/tx2.sql"
check 'post-state diagnostic' pass 'NOT operational approval' core diagnostic production
old_false_accept missing-index production-verify 'drop index bell_day_closures_live' 'create unique index bell_day_closures_live on bell_day_closures(classroom_id,day) where reopened_at is null and superseded_at is null'
old_false_accept wrong-type production-verify 'alter table pacing_class_makeups alter column prepared_at type text' 'alter table pacing_class_makeups alter column prepared_at type timestamptz using prepared_at::timestamptz'
old_false_accept unapproved-owner production-verify 'alter table bell_day_closures owner to rogue' 'alter table bell_day_closures owner to postgres'
old_false_accept public-ACL production-verify 'grant select on bell_day_closures to public' 'revoke select on bell_day_closures from public'
old_false_accept inactive-staff production-verify "update app_users set active=false where role in ('admin','teacher')" "update app_users set active=true where role in ('admin','teacher')"
old_false_accept no-receipt production-verify 'select 1' 'select 1'
mutate 'live closure unique index missing' 'drop index bell_day_closures_live' 'create unique index bell_day_closures_live on bell_day_closures(classroom_id,day) where reopened_at is null and superseded_at is null'
mutate 'prepared_at wrong type' 'alter table pacing_class_makeups alter column prepared_at type text' 'alter table pacing_class_makeups alter column prepared_at type timestamptz using prepared_at::timestamptz'
sql "update app_users set active=false where role in ('admin','teacher')"
check 'inactive required staff refused' fail 'active staff' core diagnostic production
sql "update app_users set active=true where role in ('admin','teacher')"
check 'empty candidate state rollback observation' pass 'Empty calendar tables only' up rollback-check
sql "insert into academic_school_years(owner_id,start_year) select id,2026 from app_users where role='teacher'"
check 'populated calendar prohibits fallback' fail 'Do NOT deploy or operate the frozen fallback' up rollback-check
# 25-file start: separate restored DB, apply frozen 100-102 and use calendar data.
export DATABASE_URL="$BASE/restored"; apply_raw 22 25
sql "insert into academic_semesters(owner_id,name,starts_on,ends_on) select id,'Fictional semester','2027-01-05','2027-05-28' from app_users where role='teacher'"
core snapshot 25 production > "$T/pre25.json"
D404_OPERATION_FILE="$T/op25.json" core operation "$T/pre25.json" 25 production fictional-test local-test
core sql "$T/pre25.json" "$T/op25.json" > "$T/tx25.sql"
check '25 to 28 actual locked atomic migration' pass '' psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$T/tx25.sql"
check '25 to 28 exact committed state, used semester preserved' pass COMMITTED core reconcile "$T/pre25.json" "$T/op25.json"
echo "Native core: $pass passed, $fail failed. Mounted encrypted-vault workflow NOT EXECUTED."
[ "$fail" = 0 ]
