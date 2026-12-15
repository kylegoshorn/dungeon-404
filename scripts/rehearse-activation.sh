#!/usr/bin/env bash
# Dungeon 404 · end-to-end rehearsal of scripts/activate.sh against a THROWAWAY LOCAL PostgreSQL 17 cluster
# that stands in for the hosted demo database (001–004 + the fictional demo seed). Never touches hosted.
#
#   bash scripts/rehearse-activation.sh
#
# Run as a normal (non-root) user with PostgreSQL 17 tools and Node 22 on PATH, from a git checkout that
# contains commits 181190b and 576a381. Everything it creates lives in one temp folder, removed at the end.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${D404_STANDIN_PORT:-55517}
T=$(mktemp -d /tmp/d404-activation.XXXX)
export D404_BACKUP_DIR="$T/backups" D404_WORKTREE_DIR="$T/trees" D404_RESTORE_PORT=$((PORT + 1))
export D404_TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:$PORT/standin"
PASS=0; FAIL=0
cleanup() {
  pg_ctl -D "$T/standin" -m fast -w stop >/dev/null 2>&1 || true
  for w in "$T"/trees/*; do [ -d "$w" ] && git -C "$ROOT" worktree remove --force "$w" >/dev/null 2>&1 || true; done
  git -C "$ROOT" worktree prune >/dev/null 2>&1 || true
  rm -rf "$T"
}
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
A="bash $ROOT/scripts/activate.sh"
# Content fingerprint of the classroom-history tables, using activate.sh's own fingerprint function.
HISTORY="bell_sessions|bell_roster|bell_responses|bell_response_revisions|bell_attendance|bell_evaluations|bell_week_grades|classroom_lessons|lesson_templates|enrollment_history|xp_events|students|app_users"
history() { (eval "$(sed -n '/^PHASE2_TABLES=/p;/^q()/p;/^die()/p;/^fingerprint2() {/,/^}/p' "$ROOT/scripts/activate.sh")"; fingerprint2 "$D404_TEST_DATABASE_URL") | tr ' ' '\n' | grep -E "^($HISTORY)=" | paste -sd' ' -; }

echo "== stand-in 'hosted' database: local PostgreSQL $(pg_ctl --version | grep -oE '[0-9]+' | head -1) on 127.0.0.1:$PORT =="
initdb -D "$T/standin" -U postgres -A trust >/dev/null
pg_ctl -D "$T/standin" -o "-p $PORT -k $T -c listen_addresses=127.0.0.1" -l "$T/standin.log" -w start >/dev/null
psql "postgresql://postgres@127.0.0.1:$PORT/postgres" -X -q -c "create database standin" -c "create role anon nologin" -c "create role authenticated nologin" >/dev/null
(cd "$ROOT" && LEGACY_DATABASE_URL="$D404_TEST_DATABASE_URL" node --experimental-strip-types scripts/legacy-schema-db.ts 004) | sed 's/^/  /'

echo "== before Phase 1 =="
check "status says Phase 1 is next"               0    "NEXT: Phase 1"                  $A status
check "phase2 prepare refused before Phase 1"     fail "Phase 1 (Sprint 17) has not been run yet" $A phase2 prepare
check "phase2 migrate refused without a prepare"  fail "no successful 'phase2 prepare'" $A phase2 migrate

echo "== Phase 1 (Sprint 17, pinned 181190b, its own hosted-upgrade.sh) =="
check "phase1 prepare"                            0    "PREPARE PASSED"                 $A phase1 prepare
check "phase1 ran from commit 181190b"            0    "181190b"                        git -C "$T/trees/sprint17-181190b" log --oneline -1
check "phase1 migrate"                            0    "MIGRATION APPLIED AND VERIFIED" $A phase1 migrate
check "hosted now holds the 13 Sprint 17 files"   0    "13"                             sql "select count(*) from schema_migrations"
check "status says Phase 2 is next"               0    "NEXT: Phase 2"                  $A status
check "phase1 refused once done"                  fail "expected exactly 001–004"        $A phase1 prepare

echo "== fictional classroom history before Phase 2 (published lesson, Bell Work, grades, attendance, XP, transfer) =="
check "fictional classroom fixture"               0    "Fictional classroom fixture:"   env FIXTURE_DATABASE_URL="$D404_TEST_DATABASE_URL" node --experimental-strip-types "$ROOT/scripts/activation-fixture.ts"
[ "$FAIL" = 0 ] || { echo "Fixture failed; stopping."; exit 1; }
H0=$(history); echo "  history tables: $(echo "$H0" | wc -w | tr -d ' '); $(echo "$H0" | tr ' ' '\n' | grep -E '^(bell_responses|bell_response_revisions|bell_evaluations|bell_week_grades|bell_attendance)=' | sed 's/:.*//' | paste -sd' ' -)"

echo "== Phase 2 (Sprint 18, pinned 576a381: 011 + 012) =="
check "phase2 migrate refused without a prepare"  fail "no successful 'phase2 prepare'" $A phase2 migrate
check "phase2 prepare (backup, restore, rehearse, rollback rehearsal)" 0 "PHASE 2 PREPARE PASSED" $A phase2 prepare
check "prepare left hosted untouched"             0    "13"                             sql "select count(*) from schema_migrations"
sql "update bell_responses set response = response || '.' where id = (select id from bell_responses order by id limit 1)"
check "phase2 migrate refused after a content-only Bell Work edit (same row count)" fail "hosted data changed since the verified backup" $A phase2 migrate
sql "update bell_responses set response = left(response, length(response) - 1) where id = (select id from bell_responses order by id limit 1)"
sql "update students set xp = xp + 1 where user_id = (select user_id from students order by user_id limit 1)"
check "phase2 migrate refused after data changed" fail "hosted data changed since the verified backup" $A phase2 migrate
H0=$(history)   # snapshot again: the check above deliberately changed one student's XP
check "phase2 prepare again"                      0    "PHASE 2 PREPARE PASSED"         $A phase2 prepare
check "phase2 migrate"                            0    "PHASE 2 APPLIED AND VERIFIED"   $A phase2 migrate
H1=$(history)
check "classroom history identical after Phase 2 (contents, not counts)" 0 "same" bash -c "[ \"\$1\" = \"\$2\" ] && [ -n \"\$1\" ] && echo same" _ "$H0" "$H1"
check "hosted now holds all 15 files"             0    "15"                             sql "select count(*) from schema_migrations"
check "phase2 migrate refused on a used prepare"  fail "already used"                   $A phase2 migrate
check "phase2 prepare refused once done"          fail "Phase 2 is already complete"    $A phase2 prepare
check "status says both phases complete"          0    "Both phases are complete"       $A status

echo "== rollback SQL =="
check "rollback refused when a new table has rows" fail "rollback refused"              bash -c "psql '$D404_TEST_DATABASE_URL' -X -q -v ON_ERROR_STOP=1 -c \"insert into mission_timers(classroom_id,state,duration_ms,remaining_ms) select id,'idle',60000,60000 from classrooms limit 1\" && psql '$D404_TEST_DATABASE_URL' -X -q -v ON_ERROR_STOP=1 -f '$ROOT/db/ops/rollback-curriculum-011-012.sql'"
sql "delete from mission_timers"
check "rollback of empty tables returns to Sprint 17" 0 "NEXT: Phase 2"                 bash -c "psql '$D404_TEST_DATABASE_URL' -X -q -v ON_ERROR_STOP=1 -f '$ROOT/db/ops/rollback-curriculum-011-012.sql' >/dev/null && $A status"
H2=$(history)
check "classroom history identical after rollback" 0 "same"                             bash -c "[ \"\$1\" = \"\$2\" ] && echo same" _ "$H0" "$H2"

echo "== guard rails =="
check "non-local test URL refused"                fail "must point at localhost"        env D404_TEST_DATABASE_URL=postgresql://postgres@db.example.com:5432/x $A status

echo ""; echo "== report of the final phase2 migrate (as the teacher would see it) =="
R=$(for d in "$D404_BACKUP_DIR"/phase2-*; do if [ -f "$d/MIGRATED" ]; then echo "$d"; fi; done | tail -1)
if [ -n "$R" ]; then grep -E '✔|Applied|APPLIED' "$R/report.txt" | sed 's/^/  /' || true; fi
echo ""; echo "Activation rehearsal: $PASS passed, $FAIL failed."
[ "$FAIL" = 0 ]
