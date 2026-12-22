#!/usr/bin/env bash
# Dungeon 404 · guarded hosted upgrade for the January 2027 classroom launch: migrations 100, 101 and 102.
# (docs/classroom-experience/PRODUCTION_MIGRATION_100_102.md)
#
# Baseline: the 22 migrations of the release candidate (001–014, 015, 016, 050, 060, 070, 080, 090, 091), i.e. the
# state left by scripts/hosted-upgrade.sh (unchanged, still pinned to exactly those 22 files). If the hosted database
# is still at the 17-file baseline, run that script FIRST from the approved release-candidate commit (ab6e745); the
# runbook shows how. This script applies exactly three additive files on top of the 22 and refuses any other history:
#   100_student_registration (2 tables; enrollment_history reason check widened to add 'registration'),
#   101_academic_calendar (2 tables), 102_cookbook (5 tables). Every new table has RLS on and no Data API grants.
#
# Run by the teacher, on their own computer, from the repository checkout of the approved commit.
#   bash scripts/hosted-upgrade-launch.sh prepare   # checks, backup, local restore + fingerprint match, rehearsal
#   bash scripts/hosted-upgrade-launch.sh migrate   # applies 100–102 with the app's runner, then verifies
#
# Same safeguards as scripts/hosted-upgrade.sh: the connection string is typed at a hidden prompt and never printed
# or saved; backups go to ~/dungeon404-backups (outside the repository), readable only by you; the OASIS project is
# refused. Rehearsal on throwaway local PostgreSQL: bash scripts/rehearse-hosted-upgrade-launch.sh
set -euo pipefail
umask 077

PROJECT_REF=jlcadmjgqupqjjjfajma
OASIS_REF=atizmtqwmhjtdhqqduya
# Applied on hosted by the release-candidate upgrade (SHA-256, first 12 hex): the 17 baseline files and the 5 RC files.
BASELINE_HASHES="001_dungeon_core.sql:1b103f6a3224 002_live_checkpoint.sql:8acc9e9dd67b 003_broadcast_room.sql:183fb2e4bdf3 004_weekly_xp_import.sql:25a2b0faed58 005_season_automation.sql:45241b51b25d 006_classroom_quiet.sql:c0d86b0c135a 007_lesson_library.sql:920a7f8f32ad 008_bell_work.sql:6f15c97e8bcd 009_bell_attendance.sql:5c022f278f58 010_bell_grading.sql:0e49a6d01948 011_curriculum_engine.sql:750fe6685e9a 012_mission_timer.sql:6c7610173f76 013_student_identity_minimization.sql:40e12b1b5438 014_east_time.sql:60ca07de3954 050_hall_of_legends.sql:a4247b276b27 060_crawler_intake.sql:c41a7aadb777 070_account_security.sql:087a416d058d 015_bell_guidance_history.sql:6eafe1d6435a 016_non_bell_attendance.sql:9055ae5755c6 080_student_pin_policy.sql:f9b5b0ec1160 090_ascension_progression.sql:905d5fd550f0 091_ascension_row_security.sql:9a069567ab7a"
# The only files this script may apply.
APPROVED="100_student_registration.sql:9f6c7ae7ddf6 101_academic_calendar.sql:b9e8b8bd27cb 102_cookbook.sql:14ae44f0e40f"
BASE_MIGRATIONS="001_dungeon_core.sql,002_live_checkpoint.sql,003_broadcast_room.sql,004_weekly_xp_import.sql,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,011_curriculum_engine.sql,012_mission_timer.sql,013_student_identity_minimization.sql,014_east_time.sql,015_bell_guidance_history.sql,016_non_bell_attendance.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql,080_student_pin_policy.sql,090_ascension_progression.sql,091_ascension_row_security.sql"
PENDING_MIGRATIONS="100_student_registration.sql,101_academic_calendar.sql,102_cookbook.sql"
ALL_MIGRATIONS="001_dungeon_core.sql,002_live_checkpoint.sql,003_broadcast_room.sql,004_weekly_xp_import.sql,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,011_curriculum_engine.sql,012_mission_timer.sql,013_student_identity_minimization.sql,014_east_time.sql,015_bell_guidance_history.sql,016_non_bell_attendance.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql,080_student_pin_policy.sql,090_ascension_progression.sql,091_ascension_row_security.sql,100_student_registration.sql,101_academic_calendar.sql,102_cookbook.sql"
# Tables the 22-file baseline must already have (46 from 005–070 + 4 from 015–091).
BASE_TABLES="'season_calendars','season_deliveries','classroom_presentation','lesson_templates','classroom_lessons','classroom_schedules','bell_sessions','bell_roster','bell_responses','bell_response_revisions','bell_attendance','bell_checkins','bell_makeups','grading_policies','bell_evaluations','bell_week_grades','bell_review_flags','grading_batches','bell_suggestions','canvas_exports','recognition_settings','recognition_prefs','weekly_awards','recognition_dismissals','showcase_entries','enrollment_history','student_contacts','roster_imports','quarter_plans','curriculum_imports','curriculum_quarters','curriculum_items','curriculum_item_versions','pacing_plans','pacing_entries','curriculum_links','mission_timers','identity_policy','east_time_teams','east_time_teachers','east_time_team_teachers','east_time_members','east_time_reports','east_time_notifications','east_time_mail','east_time_nonces','bell_guidance_revisions','classroom_non_bell_attendance','ascension_progress','ascension_events'"
BASE_TABLE_COUNT=50
# Tables 100–102 create: none may exist before, all must exist after.
NEW_TABLES="'classroom_registration','student_registrations','academic_calendar_exceptions','academic_semesters','cookbook_notes','cookbook_note_versions','cookbook_reflections','cookbook_quarter_lessons','cookbook_sequence_changes'"
NEW_TABLE_COUNT=9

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
  local f h actual pair
  for pair in $BASELINE_HASHES $APPROVED; do
    f=${pair%%:*}; h=${pair##*:}
    [ -f "$ROOT/db/migrations/$f" ] || die "$f is missing from this checkout."
    actual=$( (sha256sum "$ROOT/db/migrations/$f" 2>/dev/null || shasum -a 256 "$ROOT/db/migrations/$f") | cut -c1-12)
    [ "$actual" = "$h" ] || die "$f hash $actual does not match the approved $h."
  done
  local extra; extra=$(ls "$ROOT/db/migrations" | grep -E '\.sql$' | grep -vxE "${ALL_MIGRATIONS//,/|}" || true)
  [ -z "$extra" ] || die "unapproved migration file(s) present: $extra"
  ok "the 22 applied files and the 3 approved launch files match their SHA-256 prefixes; no other migration files"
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

q() { PGCONNECT_TIMEOUT=15 psql "$1" -X -q -At -v ON_ERROR_STOP=1 -c "$2"; }

# Every table that exists before the upgrade: row count and checksum of every row (credentials included).
FP_ROW="md5(to_jsonb(t)::text)"
fingerprint() {
  local sel
  sel=$(q "$1" "select string_agg(format('select %L || ''='' || count(*) || '':'' || coalesce(md5(string_agg(%s, '''' order by %s)), ''-'') from public.%I t', tablename, \$r\$$FP_ROW\$r\$, \$r\$$FP_ROW\$r\$, tablename), ' union all ' order by tablename)
    from pg_tables where schemaname='public' and tablename <> 'schema_migrations' and tablename not in ($NEW_TABLES)")
  [ -n "$sel" ] || die "could not list the existing tables."
  q "$1" "set timezone to 'UTC'; set datestyle to 'ISO, YMD'; set intervalstyle to 'postgres'; set extra_float_digits to 3; select string_agg(x, ' ' order by x) from ($sel) f(x)"
}
tables_in() { printf '%s' "$1" | wc -w | tr -d ' '; }

# East Time teacher portal accounts (role team_teacher) take their username from the teacher's school e-mail, so
# they never start with "demo." even when the team owner is the demo teacher. They are refused like any other
# account the guard counts. The one exception: an explicit acknowledgement of the exact number (from the read-only
# assessment) of portal accounts that are ALL of: is_demo, disabled, without sessions, linked from exactly one East
# Time teacher entry whose owner is a demo.* teacher or admin. They are not changed here; the production
# conversion (npm run prod:convert) removes them with every other demo record.
PORTAL_OK="u.role = 'team_teacher' and u.is_demo and u.username !~ '^demo\.'
  and (select count(*) from east_time_teachers e join app_users o on o.id = e.owner_id
       where e.user_id = u.id and o.is_demo and o.username ~ '^demo\.' and o.role in ('teacher','admin')) = 1"
PORTAL_IDLE="not u.active and not exists (select 1 from sessions x where x.user_id = u.id)"

pre_state() {   # migrations|non_demo|base_tables|new_tables|cols070|pin_column|no_rls|grants|real|portal_linked|portal_ready
  q "$1" "select concat_ws('|',
    (select string_agg(name, ',' order by name) from schema_migrations),
    (select count(*) from app_users where not is_demo or (username !~ '^demo\.' and role <> 'student')),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($BASE_TABLES)),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($NEW_TABLES)),
    (select count(*) from information_schema.columns where table_schema='public' and table_name='app_users' and column_name in ('short_code_seen_at','must_change_password','credential_changed_at')),
    (select count(*) from information_schema.columns where table_schema='public' and table_name='app_users' and column_name='pin_six_digit_at'),
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname<>'schema_migrations'),
    (select count(*) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')),
    (select count(*) from app_users where not is_demo),
    (select count(*) from app_users u where $PORTAL_OK),
    (select count(*) from app_users u where $PORTAL_OK and $PORTAL_IDLE))"
}

check_accounts() {   # $1 label, $2 counted by the guard, $3 not is_demo, $4 portal accounts (linked), $5 of those disabled and idle
  local ack=${ACK_EAST_TIME_PORTAL_ACCOUNTS:-}
  if [ "$2" = 0 ]; then
    [ -z "$ack" ] || die "$1: ACK_EAST_TIME_PORTAL_ACCOUNTS=$ack is set, but there are no East Time portal accounts. Unset it."
    ok "$1: every account is a fictional demo account"; return
  fi
  [ "$3" = 0 ] || die "$1: $2 non-demo account(s) found. This upgrade is approved for the fictional demo database only."
  [ "$4" = "$2" ] || die "$1: $2 non-demo account(s) found ($4 of them East Time portal accounts of the demo teacher). This upgrade is approved for the fictional demo database only."
  [ "$5" = "$4" ] || die "$1: $4 East Time teacher portal account(s) found; $(( $4 - $5 )) still enabled or signed in. Disable each one first (Teams → Teachers → Disable account), then run this again."
  [ -n "$ack" ] || die "$1: $4 East Time teacher portal account(s) found (disabled, created by the demo teacher). They are removed only by the production conversion. If that is intended, run again with ACK_EAST_TIME_PORTAL_ACCOUNTS=$4 in front of the command."
  [ "$ack" = "$4" ] || die "$1: ACK_EAST_TIME_PORTAL_ACCOUNTS=$ack, but $4 East Time teacher portal account(s) were found. Stop and compare with the read-only assessment."
  ok "$1: no non-demo accounts; $4 East Time teacher portal account(s) acknowledged (disabled, no sessions, created by the demo teacher; removed later by the production conversion)"
}

check_baseline() {   # $1 url, $2 label: refuses anything but the exact 22-migration state
  local st migs nondemo base new cols pincol norls grants real portal ready n
  st=$(pre_state "$1")
  IFS='|' read -r migs nondemo base new cols pincol norls grants real portal ready <<<"$st"
  if [ "$migs" != "$BASE_MIGRATIONS" ]; then
    n=$(printf '%s' "$migs" | tr ',' '\n' | grep -c . || true)
    [ "$n" = 17 ] && die "$2: the hosted database is still at the 17-file baseline. Run the release-candidate upgrade (scripts/hosted-upgrade.sh from commit ab6e745) first; see docs/classroom-experience/PRODUCTION_MIGRATION_100_102.md step 1."
    die "$2: migration history is '$migs', expected exactly the 22 release-candidate files."
  fi
  ok "$2: migration history is exactly the 22 release-candidate files"
  check_accounts "$2" "$nondemo" "$real" "$portal" "$ready"
  [ "$base" = "$BASE_TABLE_COUNT" ] && [ "$cols" = 3 ] && [ "$pincol" = 1 ] || die "$2: baseline schema incomplete ($base of $BASE_TABLE_COUNT tables, $cols of 3 account columns, PIN column=$pincol)."
  ok "$2: baseline schema present ($BASE_TABLE_COUNT tables, account-security and PIN columns)"
  [ "$new" = 0 ] || die "$2: $new of the tables from 100–102 exist without a recorded migration. Something ran by hand: compare the history and stop."
  ok "$2: none of the 100, 101, 102 tables exist yet"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] || die "$2: security baseline failed (no RLS=$norls, grants=$grants)."
  ok "$2: security baseline: RLS everywhere, 0 Data API grants"
}

check_applied() {   # $1 the runner's line, $2 label
  [ "$1" = "Applied migrations: $PENDING_MIGRATIONS" ] || [ "$1" = "Applied migrations: ${PENDING_MIGRATIONS//,/, }" ] || die "$2: the runner applied an unexpected set: $1"
  ok "$2: applied exactly 100, 101, 102; none of the 22 earlier migrations ran again"
}

post_verify() {   # $1 url, $2 expected fingerprint, $3 label
  local s migs base new norls grants pols chk
  s=$(q "$1" "select concat_ws('|',
    (select string_agg(name, ',' order by name) from schema_migrations),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($BASE_TABLES)),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($NEW_TABLES)),
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname<>'schema_migrations'),
    (select count(*) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')),
    (select count(*) from pg_policies where schemaname='public'),
    (select count(*) from pg_constraint where conname='enrollment_history_reason_check' and pg_get_constraintdef(oid) like '%registration%' and convalidated))")
  IFS='|' read -r migs base new norls grants pols chk <<<"$s"
  [ "$migs" = "$ALL_MIGRATIONS" ] || die "$3: migration history is '$migs', expected all 25."
  ok "$3: all 25 migrations recorded"
  [ "$base" = "$BASE_TABLE_COUNT" ] && [ "$new" = "$NEW_TABLE_COUNT" ] || die "$3: $base of $BASE_TABLE_COUNT baseline tables and $new of $NEW_TABLE_COUNT new tables exist."
  ok "$3: $BASE_TABLE_COUNT baseline tables kept; 9 new tables (registration, academic calendar, Cookbook)"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] && [ "$pols" = 0 ] || die "$3: security check failed (tables without RLS=$norls, Data API grants=$grants, policies=$pols)."
  ok "$3: RLS on every table (new ones included), 0 Data API grants, 0 policies"
  [ "$chk" = 1 ] || die "$3: the enrollment history reason check was not widened and validated."
  ok "$3: enrollment history reason check widened (adds 'registration') and validated against every existing row"
  local f; f=$(fingerprint "$1")
  [ "$f" = "$2" ] || die "$3: existing records changed (content fingerprint differs)."
  ok "$3: every existing table identical, row by row ($(tables_in "$f") tables, credentials included)"
}

run_migrate() {   # $1 url → prints the runner's "Applied migrations:" line
  (cd "$ROOT" && env -u AUTO_MIGRATE DATABASE_URL="$1" AUTO_MIGRATE=false npm run -s db:migrate 2>>"$RUN/migrate-stderr.log" | grep '^Applied migrations:')
}

latest_run() { ls -1d "$WORK"/run-* 2>/dev/null | tail -1; }

# ---------------------------------------------------------------- prepare
prepare() {
  say "== Dungeon 404 · LAUNCH UPGRADE PREPARE (read-only on hosted; backup; local restore and rehearsal) =="
  check_tools; check_hashes; ask_url
  umask 077; mkdir -p "$WORK"; chmod 700 "$WORK"
  RUN="$WORK/run-$(date +%Y%m%d-%H%M%S)"; mkdir "$RUN"
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  say "run folder: $RUN"

  check_baseline "$DB" "hosted"
  
  local f1 f1b; f1=$(fingerprint "$DB")
  ok "hosted content fingerprint taken ($(tables_in "$f1") tables)"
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
  [ "$f2" = "$f1" ] || die "restored copy does not match hosted (content fingerprint differs)."
  ok "restored copy matches hosted exactly (every table, row by row)"

  say "  rehearsal on the restored copy:"
  check_baseline "$L" "rehearsal copy"
    local a; a=$(run_migrate "$L") || die "rehearsal migration failed on the restored copy."
  say "    $a"
  check_applied "$a" "rehearsal"
  post_verify "$L" "$f1" "rehearsal"
  a=$(run_migrate "$L"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "rehearsal: repeat run applies nothing"

  printf '%s\n' "$f1" > "$RUN/PREPARED"
  say ""; say "PREPARE PASSED. Backup verified and the upgrade rehearsed on an exact copy."
  say "Next (in a quiet window, no class using the demo): bash scripts/hosted-upgrade-launch.sh migrate"
  say "Report: $REPORT"
}

# ---------------------------------------------------------------- migrate
migrate_hosted() {
  say "== Dungeon 404 · LAUNCH UPGRADE MIGRATE (writes to the hosted demo database) =="
  RUN=$(latest_run); [ -n "$RUN" ] && [ -f "$RUN/PREPARED" ] || die "no successful 'prepare' run found in $WORK. Run prepare first."
  [ ! -f "$RUN/MIGRATED" ] || die "the last prepare was already used by a migrate run. Run prepare again."
  local age=$(( $(date +%s) - $(date -r "$RUN/PREPARED" +%s) ))
  [ "$age" -lt 86400 ] || die "the last prepare is more than 24 hours old. Run prepare again."
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  check_tools; check_hashes; ask_url
  local f1; f1=$(cat "$RUN/PREPARED")
  local now; now=$(fingerprint "$DB")
  [ "$now" = "$f1" ] || die "hosted data changed since the verified backup. Run prepare again so the backup is current."
  ok "hosted data unchanged since the verified backup ($(basename "$RUN"))"
  check_baseline "$DB" "hosted (re-checked before writing)"
  if [ "$TARGET" = hosted ]; then
    say ""; say "This applies 100, 101 and 102 (and nothing else) to project $PROJECT_REF."
    local c; read -r -p "Type  MIGRATE $PROJECT_REF  to continue: " c
    [ "$c" = "MIGRATE $PROJECT_REF" ] || die "confirmation not typed; nothing applied."
  fi
  local t0 a; t0=$(date +%s)
  a=$(run_migrate "$DB") || die "the migration run failed. It ran in one transaction, so nothing was applied. Do not retry; send this to Claude."
  say "  $a  ($(( $(date +%s) - t0 )) s)"
  check_applied "$a" "hosted"
  post_verify "$DB" "$f1" "hosted"
  a=$(run_migrate "$DB"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "hosted: repeat run applies nothing"
  psql "$DB" -X -q -A -F' ' -f "$ROOT/db/ops/rc-hosted-postcheck.sql" > "$RUN/postcheck.txt" 2>/dev/null || true
  touch "$RUN/MIGRATED"
  say ""; say "LAUNCH MIGRATION APPLIED AND VERIFIED (25 migrations). AUTO_MIGRATE was not changed. No content sync was run."
  say "Report (no secrets in it): $REPORT  — paste it to Claude."
}

case "${1:-}" in
  prepare) prepare ;;
  migrate) migrate_hosted ;;
  *) say "usage: bash scripts/hosted-upgrade-launch.sh prepare|migrate"; exit 2 ;;
esac
