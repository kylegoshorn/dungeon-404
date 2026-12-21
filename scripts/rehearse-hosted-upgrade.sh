#!/usr/bin/env bash
# Dungeon 404 · end-to-end rehearsal of `scripts/hosted-upgrade.sh` (release candidate: 015, 016, 080, 090, 091)
# against THROWAWAY LOCAL PostgreSQL. A stand-in database is built in the exact 17-migration state found on the
# hosted demo database on 21 Dec 2026 (001–014, 050, 060, 070), with the fictional demo seed and fictional
# classroom history. Never touches hosted.
#
#   bash scripts/rehearse-hosted-upgrade.sh
#
# Run as a normal (non-root) user with PostgreSQL 17 tools and Node 22 on PATH, after `npm ci`.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${D404_STANDIN_PORT:-55537}
T=$(mktemp -d /tmp/d404-rc-upgrade.XXXX)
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
sql() { psql "$D404_TEST_DATABASE_URL" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
U="bash $ROOT/scripts/hosted-upgrade.sh"
# Run folders are named by the second, so each run waits a moment and gets its own folder.
printf 'sleep 1.1; exec bash "%s/scripts/hosted-upgrade.sh" "$@"\n' "$ROOT" > "$T/up.sh"; UP="bash $T/up.sh"

# The script's own content fingerprint, for an independent before/after comparison.
fp() { (eval "$(sed -n '/^NEW_TABLES=/p;/^FP_ROW=/p;/^q()/p;/^die()/p;/^fingerprint() {/,/^}/p' "$ROOT/scripts/hosted-upgrade.sh")"; fingerprint "$1"); }
on() { printf 'postgresql://postgres@127.0.0.1:%s/%s' "$PORT" "$1"; }

echo "== stand-in for the hosted demo database: local PostgreSQL $(pg_ctl --version | grep -oE '[0-9]+' | head -1) on 127.0.0.1:$PORT =="
initdb -D "$T/cluster" -U postgres -A trust >/dev/null
pg_ctl -D "$T/cluster" -o "-p $PORT -k $T -c listen_addresses=127.0.0.1" -l "$T/cluster.log" -w start >/dev/null
psql "$ADMIN" -X -q -c "create database base17" -c "create role anon nologin" -c "create role authenticated nologin" >/dev/null
mkdir "$T/m13" "$T/m17"
for f in "$ROOT"/db/migrations/*.sql; do
  b=$(basename "$f")
  case "$b" in 015_*|016_*|080_*|090_*|091_*) ;;
    011_*|012_*|013_*|014_*) cp "$f" "$T/m17/";;
    *) cp "$f" "$T/m13/"; cp "$f" "$T/m17/";;
  esac
done
cat > "$T/standin.ts" <<TS
import { openDb, migrate } from '$ROOT/src/lib/db.ts'
import { seedAll } from '$ROOT/src/lib/seed.ts'
const db = await openDb({ url: process.argv[3] })
if (process.argv[2] === 'phase1') { console.log('Phase 1 migrations:', (await migrate(db, '$T/m13')).length); await db.tx(q => seedAll(q)) }
else console.log('Phase 2 + Phase 3 migrations:', (await migrate(db, '$T/m17')).length)
await db.close()
TS
B=$(on base17)
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" phase1 "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
# Fictional classroom history is written by the app code of the Phase 3 commit (b38c650), whose fixture expects the
# Phase 1 state (as on hosted, where the history predates 011–014); today's code already expects 015 and later. Read-only export: nothing in the checkout changes.
mkdir "$T/b38c650"; git -c safe.directory='*' -C "$ROOT" archive b38c650 src scripts package.json | tar -x -C "$T/b38c650"
ln -s "$ROOT/node_modules" "$T/b38c650/node_modules"
check "fictional classroom history written at the Phase 1 state, as on hosted (Bell Work, grades, attendance, XP, transfer)" 0 "Fictional classroom fixture:" env FIXTURE_DATABASE_URL="$B" node --experimental-strip-types "$T/b38c650/scripts/activation-fixture.ts"
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" phase23 "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
psql "$B" -X -q -c "alter table schema_migrations enable row level security" -c "revoke all on all tables in schema public from anon, authenticated" >/dev/null
check "stand-in holds exactly the 17-file hosted baseline" 0 "17|001_dungeon_core.sql,002_live_checkpoint.sql,003_broadcast_room.sql,004_weekly_xp_import.sql,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,011_curriculum_engine.sql,012_mission_timer.sql,013_student_identity_minimization.sql,014_east_time.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql" psql "$B" -X -At -c "select count(*) || '|' || string_agg(name, ',' order by name) from schema_migrations"
[ "$FAIL" = 0 ] || { echo "Stand-in setup failed; stopping."; exit 1; }
# Copies for the refusal cases, then the main stand-in.
for d in standin phase1only oldnames manual realacct; do psql "$ADMIN" -X -q -c "create database $d template base17" >/dev/null; done

echo "== fail-closed before connecting (checkout checks) =="
check "non-local test URL refused" fail "must point at localhost" env D404_TEST_DATABASE_URL=postgresql://postgres@db.example.com:5432/x $UP prepare
fake() {   # a copy of the scripts and migrations with one change; node_modules linked so only the change matters
  rm -rf "$T/fake"; mkdir -p "$T/fake/scripts" "$T/fake/db"
  cp "$ROOT/scripts/hosted-upgrade.sh" "$T/fake/scripts/"; cp -R "$ROOT/db/migrations" "$T/fake/db/"; cp -R "$ROOT/db/ops" "$T/fake/db/"
  ln -s "$ROOT/node_modules" "$T/fake/node_modules"
}
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/090_ascension_progression.sql"
check "edited approved migration refused (hash)" fail "090_ascension_progression.sql hash" bash "$T/fake/scripts/hosted-upgrade.sh" prepare
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/013_student_identity_minimization.sql"
check "edited already-applied migration refused (hash)" fail "013_student_identity_minimization.sql hash" bash "$T/fake/scripts/hosted-upgrade.sh" prepare
fake; echo "select 1;" > "$T/fake/db/migrations/092_unreviewed.sql"
check "unapproved extra migration file refused" fail "unapproved migration file(s) present: 092_unreviewed.sql" bash "$T/fake/scripts/hosted-upgrade.sh" prepare
fake; rm "$T/fake/db/migrations/091_ascension_row_security.sql"
check "missing approved migration refused" fail "091_ascension_row_security.sql is missing" bash "$T/fake/scripts/hosted-upgrade.sh" prepare
fake; mv "$T/fake/db/migrations/090_ascension_progression.sql" "$T/fake/db/migrations/080_ascension_progression.sql"
check "old colliding Ascension filename refused" fail "is missing" bash "$T/fake/scripts/hosted-upgrade.sh" prepare

echo "== fail-closed on unexpected hosted history =="
P1=$(on phase1only)
psql "$P1" -X -q -c "delete from schema_migrations where name in ('011_curriculum_engine.sql','012_mission_timer.sql','013_student_identity_minimization.sql','014_east_time.sql')" >/dev/null
check "13-file (Phase 1 only) history refused" fail "expected exactly the 17 verified baseline files" env D404_TEST_DATABASE_URL="$P1" $UP prepare
psql "$(on oldnames)" -X -q -c "insert into schema_migrations(name) values ('080_ascension_progression.sql')" >/dev/null
check "recorded old Ascension name refused" fail "pre-integration Ascension names are recorded" env D404_TEST_DATABASE_URL="$(on oldnames)" $UP prepare
psql "$(on manual)" -X -q -c "create table ascension_progress(student_id uuid primary key)" -c "alter table ascension_progress enable row level security" >/dev/null
check "unrecorded manual object refused" fail "without a recorded migration" env D404_TEST_DATABASE_URL="$(on manual)" $UP prepare
psql "$(on realacct)" -X -q -c "update app_users set is_demo = false where id = (select id from app_users where role = 'student' order by id limit 1)" >/dev/null
check "non-demo account refused" fail "non-demo account(s) found" env D404_TEST_DATABASE_URL="$(on realacct)" $UP prepare
check "refusals changed nothing (still 17 recorded)" 0 "17" psql "$(on manual)" -X -At -c "select count(*) from schema_migrations"

echo "== release-candidate upgrade from the 17-file baseline =="
check "migrate refused without a prepare" fail "no successful 'prepare' run" $UP migrate
check "prepare (checks, backup, restore match, rehearsal)" 0 "PREPARE PASSED" $UP prepare
R=$(ls -1d "$D404_BACKUP_DIR"/run-* | tail -1)
check "rehearsal applied exactly the five files" 0 "rehearsal: applied exactly 015, 016, 080, 090, 091; none of the 17 baseline migrations ran again" cat "$R/report.txt"
check "prepare left the stand-in untouched" 0 "17" sql "select count(*) from schema_migrations"
sql "update bell_responses set response = response || '.' where id = (select id from bell_responses order by id limit 1)"
check "migrate refused after a content-only edit" fail "hosted data changed since the verified backup" $UP migrate
sql "update bell_responses set response = left(response, length(response) - 1) where id = (select id from bell_responses order by id limit 1)"
H0=$(fp "$D404_TEST_DATABASE_URL")
A0=$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations")
check "prepare again" 0 "PREPARE PASSED" $UP prepare
check "migrate (applies 015, 016, 080, 090, 091 and verifies)" 0 "MIGRATION APPLIED AND VERIFIED (22 migrations)" $UP migrate
H1=$(fp "$D404_TEST_DATABASE_URL")
A1=$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations where name not in ('015_bell_guidance_history.sql','016_non_bell_attendance.sql','080_student_pin_policy.sql','090_ascension_progression.sql','091_ascension_row_security.sql')")
check "every existing table identical after the upgrade (contents, row by row)" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$H0" "$H1"
check "the 17 baseline rows of schema_migrations untouched (not run again)" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$A0" "$A1"
check "stand-in now holds all 22 files" 0 "22" sql "select count(*) from schema_migrations"
check "no student's PIN was assumed six digits" 0 "0" sql "select count(*) from app_users where pin_six_digit_at is not null"
check "Ascension progress for every student" 0 "t" sql "select (select count(*) from ascension_progress) = (select count(*) from students)"
check "app runner applies nothing more" 0 "(none pending)" bash -c "cd '$ROOT' && DATABASE_URL='$D404_TEST_DATABASE_URL' AUTO_MIGRATE=false npm run -s db:migrate"
check "migrate refused on a used prepare" fail "already used" $UP migrate
check "prepare refused once upgraded (history is no longer the baseline)" fail "expected exactly the 17 verified baseline files" $UP prepare

echo ""; echo "== report of the final migrate (as the teacher would see it) =="
grep -E '✔|Applied|APPLIED' "$R/report.txt" 2>/dev/null | sed 's/^/  /' || true
R2=$(ls -1d "$D404_BACKUP_DIR"/run-* | tail -1); grep -E '✔|Applied|APPLIED' "$R2/report.txt" | tail -14 | sed 's/^/  /' || true
echo ""; echo "Release-candidate hosted upgrade rehearsal: $PASS passed, $FAIL failed."
[ "$FAIL" = 0 ]
