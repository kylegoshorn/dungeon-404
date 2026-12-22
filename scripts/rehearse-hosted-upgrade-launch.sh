#!/usr/bin/env bash
# Dungeon 404 · end-to-end rehearsal of `scripts/hosted-upgrade-launch.sh` (migrations 100, 101, 102) against
# THROWAWAY LOCAL PostgreSQL. The stand-in is production-shaped:
#   - built like the hosted demo database was (13 files, fictional seed, fictional classroom history written with the
#     app code of that time, then 011–014);
#   - then brought to the 22-file release-candidate state.
# It then checks:
#   - the guard's refusals;
#   - prepare / migrate, with every existing row unchanged;
#   - repeat execution;
#   - rollback (db/ops/rollback-100-102.sql) and forward recovery (re-applying after a rollback).
# Never touches hosted.
#
#   bash scripts/rehearse-hosted-upgrade-launch.sh
#
# Run as a normal (non-root) user with PostgreSQL 17 tools and Node 22 on PATH, after `npm ci`.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${D404_STANDIN_PORT:-55637}
T=$(mktemp -d /tmp/d404-launch-upgrade.XXXX)
export D404_BACKUP_DIR="$T/backups" D404_RESTORE_PORT=$((PORT + 1))
ADMIN="postgresql://postgres@127.0.0.1:$PORT/postgres"
export D404_TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:$PORT/standin"
PASS=0; FAIL=0
cleanup() { pg_ctl -D "$T/cluster" -m fast -w stop >/dev/null 2>&1 || true; rm -rf "$T"; }
trap cleanup EXIT
check() {   # $1 name, $2 expected exit (0|fail), $3 text the output must contain, rest: command
  local name=$1 want=$2 needle=$3; shift 3
  local out rc=0; out=$("$@" 2>&1 </dev/null) || rc=$?
  if { [ "$want" = 0 ] && [ $rc = 0 ]; } || { [ "$want" = fail ] && [ $rc != 0 ]; }; then
    if printf '%s' "$out" | grep -qF -- "$needle"; then PASS=$((PASS+1)); printf '  PASS  %s\n' "$name"; return; fi
  fi
  FAIL=$((FAIL+1)); printf '  FAIL  %s (exit %s)\n%s\n' "$name" "$rc" "$(printf '%s' "$out" | tail -15 | sed 's/^/        /')"
}
sql() { psql "${2:-$D404_TEST_DATABASE_URL}" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
printf 'sleep 1.1; exec bash "%s/scripts/hosted-upgrade-launch.sh" "$@"\n' "$ROOT" > "$T/up.sh"; UP="bash $T/up.sh"
fp() { (eval "$(sed -n '/^NEW_TABLES=/p;/^FP_ROW=/p;/^q()/p;/^die()/p;/^fingerprint() {/,/^}/p' "$ROOT/scripts/hosted-upgrade-launch.sh")"; fingerprint "$1"); }
on() { printf 'postgresql://postgres@127.0.0.1:%s/%s' "$PORT" "$1"; }
runner() { (cd "$ROOT" && DATABASE_URL="$1" AUTO_MIGRATE=false npm run -s db:migrate 2>/dev/null | grep '^Applied migrations:'); }

echo "== production-shaped stand-in: local PostgreSQL $(pg_ctl --version | grep -oE '[0-9]+' | head -1) on 127.0.0.1:$PORT =="
initdb -D "$T/cluster" -U postgres -A trust >/dev/null
pg_ctl -D "$T/cluster" -o "-p $PORT -k $T -c listen_addresses=127.0.0.1" -l "$T/cluster.log" -w start >/dev/null
psql "$ADMIN" -X -q -c "create database base22" -c "create role anon nologin" -c "create role authenticated nologin" >/dev/null
mkdir "$T/m13" "$T/m17" "$T/m22"
for f in "$ROOT"/db/migrations/*.sql; do
  b=$(basename "$f")
  case "$b" in 100_*|101_*|102_*) ;;
    015_*|016_*|080_*|090_*|091_*) cp "$f" "$T/m22/";;
    011_*|012_*|013_*|014_*) cp "$f" "$T/m17/"; cp "$f" "$T/m22/";;
    *) cp "$f" "$T/m13/"; cp "$f" "$T/m17/"; cp "$f" "$T/m22/";;
  esac
done
cat > "$T/standin.ts" <<TS
import { openDb, migrate } from '$ROOT/src/lib/db.ts'
const db = await openDb({ url: process.argv[3] })
const step = process.argv[2]
if (step === 'phase23') console.log('17-file state, applied:', (await migrate(db, '$T/m17')).length)
else console.log('release-candidate upgrade, applied:', (await migrate(db, '$T/m22')).length)
await db.close()
TS
B=$(on base22)
mkdir "$T/b38c650"; git -c safe.directory='*' -C "$ROOT" archive b38c650 src scripts db package.json | tar -x -C "$T/b38c650"
ln -s "$ROOT/node_modules" "$T/b38c650/node_modules"
cat > "$T/seed13.ts" <<TS
const { openDb, migrate } = await import('$T/b38c650/src/lib/db.ts')
const { seedAll } = await import('$T/b38c650/src/lib/seed.ts')
const db = await openDb({ url: process.argv[2] })
console.log('13 migrations:', (await migrate(db, '$T/m13')).length); await db.tx((q: any) => seedAll(q)); await db.close()
TS
# The 13-file state and its fictional seed are written by the code of that time (b38c650), as on hosted.
(cd "$T/b38c650" && node --experimental-strip-types "$T/seed13.ts" "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
check "fictional classroom history written at the Phase 1 state, as on hosted (Bell Work, grades, attendance, XP, transfer)" 0 "Fictional classroom fixture:" env FIXTURE_DATABASE_URL="$B" node --experimental-strip-types "$T/b38c650/scripts/activation-fixture.ts"
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" phase23 "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
psql "$B" -X -q -c "alter table schema_migrations enable row level security" -c "revoke all on all tables in schema public from anon, authenticated" >/dev/null
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" rc "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
check "stand-in holds exactly the 22 release-candidate files" 0 "22" sql "select count(*) from schema_migrations" "$B"
check "stand-in has fictional enrollment history (transfer) for the widened check" 0 "t" sql "select count(*) > 0 from enrollment_history" "$B"
[ "$FAIL" = 0 ] || { echo "Stand-in setup failed; stopping."; exit 1; }
for d in standin at17 manual realacct rollback; do psql "$ADMIN" -X -q -c "create database $d template base22" >/dev/null; done

echo "== fail-closed before connecting (checkout checks) =="
check "non-local test URL refused" fail "must point at localhost" env D404_TEST_DATABASE_URL=postgresql://postgres@db.example.com:5432/x $UP prepare
fake() { rm -rf "$T/fake"; mkdir -p "$T/fake/scripts" "$T/fake/db"; cp "$ROOT/scripts/hosted-upgrade-launch.sh" "$T/fake/scripts/"; cp -R "$ROOT/db/migrations" "$ROOT/db/ops" "$T/fake/db/"; ln -s "$ROOT/node_modules" "$T/fake/node_modules"; }
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/102_cookbook.sql"
check "edited launch migration refused (hash)" fail "102_cookbook.sql hash" bash "$T/fake/scripts/hosted-upgrade-launch.sh" prepare
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/091_ascension_row_security.sql"
check "edited already-applied migration refused (hash)" fail "091_ascension_row_security.sql hash" bash "$T/fake/scripts/hosted-upgrade-launch.sh" prepare
fake; echo "select 1;" > "$T/fake/db/migrations/103_unreviewed.sql"
check "unapproved extra migration file refused" fail "unapproved migration file(s) present: 103_unreviewed.sql" bash "$T/fake/scripts/hosted-upgrade-launch.sh" prepare
fake; rm "$T/fake/db/migrations/101_academic_calendar.sql"
check "missing launch migration refused" fail "101_academic_calendar.sql is missing" bash "$T/fake/scripts/hosted-upgrade-launch.sh" prepare

echo "== fail-closed on unexpected hosted history =="
sql "delete from schema_migrations where name in ('015_bell_guidance_history.sql','016_non_bell_attendance.sql','080_student_pin_policy.sql','090_ascension_progression.sql','091_ascension_row_security.sql')" "$(on at17)"
check "17-file history refused with the step-1 instruction" fail "still at the 17-file baseline" env D404_TEST_DATABASE_URL="$(on at17)" $UP prepare
psql "$(on manual)" -X -q -c "create table cookbook_notes(id uuid primary key)" -c "alter table cookbook_notes enable row level security" >/dev/null
check "unrecorded manual object refused" fail "without a recorded migration" env D404_TEST_DATABASE_URL="$(on manual)" $UP prepare
sql "update app_users set is_demo = false where id = (select id from app_users where role = 'student' order by id limit 1)" "$(on realacct)"
check "non-demo account refused" fail "non-demo account(s) found" env D404_TEST_DATABASE_URL="$(on realacct)" $UP prepare
check "refusals changed nothing (still 22 recorded, no new tables)" 0 "22|0" sql "select (select count(*) from schema_migrations) || '|' || (select count(*) from pg_tables where tablename like 'cookbook_%' or tablename like 'academic_%' or tablename like '%registration%')" "$(on realacct)"

echo "== launch upgrade from the 22-file state =="
check "migrate refused without a prepare" fail "no successful 'prepare' run" $UP migrate
check "prepare (checks, backup, restore match, rehearsal incl. repeat run)" 0 "PREPARE PASSED" $UP prepare
R=$(ls -1d "$D404_BACKUP_DIR"/run-* | tail -1)
check "rehearsal applied exactly the three files" 0 "rehearsal: applied exactly 100, 101, 102; none of the 22 earlier migrations ran again" cat "$R/report.txt"
check "rehearsal: repeat run applied nothing" 0 "rehearsal: repeat run applies nothing" cat "$R/report.txt"
check "prepare left the stand-in untouched" 0 "22" sql "select count(*) from schema_migrations"
sql "update bell_responses set response = response || '.' where id = (select id from bell_responses order by id limit 1)"
check "migrate refused after a content-only edit" fail "hosted data changed since the verified backup" $UP migrate
sql "update bell_responses set response = left(response, length(response) - 1) where id = (select id from bell_responses order by id limit 1)"
H0=$(fp "$D404_TEST_DATABASE_URL")
A0=$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations")
check "prepare again" 0 "PREPARE PASSED" $UP prepare
check "migrate (applies 100, 101, 102 and verifies)" 0 "LAUNCH MIGRATION APPLIED AND VERIFIED (25 migrations)" $UP migrate
check "every existing table identical after the upgrade (contents, row by row)" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$H0" "$(fp "$D404_TEST_DATABASE_URL")"
check "the 22 earlier rows of schema_migrations untouched (not run again)" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$A0" "$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations where name < '100'")"
check "repeat execution: the app runner applies nothing more" 0 "(none pending)" runner "$D404_TEST_DATABASE_URL"
check "repeat execution: the migration SQL itself is safe to run again where it is written idempotently (101, 102)" 0 "ok" bash -c "psql '$D404_TEST_DATABASE_URL' -X -q -v ON_ERROR_STOP=1 -f '$ROOT/db/migrations/101_academic_calendar.sql' -f '$ROOT/db/migrations/102_cookbook.sql' >/dev/null && echo ok"
check "a registration enrollment reason is now accepted" 0 "registration" sql "begin; insert into enrollment_history(student_id, classroom_id, reason, ended_at) select user_id, classroom_id, 'registration', now() from students limit 1 returning reason; rollback;"
check "migrate refused on a used prepare" fail "already used" $UP migrate
check "prepare refused once upgraded (history is no longer the 22-file state)" fail "expected exactly the 22 release-candidate files" $UP prepare

echo "== rollback and forward recovery (on a separate copy) =="
RB=$(on rollback)
RB0=$(fp "$RB")
check "launch migrations applied to the rollback copy" 0 "100_student_registration.sql" runner "$RB"
sql "insert into academic_semesters(owner_id, name, starts_on, ends_on) select id, 'Fictional semester', '2027-01-05', '2027-05-28' from app_users where username = 'demo.teacher'" "$RB" || true
check "rollback refused while the new tables hold data (no silent loss)" fail "launch tables hold data" psql "$RB" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-100-102.sql"
sql "delete from academic_semesters" "$RB"
check "rollback of empty new tables succeeds" 0 "ROLLBACK 100-102 DONE" psql "$RB" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-100-102.sql"
check "after rollback: 22 migrations, no new tables, every original row identical" 0 "22|0|same" bash -c 'printf "%s|%s|" "$(psql "$1" -X -At -c "select count(*) from schema_migrations")" "$(psql "$1" -X -At -c "select count(*) from pg_tables where tablename in ($2)")"; [ "$3" = "$4" ] && echo same' _ "$RB" "$(sed -n 's/^NEW_TABLES="\(.*\)"/\1/p' "$ROOT/scripts/hosted-upgrade-launch.sh")" "$RB0" "$(fp "$RB")"
check "forward recovery: the runner re-applies exactly 100, 101, 102" 0 "100_student_registration.sql, 101_academic_calendar.sql, 102_cookbook.sql" runner "$RB"
check "forward recovery: 25 migrations, originals still identical" 0 "25|same" bash -c 'printf "%s|" "$(psql "$1" -X -At -c "select count(*) from schema_migrations")"; [ "$2" = "$3" ] && echo same' _ "$RB" "$RB0" "$(fp "$RB")"

echo ""; echo "== report of the final migrate (as the teacher would see it) =="
R2=$(ls -1d "$D404_BACKUP_DIR"/run-* | tail -1); grep -E '✔|Applied|APPLIED' "$R2/report.txt" | tail -16 | sed 's/^/  /' || true
echo ""; echo "Launch upgrade (100–102) rehearsal: $PASS passed, $FAIL failed."
[ "$FAIL" = 0 ]
