#!/usr/bin/env bash
# Dungeon 404 · local rehearsal of the zero-cost production procedures against THROWAWAY PostgreSQL 17
# databases. Never touches a hosted database: every URL below is 127.0.0.1.
#
#   bash scripts/rehearse-production.sh
#
# Rehearses: (A) Option A conversion — demo database, encrypted backup, verified restore, conversion,
# production checks, guards; (B) empty-database initialization; (C) a production backup restored elsewhere
# stays protected. Run as a normal (non-root) user with PostgreSQL 17 tools, openssl and Node 22 on PATH.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${D404_REHEARSE_PORT:-55527}
T=$(mktemp -d /tmp/d404-production.XXXX)
BASE="postgresql://postgres@127.0.0.1:$PORT"
PASS=0; FAIL=0
cleanup() { pg_ctl -D "$T/pg" -m fast -w stop >/dev/null 2>&1 || true; rm -rf "$T"; }
trap cleanup EXIT

check() {   # $1 name, $2 expected exit (0|fail), $3 text the output must contain, rest: command
  local name=$1 want=$2 needle=$3; shift 3
  local out rc=0; out=$("$@" 2>&1 </dev/null) || rc=$?
  if { [ "$want" = 0 ] && [ $rc = 0 ]; } || { [ "$want" = fail ] && [ $rc != 0 ]; }; then
    if printf '%s' "$out" | grep -qF -- "$needle"; then PASS=$((PASS+1)); printf '  PASS  %s\n' "$name"; return; fi
  fi
  FAIL=$((FAIL+1)); printf '  FAIL  %s (exit %s)\n%s\n' "$name" "$rc" "$(printf '%s' "$out" | tail -15 | sed 's/^/        /')"
}
sql() { psql "$BASE/$1" -X -q -At -v ON_ERROR_STOP=1 -c "$2"; }
# Row count of every public table, one "table=count" per line: compares a database with its restored copy.
fingerprint() { psql "$BASE/$1" -X -q -At -v ON_ERROR_STOP=1 -c "select string_agg(format('%s=%s', t, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', t), false, true, '')))[1]::text), ' ' order by t) from (select tablename t from pg_tables where schemaname = 'public') x"; }
db_cli() { (cd "$ROOT" && DATABASE_URL="$BASE/$1" node --experimental-strip-types scripts/db.ts "$2"); }
prod() { (cd "$ROOT" && env DATABASE_URL="$BASE/$1" "${@:2}" node --experimental-strip-types scripts/production-db.ts "${PROD_CMD}"); }
STAFF=(INIT_ADMIN_USERNAME=room404.admin INIT_ADMIN_NAME="Room 404 Administrator" INIT_TEACHER_USERNAME=room404.teacher INIT_TEACHER_NAME="Room 404 Teacher")
# Try fictional seeding / wiping directly (what a mistaken `db:seed`, demo reset or test helper would do).
try_seed() { (cd "$ROOT" && DATABASE_URL="$BASE/$1" node --experimental-strip-types --input-type=module -e "
  import { openDb } from './src/lib/db.ts'; import { seedAll, wipeAll } from './src/lib/seed.ts'
  const db = await openDb({ url: process.env.DATABASE_URL })
  try { await db.tx(q => $2(q)); console.log('RAN') } catch (e) { console.log(String(e.message)); process.exitCode = 1 } finally { await db.close() }"); }

echo "== local PostgreSQL $(pg_ctl --version | grep -oE '[0-9]+' | head -1) on 127.0.0.1:$PORT (throwaway) =="
initdb -D "$T/pg" -U postgres -A trust >/dev/null
pg_ctl -D "$T/pg" -o "-p $PORT -k $T -c listen_addresses=127.0.0.1" -l "$T/pg.log" -w start >/dev/null
for d in demo restored empty prodcopy; do sql postgres "create database $d" ; done
sql postgres "create role anon nologin; create role authenticated nologin"

echo "== (A) Option A: demonstration database -> production =="
check "stand-in demo database: 15 migrations + fictional seed" 0 "Seeded content library and demo environment." \
  db_cli demo setup
check "demo holds fictional students"       0 "75" sql demo "select count(*) from students"

# 1. Verified, encrypted backup (exactly the Mac procedure in docs/BACKUP_AND_RECOVERY.md).
printf 'rehearsal-only-passphrase-%s' "$RANDOM$RANDOM" > "$T/passphrase"; chmod 600 "$T/passphrase"
pg_dump "$BASE/demo" -Fc --no-owner --no-privileges -f "$T/demo.dump"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$T/demo.dump" -out "$T/demo.dump.enc" -pass file:"$T/passphrase"
shasum -a 256 "$T/demo.dump.enc" > "$T/demo.dump.enc.sha256" 2>/dev/null || sha256sum "$T/demo.dump.enc" > "$T/demo.dump.enc.sha256"
rm "$T/demo.dump"
check "encrypted backup is not readable as a dump" fail "does not appear to be a valid archive" bash -c "pg_restore -l '$T/demo.dump.enc' 2>&1 | head -1; false"
check "checksum verifies"                   0 "OK" bash -c "cd '$T' && (shasum -a 256 -c demo.dump.enc.sha256 2>/dev/null || sha256sum -c demo.dump.enc.sha256)"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$T/demo.dump.enc" -out "$T/demo.restore.dump" -pass file:"$T/passphrase"
check "wrong passphrase is refused"         fail "bad decrypt" bash -c "openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in '$T/demo.dump.enc' -out /dev/null -pass pass:wrong 2>&1; false"
pg_restore --no-owner --no-privileges -d "$BASE/restored" "$T/demo.restore.dump" 2>"$T/restore.err" || true
F1=$(fingerprint demo); F2=$(fingerprint restored)
check "backup restore verified (row counts of every table identical)" 0 "same" bash -c "[ -n \"\$1\" ] && [ \"\$1\" = \"\$2\" ] && echo same" _ "$F1" "$F2"

# 2. Conversion refusals, then the conversion.
PROD_CMD=plan
check "prod:plan is read-only and names the confirmation" 0 'CONFIRM="CONVERT demo"' prod demo
PROD_CMD=convert
check "convert refused without DEMO_MODE=false"           fail "DEMO_MODE=false" prod demo "${STAFF[@]}" CONFIRM="CONVERT demo"
check "convert refused with the wrong confirmation"       fail 'type exactly "CONVERT demo"' prod demo DEMO_MODE=false "${STAFF[@]}" CONFIRM="CONVERT prod"
check "convert refused with AUTO_MIGRATE=true"            fail "AUTO_MIGRATE" prod demo DEMO_MODE=false AUTO_MIGRATE=true "${STAFF[@]}" CONFIRM="CONVERT demo"
sql demo "delete from schema_migrations where name = '012_mission_timer.sql'"
check "convert refused while a migration is pending"      fail "not yet applied (012_mission_timer.sql)" prod demo DEMO_MODE=false "${STAFF[@]}" CONFIRM="CONVERT demo"
sql demo "insert into schema_migrations(name) values ('012_mission_timer.sql')"
check "refusals changed nothing"                          0 "75" sql demo "select count(*) from students"
check "convert"                                           0 "Temporary passwords" prod demo DEMO_MODE=false "${STAFF[@]}" CONFIRM="CONVERT demo"
check "no fictional people or classroom records remain"   0 "0|0|0|0|0" sql demo "select (select count(*) from students)||'|'||(select count(*) from app_users where is_demo)||'|'||(select count(*) from classrooms)||'|'||(select count(*) from xp_events)||'|'||(select count(*) from sessions)"
check "two real staff accounts, change required"          0 "admin|room404.admin|t" sql demo "select string_agg(role||'|'||username||'|'||must_change_password, ',' order by role) from app_users"
check "all 15 migrations kept"                            0 "15" sql demo "select count(*) from schema_migrations"
check "Bell Work achievements unpublished, 0 XP, no reward" 0 "6|0|0" sql demo "select count(*)||'|'||count(*) filter (where status = 'published')||'|'||count(*) filter (where coalesce((data->>'xp')::int,0) <> 0 or data->'reward' <> 'null'::jsonb) from content where data->'trigger'->>'type' = 'bell-work'"
check "production marker present"                         0 "dungeon404:production" sql demo "select obj_description('public.settings'::regclass, 'pg_class')"
check "passwords stored as scrypt hashes only"            0 "2" sql demo "select count(*) from app_users where password_hash like 'scrypt\$%'"
check "RLS still enabled on every public table"           0 "0" sql demo "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity"
check "no Data API grants to anon/authenticated"          0 "0" sql demo "select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated')"
check "db:seed / db:setup now a no-op"                    0 "Already seeded; nothing to do." db_cli demo setup
check "fictional seeding refused"                         fail "not allowed on a production database" try_seed demo seedAll
check "demo wipe refused"                                 fail "not allowed on a production database" try_seed demo wipeAll
check "conversion refused a second time"                  fail "already marked as production" prod demo DEMO_MODE=false "${STAFF[@]}" CONFIRM="CONVERT demo"
PROD_CMD=check
check "prod:check report"                                 0 '"marked": true' prod demo

echo "== (B) empty database -> production =="
PROD_CMD=init
check "init refused on the restored demo copy (not empty)" fail "not empty" prod restored DEMO_MODE=false "${STAFF[@]}"
check "init on an empty database"                         0 "Temporary passwords" prod empty DEMO_MODE=false "${STAFF[@]}"
check "15 migrations, settings row, library content"      0 "15|1|t" sql empty "select (select count(*) from schema_migrations)||'|'||(select count(*) from settings)||'|'||((select count(*) from content) > 100)"
check "no students, classrooms, seasons or demo accounts" 0 "0|0|0|0" sql empty "select (select count(*) from students)||'|'||(select count(*) from classrooms)||'|'||(select count(*) from seasons)||'|'||(select count(*) from app_users where is_demo)"
check "re-running init creates no accounts"               0 "Already initialized" prod empty DEMO_MODE=false "${STAFF[@]}"
check "still exactly two staff accounts"                  0 "2" sql empty "select count(*) from app_users"
check "fictional seeding refused on the new database"     fail "not allowed on a production database" try_seed empty seedAll

echo "== (C) a production backup restored elsewhere stays protected =="
pg_dump "$BASE/empty" -Fc --no-owner --no-privileges -f "$T/prod.dump"
pg_restore --no-owner --no-privileges -d "$BASE/prodcopy" "$T/prod.dump" 2>/dev/null || true
check "restored copy keeps the production marker"         0 "dungeon404:production" sql prodcopy "select obj_description('public.settings'::regclass, 'pg_class')"
check "fictional seeding refused on the restored copy"    fail "not allowed on a production database" try_seed prodcopy seedAll

echo
echo "RESULT: $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
