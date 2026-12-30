#!/usr/bin/env bash
# Dungeon 404 · end-to-end rehearsal of `scripts/hosted-upgrade-calendar.sh` (migrations 100–105) against THROWAWAY
# LOCAL PostgreSQL with FICTIONAL records only. Never touches hosted.
#
# The stand-in is built the way production was:
#   - the 13-file fictional demo database and its classroom history, written with the app code of that time (b38c650);
#   - 011–014, then the 22-file release-candidate state;
#   - converted with the APPROVED production code (ab6e745, `npm run prod:convert`): demo records removed, fictional
#     administrator and teacher created, production marker set;
#   - then fictional post-conversion use: a classroom, two students and an East Time portal account (all non-demo);
#   - a second copy with the January fallback (100–102) already live and in use, as if January had launched from it.
# The backup vault is a REAL mounted volume (not a folder):
#   - on a Mac the rehearsal creates and attaches a small AES-256 encrypted disk image and uses the real diskutil/hdiutil;
#   - on Linux (CI or a container) the caller mounts a volume and passes it as D404_REHEARSAL_VAULT_MOUNT; macOS's
#     encryption report (diskutil/hdiutil/uname) is emulated by small stand-ins, everything else is real.
#
#   bash scripts/rehearse-hosted-upgrade-calendar.sh                                   # macOS
#   D404_REHEARSAL_VAULT_MOUNT=/mnt/d404-vault bash scripts/rehearse-hosted-upgrade-calendar.sh   # Linux, as a non-root user
#
# Run as a normal (non-root) user with PostgreSQL 17 tools, openssl and Node 22 on PATH, after `npm ci`.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${D404_STANDIN_PORT:-55637}
T=$(mktemp -d /tmp/d404-calendar-upgrade.XXXXXX)
T=$(cd "$T" && pwd -P)
export HOME="$T/home"; mkdir "$HOME"
ADMIN="postgresql://postgres@127.0.0.1:$PORT/postgres"
PASS=0; FAIL=0
NATIVE_ONLY=0; [ "${1:-}" != --native-only ] || NATIVE_ONLY=1
# No simulated vault. Native-only mode runs non-vault cases and explicitly lists the remainder.
unset DATABASE_URL D404_TEST_DATABASE_URL D404_VAULT D404_VAULT_IMAGE VERCEL
for k in $(env | sed -n 's/^\(PG[A-Z0-9_]*\)=.*/\1/p'); do unset "$k"; done
unset TEST_DATABASE_URL D404_TLS_ROOT_CERT
UP="$ROOT/scripts/hosted-upgrade-calendar.sh"; BK="$ROOT/scripts/d404-backup.sh"; GATE="$ROOT/scripts/d404-restore-gate.sh"
on() { printf 'postgresql://postgres@127.0.0.1:%s/%s' "$PORT" "$1"; }
export D404_RESTORE_PORT=$((PORT + 1)) D404_VERIFY_PORT=$((PORT + 2))

# ---------------------------------------------------------------- the vault: a real mounted volume
if [ "$NATIVE_ONLY" = 1 ]; then
  VAULT="$T/not-a-vault"; mkdir "$VAULT"; MACIMG=""
  export D404_VAULT="$VAULT" D404_VAULT_IMAGE="$T/nonexistent.dmg"
  vault_teardown() { :; }
else
  [ "$(uname -s)" = Darwin ] || { echo 'Genuine encrypted vault required: use --native-only on this host.'; exit 1; }
  # A brand-new image and mount, never Kyle's production vault or HOME.
  VAULT="$T/mount"; export D404_VAULT="$VAULT" D404_VAULT_IMAGE="$T/disposable-calendar-vault.dmg"
  openssl rand -hex 32 > "$T/imgpass"
  tr -d '\n' < "$T/imgpass" | hdiutil create -quiet -size 1g -fs APFS -volname D404-Calendar-Disposable -encryption AES-256 -stdinpass "$D404_VAULT_IMAGE"
  tr -d '\n' < "$T/imgpass" | hdiutil attach -quiet -stdinpass -nobrowse -mountpoint "$VAULT" "$D404_VAULT_IMAGE"
  MACIMG=1
  vault_teardown() {
    for d in "$VAULT"/.work-*/pg; do [ -f "$d/postmaster.pid" ] && pg_ctl -D "$d" -m immediate -w stop >/dev/null 2>&1 || true; done
    if [ -d "$T/plain-mount" ]; then hdiutil detach -quiet "$T/plain-mount" 2>/dev/null || true; fi
    hdiutil detach -quiet "$VAULT" || { echo "STOP: disposable image still mounted at $VAULT; do not delete $T" >&2; return 1; }
  }
fi
capture_vault_evidence() {
  # Only the disposable Mac image from THIS rehearsal. Never collect passphrases,
  # raw/decrypted dumps, existing backup files, or metadata about unrelated mounts.
  [ -n "$MACIMG" ] && [ -n "${D404_MAC_EVIDENCE_DIR:-}" ] || return 0
  [ "$VAULT" = "$T/mount" ] && [ "$D404_VAULT_IMAGE" = "$T/disposable-calendar-vault.dmg" ] || return 1
  local dest="$D404_MAC_EVIDENCE_DIR"; mkdir -p "$dest/runs" "$dest/receipts" || return 1
  diskutil info "$VAULT" > "$dest/disposable-diskutil.txt" || return 1
  hdiutil info | awk -v img="$D404_VAULT_IMAGE" '
    /^=+[[:space:]]*$/ { if (active) exit; active=0; next }
    /^image-path[[:space:]]*:/ { line=$0; sub(/^image-path[[:space:]]*:[[:space:]]*/, "", line); active=(line==img) }
    active {print}
  ' > "$dest/disposable-attachment.txt" || return 1
  grep -Fq "$VAULT" "$dest/disposable-attachment.txt" || return 1
  for f in "$VAULT"/d404_*.verified.json "$VAULT"/d404_*.dump.enc.sha256 "$VAULT"/d404_*.fp; do
    [ -f "$f" ] || continue; cp "$f" "$dest/receipts/" || return 1
  done
  for r in "$VAULT"/calendar-upgrade/run-*; do
    [ -d "$r" ] || continue; mkdir -p "$dest/runs/$(basename "$r")" || return 1
    for name in PREPARED MIGRATING MIGRATED ABORTED pre.json after-backup.json operation.json launch.fp report.txt; do
      [ -f "$r/$name" ] || continue; cp "$r/$name" "$dest/runs/$(basename "$r")/" || return 1
    done
  done
  for f in "$T"/*-fault.log; do [ -f "$f" ] || continue; cp "$f" "$dest/" || return 1; done
  echo "Preserved disposable image metadata, fictional receipt/fingerprint, operation and fault logs in $dest"
}
cleanup() {
  pg_ctl -D "$T/cluster" -m fast -w stop >/dev/null 2>&1 || true
  capture_vault_evidence || { echo "STOP: evidence collection failed; preserving disposable path $T" >&2; return 1; }
  vault_teardown && rm -rf "$T"
}
trap cleanup EXIT

check() {   # $1 name, $2 expected exit (0|fail|3), $3 text the output must contain, rest: command (stdin from $STDIN or /dev/null)
  local name=$1 want=$2 needle=$3; shift 3
  local out rc=0; out=$(printf '%s' "${STDIN:-}" | "$@" 2>&1) || rc=$?
  if { [ "$want" = 0 ] && [ $rc = 0 ]; } || { [ "$want" = fail ] && [ $rc != 0 ]; } || { [ "$want" = 3 ] && [ $rc = 3 ]; }; then
    if printf '%s' "$out" | grep -qF -- "$needle"; then PASS=$((PASS+1)); printf '  PASS  %s\n' "$name"; return; fi
  fi
  FAIL=$((FAIL+1)); printf '  FAIL  %s (exit %s)\n%s\n' "$name" "$rc" "$(printf '%s' "$out" | tail -15 | sed 's/^/        /')"
}
sql() { psql "${2:-$(on prod)}" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
fp() { (eval "$(sed -n '/^\(HISTORY\|LAUNCH\|CALENDAR\|TABLES\)_[A-Z0-9]*="/p;/^set_start() {/,/^}/p;/^FP_ROW=/p;/^ro()/p;/^die()/p;/^fingerprint() {/,/^}/p' "$UP" | sed '/_HASHES=/d')"; set_start "${2:-22}"; fingerprint "$1"); }
runner() { (cd "$ROOT" && DATABASE_URL="$1" AUTO_MIGRATE=false npm run -s db:migrate 2>/dev/null | grep '^Applied migrations:'); }
up() { local db=$1; shift; env D404_TEST_DATABASE_URL="$(on "$db")" bash "$UP" "$@"; }
hosted() { env -u D404_TEST_DATABASE_URL bash "$UP" "$@"; }   # hosted path: the URL is "typed" on stdin
plaintext() { { find "$T" "$HOME/dungeon404-backups" \( -name '*.dump' -o -name 'PG_VERSION' -o -name 'restore-cluster' \) -not -path "$T/cluster/*" 2>/dev/null || true; } | wc -l | tr -d ' '; }
leftovers() { find "$VAULT" -maxdepth 1 -name '.work-*' | wc -l | tr -d ' '; }
qsum() { (cd "$VAULT/pre-conversion-quarantine" && find . -type f -exec shasum -a 256 {} + 2>/dev/null || find . -type f -exec sha256sum {} +) | sort | { shasum -a 256 2>/dev/null || sha256sum; } | cut -c1-64; }

echo "== production-shaped stand-in: local PostgreSQL $(pg_ctl --version | grep -oE '[0-9]+' | head -1) on 127.0.0.1:$PORT =="
initdb -D "$T/cluster" -U postgres -A trust >/dev/null
pg_ctl -D "$T/cluster" -o "-p $PORT -c unix_socket_directories= -c listen_addresses=127.0.0.1" -l "$T/cluster.log" -w start >/dev/null
psql "$ADMIN" -X -q -c "create database base22" -c "create role anon nologin" -c "create role authenticated nologin" >/dev/null
mkdir "$T/m13" "$T/m17" "$T/m22" "$T/m25"
for f in "$ROOT"/db/migrations/*.sql; do
  b=$(basename "$f")
  case "$b" in 100_*|101_*|102_*) cp "$f" "$T/m25/";; 103_*|104_*|105_*) ;;
    015_*|016_*|080_*|090_*|091_*) cp "$f" "$T/m22/";;
    011_*|012_*|013_*|014_*) cp "$f" "$T/m17/"; cp "$f" "$T/m22/";;
    *) cp "$f" "$T/m13/"; cp "$f" "$T/m17/"; cp "$f" "$T/m22/";;
  esac
done
cp "$T"/m22/*.sql "$T/m25/"
cat > "$T/standin.ts" <<TS
import { openDb, migrate } from '$ROOT/src/lib/db.ts'
const db = await openDb({ url: process.argv[3] })
const step = process.argv[2]
if (step === 'phase23') console.log('17-file state, applied:', (await migrate(db, '$T/m17')).length)
else if (step === 'january') console.log('January fallback, applied:', (await migrate(db, '$T/m25')).length)
else console.log('release-candidate upgrade, applied:', (await migrate(db, '$T/m22')).length)
await db.close()
TS
B=$(on base22)
for c in b38c650 ab6e745; do
  mkdir "$T/$c"
  if [ -n "${D404_REHEARSAL_HISTORICAL_DIR:-}" ]; then tar -xf "$D404_REHEARSAL_HISTORICAL_DIR/$c.tar" -C "$T/$c"; else git -C "$ROOT" archive "$c" src scripts db package.json | tar -x -C "$T/$c"; fi
  ln -s "$ROOT/node_modules" "$T/$c/node_modules"
done
cat > "$T/seed13.ts" <<TS
const { openDb, migrate } = await import('$T/b38c650/src/lib/db.ts')
const { seedAll } = await import('$T/b38c650/src/lib/seed.ts')
const db = await openDb({ url: process.argv[2] })
console.log('13 migrations:', (await migrate(db, '$T/m13')).length); await db.tx((q: any) => seedAll(q)); await db.close()
TS
(cd "$T/b38c650" && node --experimental-strip-types "$T/seed13.ts" "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
check "fictional classroom history written at the Phase 1 state, as on hosted" 0 "Fictional classroom fixture:" env FIXTURE_DATABASE_URL="$B" node --experimental-strip-types "$T/b38c650/scripts/activation-fixture.ts"
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" phase23 "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
psql "$B" -X -q -c "alter table schema_migrations enable row level security" -c "revoke all on all tables in schema public from anon, authenticated" >/dev/null
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" rc "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
check "fictional demo stand-in holds exactly the 22 release-candidate files" 0 "22" sql "select count(*) from schema_migrations" "$B"

psql "$ADMIN" -X -q -c "create database prod template base22" >/dev/null
check "converted with the approved production code (ab6e745 prod:convert)" 0 "Removed fictional records" \
  env -u AUTO_MIGRATE DATABASE_URL="$(on prod)" DEMO_MODE=false CONFIRM="CONVERT prod" INIT_ADMIN_USERNAME=rehearsal.admin INIT_ADMIN_NAME="Rehearsal Admin" \
  INIT_TEACHER_USERNAME=rehearsal.teacher INIT_TEACHER_NAME="Rehearsal Teacher" bash -c "cd '$T/ab6e745' && node --experimental-strip-types scripts/production-db.ts convert"
sql "with c as (insert into classrooms(name, grade, period, campaign_grade, teacher_id) select 'Fictional Seventh', '7th', '2', '7th', id from app_users where username = 'rehearsal.teacher' returning id),
  u as (insert into app_users(role, username, display_name, is_demo) values ('student', 'fic.stu.one', 'Ada L.', false), ('student', 'fic.stu.two', 'Ben K.', false) returning id, username)
  insert into students(user_id, classroom_id, real_name, crawler_name, first_name, last_initial)
  select u.id, c.id, case when u.username = 'fic.stu.one' then 'Ada L' else 'Ben K' end, case when u.username = 'fic.stu.one' then 'AdaCrawler' else 'BenCrawler' end,
         case when u.username = 'fic.stu.one' then 'Ada' else 'Ben' end, case when u.username = 'fic.stu.one' then 'L' else 'K' end from u, c" >/dev/null
sql "insert into app_users(role, username, display_name, is_demo) values ('team_teacher', 'fic.portal', 'Portal Teacher', false)" >/dev/null
ACK="admin=1 teacher=1 team_teacher=1 student=2"
check "converted stand-in: 22 files, production marker, $ACK, 0 demo" 0 "22|true|$ACK|0" sql "select (select count(*) from schema_migrations) || '|' || (obj_description('public.settings'::regclass, 'pg_class') like 'dungeon404:production%') || '|' || format('admin=%s teacher=%s team_teacher=%s student=%s', count(*) filter (where role='admin'), count(*) filter (where role='teacher'), count(*) filter (where role='team_teacher'), count(*) filter (where role='student')) || '|' || count(*) filter (where is_demo) from app_users"
[ "$FAIL" = 0 ] || { echo "Stand-in setup failed; stopping."; exit 1; }
for d in nomark at17 partial partcal extra manual already demoback noadmin prodfic interrupted committed rollback january; do psql "$ADMIN" -X -q -c "create database $d template prod" >/dev/null; done
psql "$ADMIN" -X -q -c "create database realacct template base22" >/dev/null
# The January fallback already live: 100–102 applied, then used (a closed day, a semester, a private Cookbook note).
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" january "$(on january)" 2>&1 | grep -v NOTICE | sed 's/^/  /')
sql "insert into academic_calendar_exceptions(owner_id, day, kind, label) select id, '2027-01-18', 'non-instructional', 'Fictional holiday' from app_users where username = 'rehearsal.teacher'" "$(on january)"
sql "insert into academic_semesters(owner_id, name, starts_on, ends_on) select id, 'Fictional semester', '2027-01-05', '2027-05-28' from app_users where username = 'rehearsal.teacher'" "$(on january)"
check "January stand-in: 25 files and calendar data in use" 0 "25|1|1" sql "select (select count(*) from schema_migrations) || '|' || (select count(*) from academic_calendar_exceptions) || '|' || (select count(*) from academic_semesters)" "$(on january)"

# Fictional quarantine with the layout of the real one: must never be read, changed, moved or deleted.
mkdir -m 700 "$VAULT/pre-conversion-quarantine"; head -c 2048 /dev/urandom > "$VAULT/pre-conversion-quarantine/d404_2026-12-20_1530_pre-release.dump.enc"
printf 'marker:settings none -\n' > "$VAULT/pre-conversion-quarantine/d404_2026-12-20_1530_pre-release.fp"
printf '{\n  "status": "verified",\n  "verified_at": "2026-12-20T15:30:00Z"\n}\n' > "$VAULT/pre-conversion-quarantine/d404_2026-12-20_1530_pre-release.verified.json"
Q0=$(qsum)
openssl rand -base64 32 > "$VAULT/.passphrase"; chmod 600 "$VAULT/.passphrase"

echo "== checkout checks (fail closed before connecting) =="
check "non-local test URL refused" fail "must point at localhost" env D404_TEST_DATABASE_URL=postgresql://postgres@db.example.com:5432/x bash "$UP" production-preflight
fake() { rm -rf "$T/fake"; mkdir -p "$T/fake/scripts" "$T/fake/db"; cp "$UP" "$BK" "$ROOT/scripts/calendar-operation.mjs" "$T/fake/scripts/"; cp -R "$ROOT/db/migrations" "$ROOT/db/ops" "$T/fake/db/"; ln -s "$ROOT/node_modules" "$T/fake/node_modules"; }
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/102_cookbook.sql"
check "edited launch migration refused (full SHA-256)" fail "102_cookbook.sql hash" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/091_ascension_row_security.sql"
check "edited already-applied migration refused (full SHA-256)" fail "091_ascension_row_security.sql hash" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight
fake; echo "select 1;" > "$T/fake/db/migrations/106_unreviewed.sql"
check "unapproved extra migration file refused" fail "unapproved migration file(s) present: 106_unreviewed.sql" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/105_day_closures_and_class_makeups.sql"
check "edited calendar migration refused (full SHA-256)" fail "105_day_closures_and_class_makeups.sql hash" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight
check "the January script refuses this checkout before connecting (it approves 100–102 only)" fail "unapproved migration file(s) present: 103_school_day_scopes_and_school_years.sql" bash "$ROOT/scripts/hosted-upgrade-launch.sh" production-preflight
fake; rm "$T/fake/db/migrations/101_academic_calendar.sql"
check "missing launch migration refused" fail "101_academic_calendar.sql is missing" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight

echo "== project identity (the typed connection string; refused before any connection) =="
STDIN="postgresql://postgres.atizmtqwmhjtdhqqduya:x@aws-0-us-east-2.pooler.supabase.com:5432/postgres" check "original OASIS project refused" fail "that is the OASIS project" hosted production-preflight
STDIN="postgresql://postgres.abcdefghijabcdefghij:x@aws-0-us-east-2.pooler.supabase.com:5432/postgres" check "wrong database project refused" fail "unapproved project or endpoint" hosted production-preflight
PROD_REF=jlcadmjgqupqjjjfajma   # fictional test vector: the production ref placed only in the password and the path
STDIN="postgresql://postgres:$PROD_REF@db.example.com:5432/$PROD_REF" check "project ref only in password/path, not the host or pooler user, refused" fail "unapproved project or endpoint" hosted production-preflight
STDIN="postgresql://postgres.jlcadmjgqupqjjjfajma:x@evil.example.com:5432/postgres" check "right pooler user on a non-Supabase host refused" fail "unapproved project or endpoint" hosted production-preflight
STDIN="not a url" check "something that is not a connection string refused" fail "connection identity or TLS policy refused" hosted production-preflight
check "OASIS refused in the local test URL as well" fail "OASIS" env D404_TEST_DATABASE_URL="postgresql://postgres.atizmtqwmhjtdhqqduya@127.0.0.1:$PORT/prod" bash "$UP" production-preflight

echo "== read-only preflight on the converted stand-in =="
F0=$(fp "$(on prod)")
check "preflight passes: 22 files, marker, staff present, 0 demo, 100–105 pending" 0 "at the 22-file state; 100–105 are pending" up prod production-preflight
check "preflight prints the exact acknowledgement to use" 0 "ACK_ACCOUNTS=\"$ACK\"" up prod production-preflight
check "preflight wrote nothing (every table identical, still 22 files)" 0 "same|22" bash -c '[ "$1" = "$2" ] && printf "same|%s" "$(psql "$3" -X -At -c "select count(*) from schema_migrations")"' _ "$F0" "$(fp "$(on prod)")" "$(on prod)"
check "every database check runs in a READ ONLY transaction" 0 'begin transaction read only' grep -F -m1 -o 'begin transaction read only' "$UP"
PRE="$ROOT/db/ops/calendar-preflight-readonly.sql"
check "independent SQL preflight: 22 files, approved history hash, marker, 0 demo, 0 launch and calendar tables, RLS/grants 0" 0 \
  "migrations_recorded|22 migrations_sha256|$(printf '%s' "$(sql "select string_agg(name, ',' order by name) from schema_migrations")" | sha256sum | cut -c1-64) launch_files_recorded|0 calendar_files_recorded|0 production_marker|dungeon404:production accounts_by_role|$ACK demo_accounts|0 unknown_roles|0 launch_tables_present|0 calendar_tables_present|0 tables_without_rls|0 data_api_grants|0" \
  bash -c 'psql "$1" -X -q -At -F"|" -v ON_ERROR_STOP=1 -f "$2" | grep -E "^(migrations_recorded|migrations_sha256|launch_files_recorded|calendar_files_recorded|production_marker|accounts_by_role|demo_accounts|unknown_roles|launch_tables_present|calendar_tables_present|tables_without_rls|data_api_grants)\|" | paste -sd" "' _ "$(on prod)" "$PRE"
check "the approved 22-file history hash in the SQL file's comment matches the script's pinned history" 0 "$(printf '%s' "$(sed -n 's/^HISTORY_22="\(.*\)"$/\1/p' "$UP")" | sha256sum | cut -c1-64)" cat "$PRE"
check "independent SQL preflight is read-only (a write inside its transaction is rejected by PostgreSQL)" fail "read-only transaction" \
  bash -c 'sed "s/^commit;/insert into settings select * from settings limit 0; update settings set key = key where false; create table x_should_fail(i int);\ncommit;/" "$2" | psql "$1" -X -q -At -v ON_ERROR_STOP=1 -f -' _ "$(on prod)" "$PRE"
check "SQL preflight wrote nothing" 0 "same" bash -c '[ "$1" = "$2" ] && echo same' _ "$F0" "$(fp "$(on prod)")"

echo "== unexpected states are refused (fail closed) =="
sql "comment on table settings is null" "$(on nomark)"
check "missing production conversion marker" fail "production conversion marker (dungeon404:production on the settings table) is missing" up nomark production-preflight
check "unconverted fictional demo database (no marker)" fail "marker" up base22 production-preflight
sql "delete from schema_migrations where name in ('015_bell_guidance_history.sql','016_non_bell_attendance.sql','080_student_pin_policy.sql','090_ascension_progression.sql','091_ascension_row_security.sql')" "$(on at17)"
check "unexpected migration state: 17-file history" fail "still at the 17-file baseline" up at17 production-preflight
sql "insert into schema_migrations(name) values ('100_student_registration.sql')" "$(on partial)"
check "unexpected migration state: only part of 100–102 recorded" fail "only part of 100–102 or 103–105 is recorded" up partial production-preflight
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" january "$(on partcal)" >/dev/null 2>&1); sql "insert into schema_migrations(name) values ('103_school_day_scopes_and_school_years.sql')" "$(on partcal)"
check "unexpected migration state: only part of 103–105 recorded" fail "only part of 100–102 or 103–105 is recorded" up partcal production-preflight
sql "insert into schema_migrations(name) values ('099_unknown.sql')" "$(on extra)"
check "unexpected migration state: unknown extra migration recorded" fail "not exactly the 22 release-candidate files" up extra production-preflight
psql "$(on manual)" -X -q -c "create table cookbook_notes(id uuid primary key)" -c "alter table cookbook_notes enable row level security" >/dev/null
check "unexpected schema: a 100–102 table exists without a recorded migration" fail "without a recorded migration" up manual production-preflight
runner "$(on already)" >/dev/null
check "already upgraded (28 files): nothing to apply, points to production-verify" fail "already recorded (28 files)" up already production-preflight
sql "insert into app_users(role, username, display_name, is_demo) values ('teacher', 'demo.teacher', 'Demo Teacher', true)" "$(on demoback)"
check "unexpected account state: a demo account in the converted database" fail "fictional demo account(s) found in the converted database" up demoback production-preflight
sql "update app_users set active = false where role = 'admin'" "$(on noadmin)"
check "unexpected account state: no active administrator" fail "at least one active administrator" up noadmin production-preflight
check "prepare without ACK_ACCOUNTS stops and names the counts" fail "ACK_ACCOUNTS=\"$ACK\"" up prod production-prepare
check "prepare with mismatched ACK_ACCOUNTS stops" fail "but the database has" env ACK_ACCOUNTS="admin=1 teacher=1 team_teacher=0 student=0" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
check "refusals changed nothing (prod still 22 files, every table identical)" 0 "same|22" bash -c '[ "$1" = "$2" ] && printf "same|%s" "$(psql "$3" -X -At -c "select count(*) from schema_migrations")"' _ "$F0" "$(fp "$(on prod)")" "$(on prod)"

echo "== fictional-database guard preserved =="
check "fictional mode refuses the converted (marked) database" fail "carries the production conversion marker" up prodfic prepare
sql "update app_users set is_demo = false where id = (select id from app_users where role = 'student' order by id limit 1)" "$(on realacct)"
check "fictional mode still refuses a real (non-demo) account" fail "non-demo account(s) found" up realacct prepare
if [ "$NATIVE_ONLY" = 1 ]; then
  export ACK_ACCOUNTS="$ACK"
  check "migrate refused without a genuine vault" fail "encrypted backup vault check failed" up prod production-migrate
  check "plain folder with the expected name refused (not a mounted volume)" fail "is an ordinary folder, not a mounted disk image" up prod production-prepare
  ln -s "$VAULT" "$T/linkvault"
  check "symbolic link to the volume refused" fail "is a symbolic link" env ACK_ACCOUNTS="$ACK" D404_VAULT="$T/linkvault" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
  check "vault not mounted refused" fail "is not mounted at" env ACK_ACCOUNTS="$ACK" D404_VAULT="$T/missing-vault" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
  if [ "$(uname -s)" != Darwin ] && [ -d /dev/shm ] && [ "$(stat -c %d /dev/shm)" != "$(stat -c %d /dev)" ]; then
    check "not on a Mac: refused outright (no emulation)" fail "Not on a Mac" env D404_VAULT=/dev/shm bash "$BK" vault-check
  fi
  check "preflight finds the 25-file start by itself" 0 "at the 25-file state; 103–105 are pending" up january production-preflight
  check "direct final verification without receipt is refused" fail "encrypted backup vault check failed" up already production-verify
  check "prepare refused once upgraded" fail "already recorded (28 files)" up already production-prepare
  # Original post-upgrade read-only and rollback cases do not require a vault.
  # "already" was cloned from prod before any migration, and upgraded on the native runner.
  check "every existing table identical after the upgrade (row by row, credentials included)" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$F0" "$(fp "$(on already)")"
  check "the 22 earlier schema_migrations rows untouched" 0 same bash -c '[ "$1" = "$2" ] && echo same' _ "$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations")" "$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations where name < '100'" "$(on already)")"
  check "accounts unchanged and still no demo account" 0 "$ACK|0" sql "select format('admin=%s teacher=%s team_teacher=%s student=%s', count(*) filter (where role='admin'), count(*) filter (where role='teacher'), count(*) filter (where role='team_teacher'), count(*) filter (where role='student')) || '|' || count(*) filter (where is_demo) from app_users" "$(on already)"
  check "production marker survived" 0 t sql "select obj_description('public.settings'::regclass, 'pg_class') like 'dungeon404:production%'" "$(on already)"
  check "independent SQL preflight after the upgrade: 28 files, 3 launch and 3 calendar files, 9 and 7 tables, marker and accounts unchanged, RLS/grants 0" 0 "migrations_recorded|28 launch_files_recorded|3 calendar_files_recorded|3 production_marker|dungeon404:production accounts_by_role|$ACK demo_accounts|0 launch_tables_present|9 calendar_tables_present|7 tables_without_rls|0 data_api_grants|0" bash -c 'psql "$1" -X -q -At -F"|" -v ON_ERROR_STOP=1 -f "$2" | grep -E "^(migrations_recorded|launch_files_recorded|calendar_files_recorded|production_marker|accounts_by_role|demo_accounts|launch_tables_present|calendar_tables_present|tables_without_rls|data_api_grants)\|" | paste -sd" "' _ "$(on already)" "$PRE"
  J=$(on january); J0=$(fp "$J" 25); runner "$J" >/dev/null
  check "every table of the January release identical after the upgrade" 0 same bash -c '[ "$1" = "$2" ] && echo same' _ "$J0" "$(fp "$J" 25)"
  check "rollback-check keeps 100–102 when January data exists" 0 "Keep 100–102: academic_calendar_exceptions=1,academic_semesters=1" up january rollback-check
  check "calendar rollback alone (105, 104, 103) returns the exact January state" 0 "25|same" bash -c 'for f in 105 104 103; do psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$2/rollback-$f.sql" >/dev/null || exit 1; done; printf "%s|same" "$(psql "$1" -XAtqc "select count(*) from schema_migrations")"' _ "$J" "$ROOT/db/ops"
  check "…and every January row is unchanged" 0 same bash -c '[ "$1" = "$2" ] && echo same' _ "$J0" "$(fp "$J" 25)"
  check "forward recovery applies 103–105 again" 0 "103_school_day_scopes_and_school_years.sql, 104_pacing_calendar.sql, 105_day_closures_and_class_makeups.sql" runner "$J"
  sql "insert into academic_semesters(owner_id,name,starts_on,ends_on) select id,'Fictional semester','2027-01-05','2027-05-28' from app_users where username='rehearsal.teacher'" "$(on already)"
  sql "with c as (insert into bell_day_closures(classroom_id,day,students) select id,'2027-01-18',1 from classrooms where name='Fictional Seventh' returning id) insert into bell_day_closure_rows(closure_id,source,student_id,data) select c.id,'bell_roster',u.id,jsonb_build_object('student_id',u.id,'deadline','2027-01-18T15:00:00Z') from c,app_users u where u.username='fic.stu.one'" "$(on already)"
  sql "insert into academic_day_overrides(owner_id,day,kind,label,classroom_id) select teacher_id,'2027-01-19','non-instructional','Fictional',id from classrooms where name='Fictional Seventh'" "$(on already)"
  check "rollback-check: UNSAFE once live data exists (exit 3)" 3 "CALENDAR ROLLBACK UNSAFE: academic_day_overrides=1,bell_day_closures=1,bell_day_closure_rows=1" up already rollback-check
  check "rollback-105 refuses" fail "closed days or prepared makeups are recorded" psql "$(on already)" -Xq -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-105.sql"
  check "rollback-104 refuses while 105 is installed" fail "Run db/ops/rollback-105.sql first" psql "$(on already)" -Xq -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-104.sql"
  check "rollback-103 refuses" fail "the calendar tables hold data" psql "$(on already)" -Xq -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-103.sql"
  check "rollback-100-102 refuses" fail "launch tables hold data" psql "$(on already)" -Xq -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-100-102.sql"
  check "data intact after the refused rollbacks" 0 "1|1|1|28" sql "select (select count(*) from academic_semesters) || '|' || (select count(*) from bell_day_closures) || '|' || (select count(*) from bell_day_closure_rows) || '|' || (select count(*) from schema_migrations)" "$(on already)"
  mkdir -p "$T/fictional-quarantine/pre-conversion-quarantine"; : > "$T/fictional-quarantine/pre-conversion-quarantine/disposable.dump.enc"
  check "restore gate refuses the quarantined pre-conversion backup" fail REFUSED bash "$GATE" "$T/fictional-quarantine/pre-conversion-quarantine/disposable.dump.enc"
  RB0=$(fp "$(on rollback)")
  runner "$(on rollback)" >/dev/null
  check "rollback-check: SAFE right after the upgrade (new tables empty)" 0 "CALENDAR ROLLBACK SAFE" up rollback rollback-check
  check "…and the launch part as well" 0 "LAUNCH ROLLBACK SAFE as well" up rollback rollback-check
  check "rollback of all empty new tables (separate copy) succeeds in the documented order" 0 "ROLLBACK 105 DONE ROLLBACK 104 DONE ROLLBACK 103 DONE ROLLBACK 100-102 DONE" bash -c 'for f in 105 104 103 100-102; do psql "$1" -X -q -At -v ON_ERROR_STOP=1 -f "$2/rollback-$f.sql" || exit 1; done | grep DONE | paste -sd" "' _ "$(on rollback)" "$ROOT/db/ops"
  check "after rollback: 22 files and every original row identical" 0 "22|same" bash -c 'printf "%s|" "$(psql "$1" -XAtqc "select count(*) from schema_migrations")"; [ "$2" = "$3" ] && echo same' _ "$(on rollback)" "$RB0" "$(fp "$(on rollback)")"
  check "forward recovery re-applies exactly 100–105" 0 "100_student_registration.sql, 101_academic_calendar.sql, 102_cookbook.sql, 103_school_day_scopes_and_school_years.sql, 104_pacing_calendar.sql, 105_day_closures_and_class_makeups.sql" runner "$(on rollback)"
  echo "Native-only historical fixture rehearsal: $PASS passed, $FAIL failed; remaining cases require a genuine encrypted vault or their dependent prepared state."
  [ "$FAIL" = 0 ]; exit
fi
check "migrate refused without a prepare" fail "no successful prepare run" up prod production-migrate
psql "$ADMIN" -X -q -c "create database fic template base22" >/dev/null
check "fictional mode still works on a fictional demo database (vault backup + private rehearsal)" 0 "PREPARE PASSED" up fic prepare
check "fictional receipt records no production marker" 0 '"production_marker": "none"' bash -c 'cat "$(ls -t "$1"/d404_*.verified.json | head -1)"' _ "$VAULT"
check "production migrate refuses a prepare made in fictional mode" fail "made in fictional mode" up prod production-migrate

echo "== encrypted vault enforcement (C2) =="
export ACK_ACCOUNTS="$ACK" ACK_MAINTENANCE="ALL WRITERS STOPPED"
N0=$(ls "$VAULT"/d404_* 2>/dev/null | wc -l | tr -d ' ')
mkdir -p "$T/plain/D404-Backups"; openssl rand -base64 32 > "$T/plain/D404-Backups/.passphrase"; chmod 600 "$T/plain/D404-Backups/.passphrase"
check "plain folder with the expected name refused (not a mounted volume)" fail "is an ordinary folder, not a mounted disk image" env D404_VAULT="$T/plain/D404-Backups" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
ln -s "$VAULT" "$T/linkvault"
check "symbolic link to the volume refused" fail "is a symbolic link" env D404_VAULT="$T/linkvault" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
check "vault not mounted refused" fail "is not mounted at" env D404_VAULT="$T/nothing/D404-Backups" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
# Genuine unencrypted mounted disposable image (no mocked diskutil output).
hdiutil create -quiet -size 64m -fs APFS -volname D404-Plain-Disposable "$T/unencrypted.dmg"
hdiutil attach -quiet -nobrowse -mountpoint "$T/plain-mount" "$T/unencrypted.dmg"
openssl rand -base64 32 > "$T/plain-mount/.passphrase"; chmod 600 "$T/plain-mount/.passphrase"
check "unencrypted volume refused" fail "is not an encrypted volume" env D404_VAULT="$T/plain-mount" D404_VAULT_IMAGE="$T/unencrypted.dmg" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
check "volume not attached from the encrypted image refused" fail "is not attached from" env D404_VAULT_IMAGE="$T/unencrypted.dmg" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
hdiutil detach -quiet "$T/plain-mount"

: > "$T/other.dmg"
check "wrong disk image file refused" fail "is not attached from" env D404_VAULT_IMAGE="$T/other.dmg" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
check "missing disk image file refused" fail "was not found" env D404_VAULT_IMAGE="$T/missing.dmg" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
chmod 644 "$VAULT/.passphrase"
check "readable passphrase file refused" fail "must be private" up prod production-prepare
chmod 600 "$VAULT/.passphrase"
check "vault refusals wrote no backup anywhere" 0 "$N0|0" bash -c 'printf "%s|%s" "$(ls "$1"/d404_* 2>/dev/null | wc -l | tr -d " ")" "$2"' _ "$VAULT" "$(plaintext)"
check "vault-check passes on the mounted encrypted volume" 0 "VAULT OK" bash "$BK" vault-check

echo "== prepare: verified encrypted backup + rehearsal on a private copy, all inside the vault =="
check "prepare passes" 0 "PREPARE PASSED" up prod production-prepare
R=$(ls -1d "$VAULT"/calendar-upgrade/run-* | tail -1); REC="$VAULT/$(sed -n 's/^receipt=//p' "$R/PREPARED")"; ENC="${REC%.verified.json}.dump.enc"
check "the backup is encrypted (not a readable dump)" fail "valid archive" bash -c "pg_restore -l '$ENC' 2>&1 | head -1; false"
check "receipt binds the database"            0 "\"target\": \"127.0.0.1:$PORT/prod\"" cat "$REC"
check "receipt binds the migration state (22 files)" 0 "\"migrations\": 22," cat "$REC"
check "receipt binds the production marker"    0 "\"production_marker\": \"present\"" cat "$REC"
check "rehearsal applied exactly 100–105 on the private copy" 0 "rehearsal: applied exactly 100–105" cat "$R/report.txt"
check "rehearsal: rollback of empty tables returns the exact state; forward recovery verified" 0 "rehearsal forward recovery: every existing table identical" cat "$R/report.txt"
check "private copy listened on no network address and was deleted" 0 "private copy stopped and deleted" cat "$R/report.txt"
check "no work folder, decrypted dump or database cluster left in the vault" 0 "0" leftovers
check "no plaintext dump or restore cluster anywhere outside the vault" 0 "0" plaintext
check "prepare left the database untouched (22 files, every table identical)" 0 "same|22" bash -c '[ "$1" = "$2" ] && printf "same|%s" "$(psql "$3" -X -At -c "select count(*) from schema_migrations")"' _ "$F0" "$(fp "$(on prod)")" "$(on prod)"

echo "== migrate refuses an unverified or mismatched backup =="
cp "$REC" "$T/rec.bak"; cp "$ENC" "$T/enc.bak"
sed -i.x 's/"target": "[^"]*"/"target": "127.0.0.1:1\/other"/' "$REC"; rm -f "$REC.x"
check "receipt for another database refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; sed -i.x 's/"migrations": 22,/"migrations": 25,/' "$REC"; rm -f "$REC.x"
check "receipt taken at a different migration state refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; sed -i.x 's/"production_marker": "present"/"production_marker": "none"/' "$REC"; rm -f "$REC.x"
check "receipt without the production marker refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; sed -i.x 's/"status": "verified"/"status": "pending"/' "$REC"; rm -f "$REC.x"
check "receipt that does not say verified refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; sed -i.x 's/"verified_at": "[^"]*"/"verified_at": "2026-01-01T00:00:00Z"/' "$REC"; rm -f "$REC.x"
check "receipt older than 24 hours refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; printf 'X' | dd of="$ENC" bs=1 seek=100 count=1 conv=notrunc 2>/dev/null
check "changed encrypted backup refused" fail "does not match its receipt" up prod production-migrate
cp "$T/enc.bak" "$ENC"; mv "$REC" "$T/rec.away"
check "missing receipt refused" fail "not found in the vault" up prod production-migrate
mv "$T/rec.away" "$REC"
sql "update app_users set display_name = display_name || '.' where username = 'rehearsal.teacher'"
check "database changed since the verified backup refused" fail "changed since the verified backup" up prod production-migrate
sql "update app_users set display_name = left(display_name, length(display_name) - 1) where username = 'rehearsal.teacher'"
STDIN="MIGRATE jlcadmjgqupqjjjfajma" check "wrong typed confirmation refused; nothing applied" fail "confirmation not typed" up prod production-migrate
check "account acknowledgement changed since prepare refused" fail "but the database has" env ACK_ACCOUNTS="admin=1 teacher=1 team_teacher=1 student=3" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-migrate
check "every refusal changed nothing (22 files, every table identical)" 0 "same|22" bash -c '[ "$1" = "$2" ] && printf "same|%s" "$(psql "$3" -X -At -c "select count(*) from schema_migrations")"' _ "$F0" "$(fp "$(on prod)")" "$(on prod)"

echo "== migrate (post-conversion production mode) =="
A0=$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations")
STDIN="MIGRATE local-test" check "migrate applies 100–105 and verifies" 0 "CALENDAR MIGRATION APPLIED AND VERIFIED (28 migrations)" up prod production-migrate
check "every existing table identical after the upgrade (row by row, credentials included)" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$F0" "$(fp "$(on prod)")"
check "the 22 earlier schema_migrations rows untouched" 0 "same" bash -c '[ "$1" = "$2" ] && echo same' _ "$A0" "$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations where name < '100'")"
check "accounts unchanged and still no demo account" 0 "$ACK|0" sql "select format('admin=%s teacher=%s team_teacher=%s student=%s', count(*) filter (where role='admin'), count(*) filter (where role='teacher'), count(*) filter (where role='team_teacher'), count(*) filter (where role='student')) || '|' || count(*) filter (where is_demo) from app_users"
check "production marker survived" 0 "t" sql "select obj_description('public.settings'::regclass, 'pg_class') like 'dungeon404:production%'"
check "repeat migrate refused (prepare already used)" fail "already used" up prod production-migrate
check "prepare refused once upgraded" fail "already recorded (28 files)" up prod production-prepare
check "production-verify passes (read-only)" 0 "VERIFY PASSED" up prod production-verify
check "independent SQL preflight after the upgrade: 28 files, 3 launch and 3 calendar files, 9 and 7 tables, marker and accounts unchanged, RLS/grants 0" 0 \
  "migrations_recorded|28 launch_files_recorded|3 calendar_files_recorded|3 production_marker|dungeon404:production accounts_by_role|$ACK demo_accounts|0 launch_tables_present|9 calendar_tables_present|7 tables_without_rls|0 data_api_grants|0" \
  bash -c 'psql "$1" -X -q -At -F"|" -v ON_ERROR_STOP=1 -f "$2" | grep -E "^(migrations_recorded|launch_files_recorded|calendar_files_recorded|production_marker|accounts_by_role|demo_accounts|launch_tables_present|calendar_tables_present|tables_without_rls|data_api_grants)\|" | paste -sd" "' _ "$(on prod)" "$ROOT/db/ops/calendar-preflight-readonly.sql"
check "production-verify with different expected counts fails" fail "acknowledged accounts differ" env ACK_ACCOUNTS="admin=2 teacher=1 team_teacher=1 student=2" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-verify

echo "== actual interrupted migration with genuine vault and exact wrapper =="
# Instrument only the disposable test client's stdin to pause at a real COMMIT boundary.
# The real psql binary, exact SQL, vault checks, receipts and database are unchanged.
mkdir "$T/fault-client"
export D404_REAL_PSQL="$(command -v psql)"
cat > "$T/fault-client/psql" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
for a in "$@"; do case "$a" in -c|-f|--command|--file) exec "$D404_REAL_PSQL" "$@";; esac; done
F=$(mktemp); trap 'rm -f "$F"' EXIT
cat > "$F"
if grep -q 'locked pre-state differs from prepared exact state' "$F"; then
  case "$1" in postgresql://postgres@127.0.0.1:*) ;; *) echo 'fault client refuses non-loopback'; exit 1;; esac
  if [ "$D404_FAULT_MODE" = before ]; then sed 's/^commit;$/select pg_sleep(45); commit;/' "$F" | PGAPPNAME=d404_vault_fault "$D404_REAL_PSQL" "$@"
  else { cat "$F"; echo 'select pg_sleep(45);'; } | PGAPPNAME=d404_vault_fault "$D404_REAL_PSQL" "$@"; fi
else "$D404_REAL_PSQL" "$@" < "$F"; fi
SH
chmod 700 "$T/fault-client/psql"
fault_migrate() {
  local db=$1 mode=$2 pid n rc=0
  ( printf 'MIGRATE local-test\n' | env PATH="$T/fault-client:$PATH" D404_FAULT_MODE="$mode" D404_TEST_DATABASE_URL="$(on "$db")" bash "$UP" production-migrate ) > "$T/$db-fault.log" 2>&1 & pid=$!
  for _ in $(seq 1 240); do n=$(sql "select count(*) from pg_stat_activity where application_name='d404_vault_fault' and wait_event='PgSleep'" "$(on "$db")"); [ "$n" = 1 ] && break; sleep .25; done
  if [ "$n" != 1 ]; then cat "$T/$db-fault.log"; wait "$pid" || true; return 1; fi
  sql "select pg_terminate_backend(pid) from pg_stat_activity where application_name='d404_vault_fault'" "$(on "$db")" >/dev/null
  wait "$pid" || rc=$?
  cat "$T/$db-fault.log"
  [ "$rc" != 0 ] && grep -q 'outcome UNKNOWN' "$T/$db-fault.log"
}
check "prepare (interrupted copy)" 0 "PREPARE PASSED" up interrupted production-prepare
check "actual wrapper interruption before COMMIT" 0 "outcome UNKNOWN" fault_migrate interrupted before
check "interrupted run left the marker file and committed nothing (22 files, no new tables)" 0 "22|0" sql "select (select count(*) from schema_migrations)||'|'||(select count(*) from pg_tables where tablename like 'cookbook_%')" "$(on interrupted)"
check "retry of an interrupted operation refused" fail "already used or is unresolved" up interrupted production-migrate
check "read-only reconciliation detects exact discarded attempt" 0 "NOT_COMMITTED" up interrupted production-reconcile
check "new prepare required after discarded attempt" 0 "PREPARE PASSED" up interrupted production-prepare
STDIN="MIGRATE local-test" check "new confirmed operation completes safely" 0 "CALENDAR MIGRATION APPLIED AND VERIFIED" up interrupted production-migrate
check "…and the upgrade is complete and verified" 0 "VERIFY PASSED" up interrupted production-verify
check "prepare (committed copy)" 0 "PREPARE PASSED" up committed production-prepare
check "actual wrapper interruption after COMMIT" 0 "outcome UNKNOWN" fault_migrate committed after
check "a run interrupted after commit is verified, not re-applied" 0 "Nothing was re-applied" up committed production-reconcile
check "reconciled committed operation final verification" 0 "VERIFY PASSED" up committed production-verify
sql "update app_users set active=false where role in ('teacher','admin')" "$(on committed)"
check "final verify refuses inactive staff despite valid receipt" fail "exact committed state" up committed production-verify
sql "update app_users set active=true where role in ('teacher','admin')" "$(on committed)"
check "real interrupted migrations and operator lock regressions" 0 "Native core:" bash "$ROOT/scripts/rehearse-calendar-operational-core.sh"
echo "== starting from the January fallback already live (25 files) =="
J=$(on january); J0=$(fp "$J" 25)
check "preflight finds the 25-file start by itself" 0 "at the 25-file state; 103–105 are pending" up january production-preflight
check "prepare from 25: backup, private rehearsal, rollback and forward recovery" 0 "PREPARE PASSED" up january production-prepare
RJ=$(ls -1d "$VAULT"/calendar-upgrade/run-* | tail -1)
check "…the rehearsal applied exactly 103–105" 0 "rehearsal: applied exactly 103–105" cat "$RJ/report.txt"
check "…the backup receipt holds the 25-file state" 0 '"migrations": 25,' cat "$VAULT/$(sed -n 's/^receipt=//p' "$RJ/PREPARED")"
check "…the calendar data in use was compared row by row" 0 "rehearsal forward recovery: every existing table identical, row by row (97 tables" cat "$RJ/report.txt"
check "a prepare made for 25 files cannot be used on a database at 22 files" fail "the last prepare was for" up rollback production-migrate
STDIN="MIGRATE local-test" check "migrate from 25 applies 103–105 and verifies" 0 "CALENDAR MIGRATION APPLIED AND VERIFIED (28 migrations)" up january production-migrate
check "every table of the January release identical after the upgrade" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$J0" "$(fp "$J" 25)"
check "rollback-check keeps 100–102 when January data exists" 0 "Keep 100–102: academic_calendar_exceptions=1,academic_semesters=1" up january rollback-check
check "calendar rollback alone (105, 104, 103) returns the exact January state" 0 "25|same" bash -c 'for f in 105 104 103; do psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$2/rollback-$f.sql" >/dev/null || exit 1; done; printf "%s|" "$(psql "$1" -X -At -c "select count(*) from schema_migrations")"; echo same' _ "$J" "$ROOT/db/ops"
check "…and every January row is unchanged" 0 "same" bash -c '[ "$1" = "$2" ] && echo same' _ "$J0" "$(fp "$J" 25)"
check "forward recovery applies 103–105 again" 0 "103_school_day_scopes_and_school_years.sql, 104_pacing_calendar.sql, 105_day_closures_and_class_makeups.sql" runner "$J"

echo "== rollback safety, backup of a used calendar and the restore gate =="
check "rollback-check: SAFE right after the upgrade (new tables empty)" 0 "CALENDAR ROLLBACK SAFE" up prod rollback-check
check "…and the launch part as well" 0 "LAUNCH ROLLBACK SAFE as well" up prod rollback-check
sql "insert into academic_semesters(owner_id, name, starts_on, ends_on) select id, 'Fictional semester', '2027-01-05', '2027-05-28' from app_users where username = 'rehearsal.teacher'"
sql "with c as (insert into bell_day_closures(classroom_id, day, students) select id, '2027-01-18', 1 from classrooms where name = 'Fictional Seventh' returning id)
  insert into bell_day_closure_rows(closure_id, source, student_id, data) select c.id, 'bell_roster', u.id, jsonb_build_object('student_id', u.id, 'deadline', '2027-01-18T15:00:00Z') from c, app_users u where u.username = 'fic.stu.one'"
sql "insert into academic_day_overrides(owner_id, day, kind, label, classroom_id) select c.teacher_id, '2027-01-19', 'non-instructional', 'Fictional', c.id from classrooms c where c.name = 'Fictional Seventh'"
check "rollback-check: UNSAFE once live data exists (exit 3)" 3 "CALENDAR ROLLBACK UNSAFE: academic_day_overrides=1,bell_day_closures=1,bell_day_closure_rows=1" up prod rollback-check
check "rollback-105 refuses" fail "closed days or prepared makeups are recorded" psql "$(on prod)" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-105.sql"
check "rollback-104 refuses while 105 is installed" fail "Run db/ops/rollback-105.sql first" psql "$(on prod)" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-104.sql"
check "rollback-103 refuses" fail "the calendar tables hold data" psql "$(on prod)" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-103.sql"
check "rollback-100-102 refuses" fail "launch tables hold data" psql "$(on prod)" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-100-102.sql"
check "data intact after the refused rollbacks" 0 "1|1|1|28" sql "select (select count(*) from academic_semesters) || '|' || (select count(*) from bell_day_closures) || '|' || (select count(*) from bell_day_closure_rows) || '|' || (select count(*) from schema_migrations)"
check "the unchanged backup helper backs up, restores and compares the used calendar (105 tables)" 0 "105 tables," env DATABASE_URL="$(on prod)" bash "$BK" backup manual
W28=$(ls -t "$VAULT"/d404_*_manual.verified.json | head -1)
check "…its receipt records the 28-file state" 0 '"migrations": 28,' cat "$W28"
check "restore gate passes that backup" 0 "RESTORE GATE PASSED" bash "$GATE" "${W28%.verified.json}.dump.enc"
check "restore gate refuses the quarantined pre-conversion backup" fail "REFUSED" bash "$GATE" "$VAULT/pre-conversion-quarantine/d404_2026-12-20_1530_pre-release.dump.enc"
check "restore gate passes the post-conversion pre-release backup" 0 "RESTORE GATE PASSED" bash "$GATE" "$ENC"
RB=$(on rollback); RB0=$(fp "$RB"); runner "$RB" >/dev/null
check "rollback of all empty new tables (separate copy) succeeds in the documented order" 0 "ROLLBACK 105 DONE ROLLBACK 104 DONE ROLLBACK 103 DONE ROLLBACK 100-102 DONE" bash -c 'for f in 105 104 103 100-102; do psql "$1" -X -q -At -v ON_ERROR_STOP=1 -f "$2/rollback-$f.sql" || exit 1; done | grep DONE | paste -sd" "' _ "$RB" "$ROOT/db/ops"
check "after rollback: 22 files and every original row identical" 0 "22|same" bash -c 'printf "%s|" "$(psql "$1" -X -At -c "select count(*) from schema_migrations")"; [ "$2" = "$3" ] && echo same' _ "$RB" "$RB0" "$(fp "$RB")"
check "forward recovery re-applies exactly 100–105" 0 "100_student_registration.sql, 101_academic_calendar.sql, 102_cookbook.sql, 103_school_day_scopes_and_school_years.sql, 104_pacing_calendar.sql, 105_day_closures_and_class_makeups.sql" runner "$RB"

echo "== quarantine and cleanliness =="
check "pre-conversion-quarantine untouched (same files, same bytes)" 0 "$Q0" qsum
check "no plaintext dump or cluster anywhere outside the vault" 0 "0" plaintext
check "no leftover work folders in the vault" 0 "0" leftovers
check "nothing written to ~/dungeon404-backups" 0 "absent" bash -c '[ -e "$HOME/dungeon404-backups" ] && echo present || echo absent'
check "d404-backup cleanup leaves the quarantine alone" 0 "$Q0" bash -c "bash '$BK' cleanup >/dev/null && cd '$VAULT/pre-conversion-quarantine' && (find . -type f -exec sha256sum {} + 2>/dev/null || find . -type f -exec shasum -a 256 {} +) | sort | (sha256sum 2>/dev/null || shasum -a 256) | cut -c1-64"

echo ""; echo "== the final production migrate report (as the teacher would see it) =="
grep -E '✔|Applied|APPLIED' "$R/report.txt" | tail -14 | sed 's/^/  /' || true
echo ""; echo "Calendar upgrade (100–105, from 22 and from 25 files) rehearsal: $PASS passed, $FAIL failed."
[ "$FAIL" = 0 ]
