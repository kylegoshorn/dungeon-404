#!/usr/bin/env bash
# Dungeon 404 · end-to-end rehearsal of `scripts/activate.sh phase3` (migrations 013 + 014) against a THROWAWAY
# LOCAL PostgreSQL cluster that stands in for the hosted demo database after Phase 2 (all 15 migrations + the
# fictional demo seed + fictional classroom history). Never touches hosted.
#
#   bash scripts/rehearse-phase3.sh
#
# Run as a normal (non-root) user with PostgreSQL 17 tools (macOS) and Node 22 on PATH, from a git checkout
# that contains commit b38c650. Everything it creates lives in one temp folder, removed at the end.
# (Automated environments without PostgreSQL 17 may set D404_REHEARSAL_PG16=1; local only.)
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${D404_STANDIN_PORT:-55527}
T=$(mktemp -d /tmp/d404-phase3.XXXX)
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
# Content fingerprint of every pre-existing table, using activate.sh's own fingerprint3 function.
history() { (eval "$(sed -n '/^PHASE3_TABLES=/p;/^q()/p;/^die()/p;/^fingerprint3() {/,/^}/p' "$ROOT/scripts/activate.sh")"; fingerprint3 "$D404_TEST_DATABASE_URL"); }

echo "== stand-in 'hosted' database after Phase 2: local PostgreSQL $(pg_ctl --version | grep -oE '[0-9]+' | head -1) on 127.0.0.1:$PORT =="
initdb -D "$T/standin" -U postgres -A trust >/dev/null
pg_ctl -D "$T/standin" -o "-p $PORT -k $T -c listen_addresses=127.0.0.1" -l "$T/standin.log" -w start >/dev/null
psql "postgresql://postgres@127.0.0.1:$PORT/postgres" -X -q -c "create database standin" -c "create role anon nologin" -c "create role authenticated nologin" >/dev/null
mkdir "$T/m13" "$T/m15"; for f in "$ROOT"/db/migrations/*.sql; do case "$(basename "$f")" in 013_*|014_*) ;; 011_*|012_*) cp "$f" "$T/m15/";; *) cp "$f" "$T/m13/"; cp "$f" "$T/m15/";; esac; done
cat > "$ROOT/.phase3-standin.ts" <<TS
import { openDb, migrate } from './src/lib/db.ts'
import { seedAll } from './src/lib/seed.ts'
const db = await openDb({ url: process.env.D404_TEST_DATABASE_URL })
if (process.argv[2] === 'phase2') console.log('Phase 2 migrations:', (await migrate(db, '$T/m15')).length)
else { console.log('Sprint 17 migrations:', (await migrate(db, '$T/m13')).length); await db.tx(q => seedAll(q)) }
await db.close()
TS
(cd "$ROOT" && node --experimental-strip-types .phase3-standin.ts 2>&1 | grep -v NOTICE | sed 's/^/  /')
psql "$D404_TEST_DATABASE_URL" -X -q -c "alter table schema_migrations enable row level security" -c "revoke all on all tables in schema public from anon, authenticated" >/dev/null
check "fictional classroom history (Bell Work, grades, attendance, XP, transfer)" 0 "Fictional classroom fixture:" env FIXTURE_DATABASE_URL="$D404_TEST_DATABASE_URL" node --experimental-strip-types "$ROOT/scripts/activation-fixture.ts"
(cd "$ROOT" && node --experimental-strip-types .phase3-standin.ts phase2 2>&1 | grep -v NOTICE | sed 's/^/  /'); rm -f "$ROOT/.phase3-standin.ts"
psql "$D404_TEST_DATABASE_URL" -X -q -c "revoke all on all tables in schema public from anon, authenticated" >/dev/null
check "stand-in holds the 15-migration Phase 2 state" 0 "15" psql "$D404_TEST_DATABASE_URL" -X -A -t -c "select count(*) from schema_migrations"
[ "$FAIL" = 0 ] || { echo "Stand-in setup failed; stopping."; exit 1; }

echo "== before Phase 3 =="
check "status says Phase 3 is next"                0    "NEXT: Phase 3"                   $A status
check "phase2 refused (already complete)"          fail "Phase 2 is already complete"     $A phase2 prepare
check "phase3 migrate refused without a prepare"   fail "no successful 'phase3 prepare'"  $A phase3 migrate

echo "== Phase 3 (pinned b38c650: 013 + 014 only) =="
check "phase3 prepare (backup, restore, rehearse, rollback rehearsal)" 0 "PHASE 3 PREPARE PASSED" $A phase3 prepare
check "phase3 ran from commit b38c650"             0    "b38c650"                         git -C "$T/trees/phase3-b38c650" log --oneline -1
check "prepare left hosted untouched"              0    "15"                              sql "select count(*) from schema_migrations"
sql "update bell_responses set response = response || '.' where id = (select id from bell_responses order by id limit 1)"
check "phase3 migrate refused after a content-only edit" fail "hosted data changed since the verified backup" $A phase3 migrate
sql "update bell_responses set response = left(response, length(response) - 1) where id = (select id from bell_responses order by id limit 1)"
H0=$(history)
check "phase3 prepare again"                       0    "PHASE 3 PREPARE PASSED"          $A phase3 prepare
check "phase3 migrate"                             0    "PHASE 3 APPLIED AND VERIFIED"    $A phase3 migrate
H1=$(history)
check "every existing table identical after Phase 3 (contents, not counts)" 0 "same" bash -c "[ \"\$1\" = \"\$2\" ] && [ -n \"\$1\" ] && echo same" _ "$H0" "$H1"
check "hosted now holds all 17 files"              0    "17"                              sql "select count(*) from schema_migrations"
check "minimized: no legacy opt-out row"           0    "0"                               sql "select count(*) from identity_policy"
check "email sending off: no mail settings row"    0    "0"                               sql "select count(*) from east_time_mail"
check "phase3 migrate refused on a used prepare"   fail "already used"                    $A phase3 migrate
check "phase3 prepare refused once done"           fail "Phase 3 is already complete"     $A phase3 prepare
check "status says all three phases complete"      0    "All three phases are complete"   $A status

echo "== rollback SQL =="
check "rollback refused once East Time is in use"  fail "rollback refused"                bash -c "psql '$D404_TEST_DATABASE_URL' -X -q -v ON_ERROR_STOP=1 -c \"insert into east_time_teams(owner_id, name) select id, 'Team Rehearsal' from app_users where role='teacher' limit 1\" && psql '$D404_TEST_DATABASE_URL' -X -q -v ON_ERROR_STOP=1 -f '$ROOT/db/ops/rollback-013-014.sql'"
sql "delete from east_time_teams"
check "rollback refused once structured names are used" fail "structured names"          bash -c "psql '$D404_TEST_DATABASE_URL' -X -q -v ON_ERROR_STOP=1 -c \"update students set first_name='Ana', last_initial='R' where user_id=(select user_id from students order by user_id limit 1)\" && psql '$D404_TEST_DATABASE_URL' -X -q -v ON_ERROR_STOP=1 -f '$ROOT/db/ops/rollback-013-014.sql'"
sql "update students set first_name = null, last_initial = null"
check "rollback of unused 013/014 returns to Phase 2" 0 "NEXT: Phase 3"                   bash -c "psql '$D404_TEST_DATABASE_URL' -X -q -v ON_ERROR_STOP=1 -f '$ROOT/db/ops/rollback-013-014.sql' >/dev/null && $A status"
H2=$(history)
check "every existing table identical after rollback" 0 "same"                            bash -c "[ \"\$1\" = \"\$2\" ] && echo same" _ "$H0" "$H2"

echo "== guard rails =="
check "non-local test URL refused"                 fail "must point at localhost"         env D404_TEST_DATABASE_URL=postgresql://postgres@db.example.com:5432/x $A status

echo ""; echo "== report of the final phase3 migrate (as the teacher would see it) =="
R=$(for d in "$D404_BACKUP_DIR"/phase3-*; do if [ -f "$d/MIGRATED" ]; then echo "$d"; fi; done | tail -1)
if [ -n "$R" ]; then grep -E '✔|Applied|APPLIED' "$R/report.txt" | sed 's/^/  /' || true; fi
echo ""; echo "Phase 3 rehearsal: $PASS passed, $FAIL failed."
[ "$FAIL" = 0 ]
