#!/usr/bin/env bash
# Dungeon 404 · two-phase database activation for the hosted demo database.
#
# Run by the teacher, on their own computer, from any up-to-date checkout of this repository:
#
#   bash scripts/activate.sh status            # read-only: which phase comes next
#   bash scripts/activate.sh phase1 prepare    # Sprint 17 · backup, restore check, rehearsal   (no hosted writes)
#   bash scripts/activate.sh phase1 migrate    # Sprint 17 · applies 005–010, 050, 060, 070
#   bash scripts/activate.sh phase2 prepare    # Sprint 18 · backup, restore check, rehearsal   (no hosted writes)
#   bash scripts/activate.sh phase2 migrate    # Sprint 18 · applies 011 and 012
#
# Each phase runs from its own PINNED commit, checked out into a separate folder (a git worktree), so the
# branch you have open never decides what reaches the database:
#   Phase 1 = commit 181190b (the approved Sprint 17 upgrade, using its unchanged scripts/hosted-upgrade.sh)
#   Phase 2 = commit 576a381 (the teacher-approved Sprint 18 release now on staging)
# Phase 2 refuses to start until Phase 1 is complete, and each phase needs its own approval.
#
# The connection string is typed at a hidden prompt, kept only in this process, never printed, never written
# to disk. Backups go to ~/dungeon404-backups (outside the repository), readable only by you.
# Needs: PostgreSQL 17 tools (pg_dump, pg_restore, psql, initdb, pg_ctl), git, Node 22.
set -euo pipefail
umask 077

PROJECT_REF=jlcadmjgqupqjjjfajma
OASIS_REF=atizmtqwmhjtdhqqduya
PHASE1_COMMIT=181190ba804827bd7349de73b75e686e5c02ad59
PHASE2_COMMIT=576a381653c7b7a70aac16f865da0566b9fdcd62

BASE_MIGRATIONS="001_dungeon_core.sql,002_live_checkpoint.sql,003_broadcast_room.sql,004_weekly_xp_import.sql"
SPRINT17_MIGRATIONS="$BASE_MIGRATIONS,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql"
# schema_migrations sorts by name, so 011/012 land between 010 and 050
FULL_MIGRATIONS="$BASE_MIGRATIONS,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,011_curriculum_engine.sql,012_mission_timer.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql"
SPRINT17_HASHES="005_season_automation.sql:45241b51b25d 006_classroom_quiet.sql:c0d86b0c135a 007_lesson_library.sql:920a7f8f32ad 008_bell_work.sql:6f15c97e8bcd 009_bell_attendance.sql:5c022f278f58 010_bell_grading.sql:0e49a6d01948 050_hall_of_legends.sql:a4247b276b27 060_crawler_intake.sql:c41a7aadb777 070_account_security.sql:087a416d058d"
PHASE2_HASHES="011_curriculum_engine.sql:750fe6685e9aede9240e491c3ce3f33b81c586b4eb3b9b02b4b09c24755f6cc4 012_mission_timer.sql:6c7610173f761bc8bcc1b5180346dabfe4f08424f327510cf53bf38d9b9f3c60"
PHASE2_TABLES="'curriculum_imports','curriculum_quarters','curriculum_items','curriculum_item_versions','pacing_plans','pacing_entries','curriculum_links','mission_timers'"

ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=${D404_BACKUP_DIR:-$HOME/dungeon404-backups}
TREES=${D404_WORKTREE_DIR:-$HOME/dungeon404-activation}
LOCAL_PORT=${D404_RESTORE_PORT:-55434}

say()  { printf '%s\n' "$*"; }
ok()   { printf '  ✔ %s\n' "$*"; }
die()  { printf '\n  ✘ STOPPED: %s\n  Nothing further was done. Send this message to Claude.\n' "$*" >&2; exit 1; }
q()    { PGCONNECT_TIMEOUT=15 psql "$1" -X -q -At -v ON_ERROR_STOP=1 -c "$2"; }
sha()  { (sha256sum "$1" 2>/dev/null || shasum -a 256 "$1") | cut -d' ' -f1; }

# ---------------------------------------------------------------- shared checks
check_tools() {
  for t in git pg_dump pg_restore psql initdb pg_ctl node npm; do
    command -v "$t" >/dev/null || die "'$t' not found. Install PostgreSQL 17 (macOS: brew install postgresql@17, then add it to PATH), git and Node 22."
  done
  local v; v=$(pg_dump --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')
  [ "$v" -ge 17 ] || die "pg_dump is version $v; version 17 or newer is required for the hosted PostgreSQL 17 server."
  ok "tools: $(pg_dump --version), node $(node --version)"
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

applied() { q "$1" "select coalesce(string_agg(name, ',' order by name), '') from schema_migrations"; }

# Which phase the database is in, from its migration history alone.
phase_of() {
  case "$1" in
    "$BASE_MIGRATIONS")     echo 1 ;;   # Phase 1 is next
    "$SPRINT17_MIGRATIONS") echo 2 ;;   # Phase 1 done, Phase 2 is next
    "$FULL_MIGRATIONS")     echo done ;;
    *)                      echo unknown ;;
  esac
}

# A clean checkout of exactly one commit, in its own folder, with its own dependencies.
pinned_tree() {   # $1 commit, $2 folder name → prints nothing; sets TREE
  local commit=$1; TREE="$TREES/$2"
  git -C "$ROOT" cat-file -e "$commit^{commit}" 2>/dev/null || git -C "$ROOT" fetch -q origin "$commit" \
    || die "commit ${commit:0:7} is not available. Run 'git fetch origin' in $ROOT and try again."
  if [ ! -d "$TREE" ]; then
    mkdir -p "$TREES"
    git -C "$ROOT" worktree add -q --detach "$TREE" "$commit" || die "could not check out ${commit:0:7} into $TREE."
  fi
  [ "$(git -C "$TREE" rev-parse HEAD)" = "$commit" ] || die "$TREE is not at commit ${commit:0:7}. Delete that folder and run again."
  [ -z "$(git -C "$TREE" status --porcelain --untracked-files=no)" ] || die "$TREE has local edits. Delete that folder and run again."
  if [ ! -d "$TREE/node_modules" ]; then
    say "  installing dependencies for ${commit:0:7} (first run only)…"
    (cd "$TREE" && npm ci --no-audit --no-fund --loglevel=error >"$TREES/npm-ci.log" 2>&1) \
      || { tail -5 "$TREES/npm-ci.log" >&2; rm -rf "$TREE/node_modules"; die "npm ci failed in $TREE (full log: $TREES/npm-ci.log)."; }
  fi
  ok "pinned checkout: $TREE at ${commit:0:7}"
}

# ---------------------------------------------------------------- status (read-only)
status() {
  say "== Dungeon 404 · ACTIVATION STATUS (read-only) =="
  command -v psql >/dev/null || die "'psql' not found. Install PostgreSQL 17."
  ask_url
  local m; m=$(applied "$DB")
  case "$(phase_of "$m")" in
    1)    say "  Hosted has 001–004 only."; say "  NEXT: Phase 1 (Sprint 17) → bash scripts/activate.sh phase1 prepare" ;;
    2)    say "  Phase 1 (Sprint 17) is complete: 13 migrations recorded."; say "  NEXT: Phase 2 (Sprint 18), after its separate approval → bash scripts/activate.sh phase2 prepare" ;;
    done) say "  Both phases are complete: all 15 migrations recorded. Nothing to do." ;;
    *)    die "unexpected migration history: '$m'. Do not run either phase." ;;
  esac
}

# ---------------------------------------------------------------- phase 1: Sprint 17 from 181190b
phase1() {
  local step=${1:-}
  case "$step" in prepare|migrate) ;; *) say "usage: bash scripts/activate.sh phase1 prepare|migrate"; exit 2;; esac
  say "== Dungeon 404 · PHASE 1 (Sprint 17) · $step · runs from commit ${PHASE1_COMMIT:0:7} =="
  command -v git >/dev/null || die "'git' not found."
  pinned_tree "$PHASE1_COMMIT" sprint17-181190b
  [ -f "$TREE/scripts/hosted-upgrade.sh" ] || die "scripts/hosted-upgrade.sh is missing at ${PHASE1_COMMIT:0:7}."
  say "  handing over to the approved Sprint 17 script (unchanged) in $TREE:"
  say ""
  exec bash "$TREE/scripts/hosted-upgrade.sh" "$step"
}

# ---------------------------------------------------------------- phase 2: Sprint 18 (011 + 012) from 576a381
check_phase2_files() {   # $1 tree
  local dir="$1/db/migrations" pair f h actual
  for pair in $SPRINT17_HASHES; do
    f=${pair%%:*}; h=${pair##*:}; actual=$(sha "$dir/$f" | cut -c1-12)
    [ "$actual" = "$h" ] || die "$f hash $actual does not match the approved $h."
  done
  for pair in $PHASE2_HASHES; do
    f=${pair%%:*}; h=${pair##*:}; [ -f "$dir/$f" ] || die "$f is missing."
    actual=$(sha "$dir/$f")
    [ "$actual" = "$h" ] || die "$f SHA-256 $actual does not match the approved $h."
  done
  local present; present=$(ls "$dir" | grep -E '\.sql$' | sort | paste -sd, -)
  [ "$present" = "$(echo "$FULL_MIGRATIONS" | tr ',' '\n' | sort | paste -sd, -)" ] || die "unexpected migration files at the pinned commit: $present"
  ok "15 migration files exactly; 011 and 012 match their full SHA-256; the 9 Sprint 17 files are unchanged"
}

# Existing data that Phase 2 must never change: Sprint 17 counts and checksums (students, XP, accounts and
# sign-in credentials, Bell Work responses, published lessons, enrollment, quarter plans).
FINGERPRINT2_SQL="select concat_ws(' ',
  'users=' || (select count(*) from app_users),
  'students=' || (select count(*) from students),
  'classrooms=' || (select count(*) from classrooms),
  'xp_events=' || (select count(*) from xp_events),
  'inventory=' || (select count(*) from inventory),
  'achievements=' || (select count(*) from achievements_earned),
  'content=' || (select count(*) from content),
  'bell_sessions=' || (select count(*) from bell_sessions),
  'bell_responses=' || (select count(*) from bell_responses),
  'lessons=' || (select count(*) from lesson_templates),
  'enrollments=' || (select count(*) from enrollment_history),
  'quarter_plans=' || (select count(*) from quarter_plans),
  'students_md5=' || (select md5(coalesce(string_agg(concat_ws('|', user_id, real_name, crawler_name, classroom_id, xp, lifetime_xp, level, student_code), ',' order by user_id), '')) from students),
  'xp_md5=' || (select md5(coalesce(string_agg(concat_ws('|', id, student_id, delta, resulting_xp), ',' order by id), '')) from xp_events),
  'accounts_md5=' || (select md5(coalesce(string_agg(concat_ws('|', id, role, username, password_hash, is_demo, active, must_change_password), ',' order by id), '')) from app_users),
  'bellwork_md5=' || (select md5(coalesce(string_agg(concat_ws('|', session_id, student_id, original_response, response, submitted_at, revision, status, deadline), ',' order by session_id, student_id), '')) from bell_responses),
  'published_md5=' || (select md5(coalesce(string_agg(concat_ws('|', classroom_id, published::text), ',' order by classroom_id), '')) from classroom_lessons))"
fingerprint2() { q "$1" "$FINGERPRINT2_SQL"; }

security_state() {   # tables without RLS | Data API grants | policies
  q "$1" "select concat_ws('|',
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname<>'schema_migrations'),
    (select count(*) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')),
    (select count(*) from pg_policies where schemaname='public'))"
}

phase2_tables_present() { q "$1" "select count(*) from pg_tables where schemaname='public' and tablename in ($PHASE2_TABLES)"; }

phase2_verify() {   # $1 url, $2 expected fingerprint, $3 label
  [ "$(applied "$1")" = "$FULL_MIGRATIONS" ] || die "$3: migration history is '$(applied "$1")', expected all 15."
  ok "$3: all 15 migrations recorded"
  [ "$(phase2_tables_present "$1")" = 8 ] || die "$3: $(phase2_tables_present "$1") of the 8 new tables exist."
  ok "$3: 8 new tables present"
  local rows; rows=$(q "$1" "select (select count(*) from curriculum_imports)+(select count(*) from curriculum_quarters)+(select count(*) from curriculum_items)+(select count(*) from curriculum_item_versions)+(select count(*) from pacing_plans)+(select count(*) from pacing_entries)+(select count(*) from curriculum_links)+(select count(*) from mission_timers)")
  [ "$rows" = 0 ] || die "$3: the new tables already hold $rows row(s)."
  ok "$3: new tables are empty"
  local s norls grants pols; s=$(security_state "$1"); IFS='|' read -r norls grants pols <<<"$s"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] && [ "$pols" = 0 ] || die "$3: security check failed (tables without RLS=$norls, Data API grants=$grants, policies=$pols)."
  ok "$3: RLS on every table, 0 Data API grants, 0 policies"
  local f; f=$(fingerprint2 "$1")
  [ "$f" = "$2" ] || die "$3: existing records changed. before: $2  after: $f"
  ok "$3: existing records, sign-in credentials, Bell Work and published lessons identical (counts and checksums)"
}

run_migrate2() {   # $1 url → the runner's "Applied migrations:" line, using the pinned checkout's runner
  (cd "$TREE" && env -u AUTO_MIGRATE DATABASE_URL="$1" AUTO_MIGRATE=false npm run -s db:migrate 2>>"$RUN/migrate-stderr.log" | grep '^Applied migrations:')
}

expect_applied() {   # accepts either separator style of the runner
  [ "$1" = "Applied migrations: 011_curriculum_engine.sql, 012_mission_timer.sql" ] || [ "$1" = "Applied migrations: 011_curriculum_engine.sql,012_mission_timer.sql" ]
}

phase2_precheck() {
  local m; m=$(applied "$DB")
  case "$(phase_of "$m")" in
    2) ok "migration history: the 13 Sprint 17 migrations exactly (Phase 1 complete)" ;;
    1) die "Phase 1 (Sprint 17) has not been run yet. Run: bash scripts/activate.sh phase1 prepare" ;;
    done) die "Phase 2 is already complete (all 15 migrations recorded). Nothing to do." ;;
    *) die "unexpected migration history: '$m'." ;;
  esac
  [ "$(phase2_tables_present "$DB")" = 0 ] || die "partial Phase 2 detected: some of the 8 new tables already exist."
  ok "none of the 8 new tables exist yet"
  local nondemo; nondemo=$(q "$DB" "select count(*) from app_users where not is_demo or (username !~ '^demo\.' and role <> 'student')")
  [ "$nondemo" = 0 ] || die "$nondemo non-demo account(s) found. This approval covers fictional data only."
  ok "every account is a fictional demo account"
  local s norls grants pols; s=$(security_state "$DB"); IFS='|' read -r norls grants pols <<<"$s"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] || die "security baseline failed (no RLS=$norls, grants=$grants)."
  ok "security baseline: RLS everywhere, 0 Data API grants"
}

latest_run2() { ls -1d "$WORK"/phase2-* 2>/dev/null | tail -1 || true; }

phase2_prepare() {
  say "== Dungeon 404 · PHASE 2 (Sprint 18) · prepare · runs from commit ${PHASE2_COMMIT:0:7} (read-only on hosted) =="
  check_tools; pinned_tree "$PHASE2_COMMIT" sprint18-576a381; check_phase2_files "$TREE"; ask_url
  mkdir -p "$WORK"; chmod 700 "$WORK"
  RUN="$WORK/phase2-$(date +%Y%m%d-%H%M%S)"; mkdir "$RUN"
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  say "run folder: $RUN"
  phase2_precheck

  local f1 f1b; f1=$(fingerprint2 "$DB")
  say "  hosted fingerprint: $f1"
  pg_dump "$DB" -Fc --no-owner --no-privileges --schema=public -f "$RUN/backup.dump" || die "pg_dump failed."
  chmod 600 "$RUN/backup.dump"
  f1b=$(fingerprint2 "$DB")
  [ "$f1" = "$f1b" ] || die "the hosted data changed during the backup (someone is using the demo). Try again in a quiet moment."
  local nt; nt=$(pg_restore -l "$RUN/backup.dump" | grep -c "TABLE DATA" || true)
  ok "backup written: $(basename "$RUN")/backup.dump ($(du -h "$RUN/backup.dump" | cut -f1), $nt tables of data)"

  # isolated local PostgreSQL 17 cluster: this computer only (127.0.0.1), removed afterwards
  local PGD="$RUN/restore-cluster" SOCK; SOCK=$(mktemp -d /tmp/d404sock.XXXX)
  initdb -D "$PGD" -U postgres -A trust >/dev/null
  pg_ctl -D "$PGD" -o "-p $LOCAL_PORT -k $SOCK -c listen_addresses=127.0.0.1" -l "$RUN/restore-cluster.log" -w start >/dev/null
  trap 'pg_ctl -D "'"$PGD"'" -m fast -w stop >/dev/null 2>&1 || true; rm -rf "'"$SOCK"'" "'"$PGD"'"' EXIT
  local L="postgresql://postgres@127.0.0.1:$LOCAL_PORT/postgres"
  psql "$L" -X -q -c "create database d404restore" -c "create role anon nologin" -c "create role authenticated nologin" >/dev/null
  L="postgresql://postgres@127.0.0.1:$LOCAL_PORT/d404restore"
  psql "$L" -X -q -c "drop schema public cascade" >/dev/null
  pg_restore --no-owner --no-privileges -d "$L" "$RUN/backup.dump" 2>"$RUN/restore-errors.txt" || die "pg_restore reported errors (see $RUN/restore-errors.txt)."
  ok "backup restored into an isolated local PostgreSQL"
  [ "$(fingerprint2 "$L")" = "$f1" ] || die "restored copy does not match hosted. hosted: $f1  restored: $(fingerprint2 "$L")"
  [ "$(applied "$L")" = "$SPRINT17_MIGRATIONS" ] || die "restored copy has a different migration history."
  ok "restored copy matches hosted exactly (counts, checksums and migration history)"

  say "  rehearsal on the restored copy:"
  local a; a=$(run_migrate2 "$L") || die "rehearsal migration failed on the restored copy."
  say "    $a"
  expect_applied "$a" || die "rehearsal applied an unexpected set: $a"
  phase2_verify "$L" "$f1" "rehearsal"
  a=$(run_migrate2 "$L"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "rehearsal: repeat run applies nothing"
  psql "$L" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-curriculum-011-012.sql" >/dev/null || die "rollback rehearsal failed."
  [ "$(applied "$L")" = "$SPRINT17_MIGRATIONS" ] && [ "$(phase2_tables_present "$L")" = 0 ] && [ "$(fingerprint2 "$L")" = "$f1" ] \
    || die "rollback rehearsal did not return the copy to the Sprint 17 state."
  ok "rollback rehearsed: the copy returned to the exact Sprint 17 state"

  printf '%s\n' "$f1" > "$RUN/PREPARED"
  say ""; say "PHASE 2 PREPARE PASSED. Backup verified; 011 and 012 rehearsed (and rolled back) on an exact copy."
  say "Next (in a quiet window, no class using the demo): bash scripts/activate.sh phase2 migrate"
  say "Report: $REPORT"
}

phase2_migrate() {
  say "== Dungeon 404 · PHASE 2 (Sprint 18) · migrate · writes to the hosted demo database =="
  RUN=$(latest_run2); [ -n "$RUN" ] && [ -f "$RUN/PREPARED" ] || die "no successful 'phase2 prepare' run found in $WORK. Run it first."
  local age=$(( $(date +%s) - $(date -r "$RUN/PREPARED" +%s) ))
  [ "$age" -lt 86400 ] || die "the last phase2 prepare is more than 24 hours old. Run it again."
  [ ! -f "$RUN/MIGRATED" ] || die "this prepare run was already used. Run phase2 prepare again."
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  check_tools; pinned_tree "$PHASE2_COMMIT" sprint18-576a381; check_phase2_files "$TREE"; ask_url
  phase2_precheck
  local f1 now; f1=$(cat "$RUN/PREPARED"); now=$(fingerprint2 "$DB")
  [ "$now" = "$f1" ] || die "hosted data changed since the verified backup. Run phase2 prepare again so the backup is current."
  ok "hosted data unchanged since the verified backup ($(basename "$RUN"))"
  if [ "$TARGET" = hosted ]; then
    say ""; say "This applies 011_curriculum_engine and 012_mission_timer to project $PROJECT_REF."
    local c; read -r -p "Type  ACTIVATE $PROJECT_REF  to continue: " c
    [ "$c" = "ACTIVATE $PROJECT_REF" ] || die "confirmation not typed; nothing applied."
  fi
  local t0 a; t0=$(date +%s)
  a=$(run_migrate2 "$DB") || die "the migration run failed. It ran in one transaction, so nothing was applied. Do not retry; send this to Claude."
  say "  $a  ($(( $(date +%s) - t0 )) s)"
  expect_applied "$a" || die "hosted applied an unexpected set: $a"
  phase2_verify "$DB" "$f1" "hosted"
  a=$(run_migrate2 "$DB"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "hosted: repeat run applies nothing"
  touch "$RUN/MIGRATED"
  say ""; say "PHASE 2 APPLIED AND VERIFIED. AUTO_MIGRATE was not changed. No content sync was run."
  say "Rollback, only if needed: while the new tables are empty, psql <connection> -f db/ops/rollback-curriculum-011-012.sql;"
  say "otherwise restore $RUN/backup.dump (see CURRICULUM_WORKFLOW.md §6)."
  say "Report (no secrets in it): $REPORT  — paste it to Claude."
}

phase2() {
  case "${1:-}" in
    prepare) phase2_prepare ;;
    migrate) phase2_migrate ;;
    *) say "usage: bash scripts/activate.sh phase2 prepare|migrate"; exit 2 ;;
  esac
}

case "${1:-}" in
  status) status ;;
  phase1) phase1 "${2:-}" ;;
  phase2) phase2 "${2:-}" ;;
  *) sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
