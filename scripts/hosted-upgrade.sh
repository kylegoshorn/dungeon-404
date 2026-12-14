#!/usr/bin/env bash
# Dungeon 404 · guarded hosted upgrade (docs/HOSTED_UPGRADE_RUNBOOK.md).
#
# Run by the teacher, on their own computer, from the repository checkout of the approved commit.
#   bash scripts/hosted-upgrade.sh prepare   # checks, backup, local restore + fingerprint match, rehearsal
#   bash scripts/hosted-upgrade.sh migrate   # applies the approved migrations with the app's runner, then verifies
#
# The connection string is typed at a hidden prompt, kept only in this process, never printed, never written
# to disk. Backups go to ~/dungeon404-backups (outside the repository), readable only by you.
# Needs: PostgreSQL 17 tools (pg_dump, pg_restore, psql, initdb, pg_ctl), Node 22 and `npm ci` already run.
set -euo pipefail
umask 077   # everything this script writes is readable only by you

PROJECT_REF=jlcadmjgqupqjjjfajma
OASIS_REF=atizmtqwmhjtdhqqduya
APPROVED="005_season_automation.sql:45241b51b25d 006_classroom_quiet.sql:c0d86b0c135a 007_lesson_library.sql:920a7f8f32ad 008_bell_work.sql:6f15c97e8bcd 009_bell_attendance.sql:5c022f278f58 010_bell_grading.sql:0e49a6d01948 050_hall_of_legends.sql:a4247b276b27 060_crawler_intake.sql:c41a7aadb777 070_account_security.sql:087a416d058d"
BASE_MIGRATIONS="001_dungeon_core.sql,002_live_checkpoint.sql,003_broadcast_room.sql,004_weekly_xp_import.sql"
ALL_MIGRATIONS="$BASE_MIGRATIONS,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql"
NEW_TABLES="'season_calendars','season_deliveries','classroom_presentation','lesson_templates','classroom_lessons','classroom_schedules','bell_sessions','bell_roster','bell_responses','bell_response_revisions','bell_attendance','bell_checkins','bell_makeups','grading_policies','bell_evaluations','bell_week_grades','bell_review_flags','grading_batches','bell_suggestions','canvas_exports','recognition_settings','recognition_prefs','weekly_awards','recognition_dismissals','showcase_entries','enrollment_history','student_contacts','roster_imports','quarter_plans'"

ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=${D404_BACKUP_DIR:-$HOME/dungeon404-backups}
LOCAL_PORT=${D404_RESTORE_PORT:-55433}

say()  { printf '%s\n' "$*"; }
ok()   { printf '  ✔ %s\n' "$*"; }
die()  { printf '\n  ✘ STOPPED: %s\n  Nothing further was done. Send this message to Claude.\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------- checks
check_tools() {
  for t in pg_dump pg_restore psql initdb pg_ctl node npm; do command -v "$t" >/dev/null || die "'$t' not found. Install PostgreSQL 17 (macOS: brew install postgresql@17, then add it to PATH) and Node 22."; done
  local v; v=$(pg_dump --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')
  [ "$v" -ge 17 ] || die "pg_dump is version $v; version 17 or newer is required for the hosted PostgreSQL 17 server."
  [ -d "$ROOT/node_modules" ] || die "Run 'npm ci' in $ROOT first."
  ok "tools: $(pg_dump --version), node $(node --version)"
}

check_hashes() {
  local f h actual
  for pair in $APPROVED; do
    f=${pair%%:*}; h=${pair##*:}
    actual=$( (sha256sum "$ROOT/db/migrations/$f" 2>/dev/null || shasum -a 256 "$ROOT/db/migrations/$f") | cut -c1-12)
    [ "$actual" = "$h" ] || die "$f hash $actual does not match the approved $h."
  done
  local extra; extra=$(ls "$ROOT/db/migrations" | grep -E '\.sql$' | grep -vE "^(${BASE_MIGRATIONS//,/|}|${ALL_MIGRATIONS//,/|})$" || true)
  [ -z "$extra" ] || die "unapproved migration file(s) present: $extra"
  ok "the 9 approved migration files match their SHA-256 prefixes; no other pending files"
}

ask_url() {
  if [ -n "${D404_TEST_DATABASE_URL:-}" ]; then   # automated rehearsal only: a LOCAL database, never hosted
    case "$D404_TEST_DATABASE_URL" in *@127.0.0.1:*|*@localhost:*|*@localhost/*|*@127.0.0.1/*) DB="$D404_TEST_DATABASE_URL"; TARGET=local-test; return;; esac
    die "D404_TEST_DATABASE_URL must point at localhost."
  fi
  say ""; say "Paste the Supabase *Session pooler* connection string for project $PROJECT_REF"
  say "(Supabase → Connect → Session pooler, with your database password filled in). Nothing is shown while you paste."
  IFS= read -rs -p "Connection string: " DB; say ""
  case "$DB" in postgres://*|postgresql://*) ;; *) die "that does not look like a postgres:// connection string.";; esac
  case "$DB" in *"$OASIS_REF"*) die "that is the OASIS project. Dungeon 404 must never touch it.";; esac
  case "$DB" in *"$PROJECT_REF"*) ;; *) die "the connection string is not for project $PROJECT_REF.";; esac
  TARGET=hosted
  ok "connection string accepted for project $PROJECT_REF (not displayed)"
}

q() { PGCONNECT_TIMEOUT=15 psql "$1" -X -q -At -v ON_ERROR_STOP=1 -c "$2"; }

# One line describing the data that must never change: counts and checksums of the existing records,
# including account credentials (so existing sign-ins keep working).
FINGERPRINT_SQL="select concat_ws(' ',
  'users=' || (select count(*) from app_users),
  'students=' || (select count(*) from students),
  'classrooms=' || (select count(*) from classrooms),
  'xp_events=' || (select count(*) from xp_events),
  'inventory=' || (select count(*) from inventory),
  'achievements=' || (select count(*) from achievements_earned),
  'live_responses=' || (select count(*) from live_responses),
  'content=' || (select count(*) from content),
  'students_md5=' || (select md5(string_agg(concat_ws('|', user_id, real_name, crawler_name, classroom_id, xp, lifetime_xp, level, student_code), ',' order by user_id)) from students),
  'xp_md5=' || (select md5(string_agg(concat_ws('|', id, student_id, delta, resulting_xp), ',' order by id)) from xp_events),
  'accounts_md5=' || (select md5(string_agg(concat_ws('|', id, role, username, password_hash, is_demo, active), ',' order by id)) from app_users))"
fingerprint() { q "$1" "$FINGERPRINT_SQL"; }

pre_state() {   # migrations|non_demo|new_tables|cols070|no_rls|grants
  q "$1" "select concat_ws('|',
    (select string_agg(name, ',' order by name) from schema_migrations),
    (select count(*) from app_users where not is_demo or (username !~ '^demo\.' and role <> 'student')),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($NEW_TABLES)),
    (select count(*) from information_schema.columns where table_schema='public' and table_name='app_users' and column_name in ('short_code_seen_at','must_change_password','credential_changed_at')),
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname<>'schema_migrations'),
    (select count(*) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')))"
}

post_verify() {   # $1 url, $2 expected fingerprint, $3 label
  local s; s=$(q "$1" "select concat_ws('|',
    (select string_agg(name, ',' order by name) from schema_migrations),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($NEW_TABLES)),
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname<>'schema_migrations'),
    (select count(*) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')),
    (select count(*) from pg_policies where schemaname='public'),
    (select count(*) from information_schema.columns where table_schema='public' and table_name='app_users' and column_name in ('short_code_seen_at','must_change_password','credential_changed_at')),
    (select count(*) from app_users where must_change_password),
    (select count(*) from students),
    (select count(*) from enrollment_history where ended_at is null))")
  IFS='|' read -r migs tables norls grants pols cols forced students enrolled <<<"$s"
  [ "$migs" = "$ALL_MIGRATIONS" ] || die "$3: migration history is '$migs', expected all 13."
  ok "$3: all 13 migrations recorded"
  [ "$tables" = 29 ] || die "$3: $tables of the 29 new tables exist."
  ok "$3: 29 new tables present"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] && [ "$pols" = 0 ] || die "$3: security check failed (tables without RLS=$norls, Data API grants=$grants, policies=$pols)."
  ok "$3: RLS on every table, 0 Data API grants, 0 policies"
  [ "$cols" = 3 ] && [ "$forced" = 0 ] || die "$3: account columns=$cols, forced password changes=$forced."
  ok "$3: 3 account-security columns, 0 forced password changes"
  [ "$students" = "$enrolled" ] || die "$3: $enrolled open enrollments for $students students."
  ok "$3: enrollment backfill $enrolled/$students"
  local f; f=$(fingerprint "$1")
  [ "$f" = "$2" ] || die "$3: existing records changed. before: $2  after: $f"
  ok "$3: existing records and sign-in credentials identical (counts and checksums)"
}

run_migrate() {   # $1 url → prints the runner's "Applied migrations:" line
  (cd "$ROOT" && env -u AUTO_MIGRATE DATABASE_URL="$1" AUTO_MIGRATE=false npm run -s db:migrate 2>>"$RUN/migrate-stderr.log" | grep '^Applied migrations:')
}

latest_run() { ls -1d "$WORK"/run-* 2>/dev/null | tail -1; }

# ---------------------------------------------------------------- prepare
prepare() {
  say "== Dungeon 404 · PREPARE (read-only on hosted; backup; local restore and rehearsal) =="
  check_tools; check_hashes; ask_url
  umask 077; mkdir -p "$WORK"; chmod 700 "$WORK"
  RUN="$WORK/run-$(date +%Y%m%d-%H%M%S)"; mkdir "$RUN"
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  say "run folder: $RUN"

  local st; st=$(pre_state "$DB")
  IFS='|' read -r migs nondemo tables cols norls grants <<<"$st"
  [ "$migs" = "$BASE_MIGRATIONS" ] || die "hosted migration history is '$migs', expected exactly 001–004."
  ok "migration history: 001–004 only"
  [ "$nondemo" = 0 ] || die "$nondemo non-demo account(s) found. This approval covers fictional data only."
  ok "every account is a fictional demo account"
  [ "$tables" = 0 ] && [ "$cols" = 0 ] || die "partial upgrade detected ($tables new tables, $cols new columns)."
  ok "no new tables or columns yet"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] || die "security baseline failed (no RLS=$norls, grants=$grants)."
  ok "security baseline: RLS everywhere, 0 Data API grants"
  psql "$DB" -X -q -A -F' ' -f "$ROOT/db/ops/hosted-precheck.sql" > "$RUN/precheck.txt" || die "pre-check SQL failed."
  ok "pre-check output saved"

  local f1 f1b; f1=$(fingerprint "$DB")
  say "  hosted fingerprint: $f1"
  pg_dump "$DB" -Fc --no-owner --no-privileges --schema=public -f "$RUN/backup.dump" || die "pg_dump failed."
  chmod 600 "$RUN/backup.dump"
  f1b=$(fingerprint "$DB")
  [ "$f1" = "$f1b" ] || die "the hosted data changed during the backup (someone is using the demo). Try again in a quiet moment."
  local nt; nt=$(pg_restore -l "$RUN/backup.dump" | grep -c "TABLE DATA" || true)
  ok "backup written: $(basename "$RUN")/backup.dump ($(du -h "$RUN/backup.dump" | cut -f1), $nt tables of data)"

  # isolated local PostgreSQL 17 cluster: this computer only (127.0.0.1), stopped afterwards
  local PGD="$RUN/restore-cluster" SOCK; SOCK=$(mktemp -d /tmp/d404sock.XXXX)
  initdb -D "$PGD" -U postgres -A trust >/dev/null
  pg_ctl -D "$PGD" -o "-p $LOCAL_PORT -k $SOCK -c listen_addresses=127.0.0.1" -l "$RUN/restore-cluster.log" -w start >/dev/null
  trap 'pg_ctl -D "'"$PGD"'" -m fast -w stop >/dev/null 2>&1 || true; rm -rf "'"$SOCK"'" "'"$PGD"'"' EXIT
  local L="postgresql://postgres@127.0.0.1:$LOCAL_PORT/postgres"
  psql "$L" -X -q -c "create database d404restore" -c "create role anon nologin" -c "create role authenticated nologin" >/dev/null
  L="postgresql://postgres@127.0.0.1:$LOCAL_PORT/d404restore"
  psql "$L" -X -q -c "drop schema public cascade" >/dev/null
  pg_restore --no-owner --no-privileges -d "$L" "$RUN/backup.dump" 2>"$RUN/restore-errors.txt" || die "pg_restore reported errors (see $RUN/restore-errors.txt)."
  ok "backup restored into an isolated local PostgreSQL $(postgres --version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+' | head -1 || echo 17)"
  local f2; f2=$(fingerprint "$L")
  [ "$f2" = "$f1" ] || die "restored copy does not match hosted. hosted: $f1  restored: $f2"
  ok "restored copy matches hosted exactly (counts and checksums)"

  say "  rehearsal on the restored copy:"
  local a; a=$(run_migrate "$L") || die "rehearsal migration failed on the restored copy."
  say "    $a"
  [ "$a" = "Applied migrations: ${ALL_MIGRATIONS#"$BASE_MIGRATIONS,"}" ] || [ "$a" = "Applied migrations: $(echo "${ALL_MIGRATIONS#"$BASE_MIGRATIONS,"}" | sed 's/,/, /g')" ] || die "rehearsal applied an unexpected set: $a"
  post_verify "$L" "$f1" "rehearsal"
  a=$(run_migrate "$L"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "rehearsal: repeat run applies nothing"

  printf '%s\n' "$f1" > "$RUN/PREPARED"
  say ""; say "PREPARE PASSED. Backup verified and the upgrade rehearsed on an exact copy."
  say "Next (in a quiet window, no class using the demo): bash scripts/hosted-upgrade.sh migrate"
  say "Report: $REPORT"
}

# ---------------------------------------------------------------- migrate
migrate_hosted() {
  say "== Dungeon 404 · MIGRATE (writes to the hosted demo database) =="
  RUN=$(latest_run); [ -n "$RUN" ] && [ -f "$RUN/PREPARED" ] || die "no successful 'prepare' run found in $WORK. Run prepare first."
  local age=$(( $(date +%s) - $(date -r "$RUN/PREPARED" +%s) ))
  [ "$age" -lt 86400 ] || die "the last prepare is more than 24 hours old. Run prepare again."
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  check_tools; check_hashes; ask_url
  local f1; f1=$(cat "$RUN/PREPARED")
  local now; now=$(fingerprint "$DB")
  [ "$now" = "$f1" ] || die "hosted data changed since the verified backup. Run prepare again so the backup is current."
  ok "hosted data unchanged since the verified backup ($(basename "$RUN"))"
  [ "$(pre_state "$DB" | cut -d'|' -f1)" = "$BASE_MIGRATIONS" ] || die "hosted migration history changed since prepare."
  if [ "$TARGET" = hosted ]; then
    say ""; say "This applies 005, 006, 007, 008, 009, 010, 050, 060 and 070 to project $PROJECT_REF."
    local c; read -r -p "Type  MIGRATE $PROJECT_REF  to continue: " c
    [ "$c" = "MIGRATE $PROJECT_REF" ] || die "confirmation not typed; nothing applied."
  fi
  local t0 a; t0=$(date +%s)
  a=$(run_migrate "$DB") || die "the migration run failed. It ran in one transaction, so nothing was applied. Do not retry; send this to Claude."
  say "  $a  ($(( $(date +%s) - t0 )) s)"
  post_verify "$DB" "$f1" "hosted"
  a=$(run_migrate "$DB"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "hosted: repeat run applies nothing"
  psql "$DB" -X -q -A -F' ' -f "$ROOT/db/ops/hosted-postcheck.sql" > "$RUN/postcheck.txt" || true
  touch "$RUN/MIGRATED"
  say ""; say "MIGRATION APPLIED AND VERIFIED. AUTO_MIGRATE was not changed. No content sync was run."
  say "Report (no secrets in it): $REPORT  — paste it to Claude."
}

case "${1:-}" in
  prepare) prepare ;;
  migrate) migrate_hosted ;;
  *) say "usage: bash scripts/hosted-upgrade.sh prepare|migrate"; exit 2 ;;
esac
