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
#   bash scripts/activate.sh phase3 prepare    # 013 + 014 · backup, restore check, rehearsal   (no hosted writes)
#   bash scripts/activate.sh phase3 migrate    # 013 + 014 · applies 013 and 014 ONLY (separate approval)
#
# Each phase runs from its own PINNED commit, checked out into a separate folder (a git worktree), so the
# branch you have open never decides what reaches the database:
#   Phase 1 = commit 181190b (the approved Sprint 17 upgrade, using its unchanged scripts/hosted-upgrade.sh)
#   Phase 2 = commit 576a381 (the teacher-approved Sprint 18 release now on staging) — 011 + 012, nothing else
#   Phase 3 = commit b38c650 (student-name minimization 013 + East Time 014), after Phase 2 only
# Each phase refuses to start until the previous one is complete, and each phase needs its own approval.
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
PHASE3_COMMIT=b38c6502b5203729550461d83e2078c6a61efee7

BASE_MIGRATIONS="001_dungeon_core.sql,002_live_checkpoint.sql,003_broadcast_room.sql,004_weekly_xp_import.sql"
SPRINT17_MIGRATIONS="$BASE_MIGRATIONS,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql"
# schema_migrations sorts by name, so 011/012 land between 010 and 050
FULL_MIGRATIONS="$BASE_MIGRATIONS,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,011_curriculum_engine.sql,012_mission_timer.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql"
SPRINT17_HASHES="005_season_automation.sql:45241b51b25d 006_classroom_quiet.sql:c0d86b0c135a 007_lesson_library.sql:920a7f8f32ad 008_bell_work.sql:6f15c97e8bcd 009_bell_attendance.sql:5c022f278f58 010_bell_grading.sql:0e49a6d01948 050_hall_of_legends.sql:a4247b276b27 060_crawler_intake.sql:c41a7aadb777 070_account_security.sql:087a416d058d"
PHASE2_HASHES="011_curriculum_engine.sql:750fe6685e9aede9240e491c3ce3f33b81c586b4eb3b9b02b4b09c24755f6cc4 012_mission_timer.sql:6c7610173f761bc8bcc1b5180346dabfe4f08424f327510cf53bf38d9b9f3c60"
# Phase 3 history: 013/014 sort between 012 and 050
PHASE3_MIGRATIONS="${FULL_MIGRATIONS/012_mission_timer.sql,/012_mission_timer.sql,013_student_identity_minimization.sql,014_east_time.sql,}"
PHASE3_HASHES="013_student_identity_minimization.sql:40e12b1b5438587392b5f6620a2a5fab8060c764a38cf735d93e7183ae73c54d 014_east_time.sql:60ca07de39540ff914bc683f80bb11fcfbaab7cc70ecbffbfd55f648c9e47560"
PHASE3_TABLES="'identity_policy','east_time_teams','east_time_teachers','east_time_team_teachers','east_time_members','east_time_reports','east_time_notifications','east_time_mail','east_time_nonces'"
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
  local v min=17; v=$(pg_dump --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')
  # Automated LOCAL rehearsal only (never hosted): PostgreSQL 16 tools may stand in.
  [ -n "${D404_TEST_DATABASE_URL:-}" ] && [ -n "${D404_REHEARSAL_PG16:-}" ] && min=16
  [ "$v" -ge "$min" ] || die "pg_dump is version $v; version 17 or newer is required for the hosted PostgreSQL 17 server."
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
    "$FULL_MIGRATIONS")     echo 3 ;;   # Phase 2 done, Phase 3 (013 + 014) is next
    "$PHASE3_MIGRATIONS")   echo done ;;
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
    3)    say "  Phases 1 and 2 are complete: all 15 migrations recorded."; say "  NEXT: Phase 3 (013 + 014), only after its separate approval → bash scripts/activate.sh phase3 prepare" ;;
    done) say "  All three phases are complete: 17 migrations recorded. Nothing to do." ;;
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

# Existing data that Phase 2 must never change: the CONTENTS of every existing table (students, XP history, accounts
# and sign-in credentials, Bell Work questions, responses and revisions, attendance, daily and weekly grades, published
# lessons, enrollment history, …), not just row counts. One token per table: name=rows:digest, where the digest is the
# md5 of the sorted md5s of each whole row. Sorting by row hash (not text) and fixing the session's time zone and date
# style make the result independent of the server's collation and settings, so a local restore compares exactly.
fingerprint2() {
  local sel; sel=$(q "$1" "select string_agg(format('select %L || ''='' || count(*) || '':'' || coalesce(md5(string_agg(md5(t::text), '''' order by md5(t::text))), ''-'') from public.%I t', tablename, tablename), ' union all ' order by tablename)
    from pg_tables where schemaname='public' and tablename <> 'schema_migrations' and tablename not in ($PHASE2_TABLES)")
  [ -n "$sel" ] || die "could not list the existing tables."
  q "$1" "set timezone to 'UTC'; set datestyle to 'ISO, YMD'; set intervalstyle to 'postgres'; set extra_float_digits to 3; select string_agg(x, ' ' order by x) from ($sel) f(x)"
}
fp_summary() {   # "<n> tables, <m> rows, digest <md5>"
  local n=0 r=0 tok
  for tok in $1; do n=$((n+1)); tok=${tok#*=}; r=$((r+${tok%%:*})); done
  printf '%s tables, %s rows, digest %s' "$n" "$r" "$(printf '%s' "$1" | (md5sum 2>/dev/null || md5 -q) | cut -c1-12)"
}
fp_diff() {   # names of the tables whose token differs
  local a b; a=$(mktemp) b=$(mktemp)
  printf '%s\n' $1 | sort > "$a"; printf '%s\n' $2 | sort > "$b"
  comm -3 "$a" "$b" | sed -E 's/^[[:space:]]+//; s/=.*//' | sort -u | paste -sd, -
  rm -f "$a" "$b"
}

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
  [ "$f" = "$2" ] || die "$3: existing records changed in: $(fp_diff "$2" "$f")."
  ok "$3: every existing table identical, row by row ($(fp_summary "$f"))"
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
    3|done) die "Phase 2 is already complete (all 15 migrations recorded). Nothing to do." ;;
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
  say "  hosted fingerprint: $(fp_summary "$f1")"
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
  local f2; f2=$(fingerprint2 "$L")
  [ "$f2" = "$f1" ] || die "restored copy does not match hosted in: $(fp_diff "$f1" "$f2")."
  [ "$(applied "$L")" = "$SPRINT17_MIGRATIONS" ] || die "restored copy has a different migration history."
  ok "restored copy matches hosted exactly, row by row, plus migration history ($(fp_summary "$f2"))"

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

# ---------------------------------------------------------------- phase 3: 013 + 014 from b38c650
check_phase3_files() {   # $1 tree: the 15 approved files unchanged + 013/014 exact; nothing else
  local dir="$1/db/migrations" pair f h actual
  for pair in $SPRINT17_HASHES; do
    f=${pair%%:*}; h=${pair##*:}; actual=$(sha "$dir/$f" | cut -c1-12)
    [ "$actual" = "$h" ] || die "$f hash $actual does not match the approved $h."
  done
  for pair in $PHASE2_HASHES $PHASE3_HASHES; do
    f=${pair%%:*}; h=${pair##*:}; [ -f "$dir/$f" ] || die "$f is missing."
    actual=$(sha "$dir/$f"); [ "$actual" = "$h" ] || die "$f SHA-256 $actual does not match the approved $h."
  done
  local present; present=$(ls "$dir" | grep -E '\.sql$' | sort | paste -sd, -)
  [ "$present" = "$(echo "$PHASE3_MIGRATIONS" | tr ',' '\n' | sort | paste -sd, -)" ] || die "unexpected migration files at the pinned commit: $present"
  ok "17 migration files exactly; 011, 012, 013 and 014 match their full SHA-256; the 9 Sprint 17 files are unchanged"
}

# Like fingerprint2, for Phase 3: every existing table's CONTENTS, row by row. Rows are hashed as JSON without the
# two new (empty) student name columns, so adding them is not a change; the 9 new tables are excluded.
fingerprint3() {
  local sel; sel=$(q "$1" "select string_agg(format('select %L || ''='' || count(*) || '':'' || coalesce(md5(string_agg(md5((to_jsonb(t) - ''first_name'' - ''last_initial'')::text), '''' order by md5((to_jsonb(t) - ''first_name'' - ''last_initial'')::text))), ''-'') from public.%I t', tablename, tablename), ' union all ' order by tablename)
    from pg_tables where schemaname='public' and tablename <> 'schema_migrations' and tablename not in ($PHASE3_TABLES)")
  [ -n "$sel" ] || die "could not list the existing tables."
  q "$1" "set timezone to 'UTC'; set datestyle to 'ISO, YMD'; set intervalstyle to 'postgres'; set extra_float_digits to 3; select string_agg(x, ' ' order by x) from ($sel) f(x)"
}
phase3_tables_present() { q "$1" "select count(*) from pg_tables where schemaname='public' and tablename in ($PHASE3_TABLES)"; }

phase3_verify() {   # $1 url, $2 expected fingerprint, $3 label
  [ "$(applied "$1")" = "$PHASE3_MIGRATIONS" ] || die "$3: migration history is '$(applied "$1")', expected the 17 files."
  ok "$3: all 17 migrations recorded"
  [ "$(phase3_tables_present "$1")" = 9 ] || die "$3: $(phase3_tables_present "$1") of the 9 new tables exist."
  local rows; rows=$(q "$1" "select (select count(*) from identity_policy)+(select count(*) from east_time_teams)+(select count(*) from east_time_teachers)+(select count(*) from east_time_team_teachers)+(select count(*) from east_time_members)+(select count(*) from east_time_reports)+(select count(*) from east_time_notifications)+(select count(*) from east_time_mail)+(select count(*) from east_time_nonces)")
  [ "$rows" = 0 ] || die "$3: the new tables already hold $rows row(s)."
  ok "$3: 9 new tables present and empty (no legacy opt-out, no East Time data, email sending off)"
  [ "$(q "$1" "select count(*) from information_schema.columns where table_schema='public' and table_name='students' and column_name in ('first_name','last_initial')")" = 2 ] || die "$3: students.first_name/last_initial missing."
  [ "$(q "$1" "select count(*) from students where first_name is not null or last_initial is not null")" = 0 ] || die "$3: structured name columns are not empty."
  ok "$3: students.first_name and last_initial added, empty (existing names untouched)"
  q "$1" "select pg_get_constraintdef(oid) from pg_constraint where conname='app_users_role_check'" | grep -q team_teacher || die "$3: app_users role check does not allow team_teacher."
  [ "$(q "$1" "select count(*) from app_users where role='team_teacher'")" = 0 ] || die "$3: team_teacher accounts already exist."
  ok "$3: role check allows the read-only team_teacher role; no such accounts yet"
  local s norls grants pols; s=$(security_state "$1"); IFS='|' read -r norls grants pols <<<"$s"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] && [ "$pols" = 0 ] || die "$3: security check failed (tables without RLS=$norls, Data API grants=$grants, policies=$pols)."
  ok "$3: RLS on every table, 0 Data API grants, 0 policies"
  local f; f=$(fingerprint3 "$1")
  [ "$f" = "$2" ] || die "$3: existing records changed in: $(fp_diff "$2" "$f")."
  ok "$3: every existing table identical, row by row ($(fp_summary "$f"))"
}

expect_applied3() {
  [ "$1" = "Applied migrations: 013_student_identity_minimization.sql, 014_east_time.sql" ] || [ "$1" = "Applied migrations: 013_student_identity_minimization.sql,014_east_time.sql" ]
}

phase3_precheck() {
  local m; m=$(applied "$DB")
  case "$(phase_of "$m")" in
    3) ok "migration history: the 15 Phase 1 + Phase 2 migrations exactly" ;;
    1|2) die "Phase 1 and Phase 2 must be complete first. Run: bash scripts/activate.sh status" ;;
    done) die "Phase 3 is already complete (all 17 migrations recorded). Nothing to do." ;;
    *) die "unexpected migration history: '$m'." ;;
  esac
  [ "$(phase3_tables_present "$DB")" = 0 ] || die "partial Phase 3 detected: some of the 9 new tables already exist."
  [ "$(q "$DB" "select count(*) from information_schema.columns where table_schema='public' and table_name='students' and column_name in ('first_name','last_initial')")" = 0 ] || die "partial Phase 3 detected: students.first_name already exists."
  ok "none of the Phase 3 tables or columns exist yet"
  local nondemo; nondemo=$(q "$DB" "select count(*) from app_users where not is_demo or (username !~ '^demo\.' and role <> 'student')")
  [ "$nondemo" = 0 ] || die "$nondemo non-demo account(s) found. This approval covers fictional data only."
  ok "every account is a fictional demo account"
  local s norls grants pols; s=$(security_state "$DB"); IFS='|' read -r norls grants pols <<<"$s"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] || die "security baseline failed (no RLS=$norls, grants=$grants)."
  ok "security baseline: RLS everywhere, 0 Data API grants"
}

latest_run3() { ls -1d "$WORK"/phase3-* 2>/dev/null | tail -1 || true; }

phase3_prepare() {
  say "== Dungeon 404 · PHASE 3 (013 + 014) · prepare · runs from commit ${PHASE3_COMMIT:0:7} (read-only on hosted) =="
  check_tools; pinned_tree "$PHASE3_COMMIT" phase3-b38c650; check_phase3_files "$TREE"; ask_url
  mkdir -p "$WORK"; chmod 700 "$WORK"
  RUN="$WORK/phase3-$(date +%Y%m%d-%H%M%S)"; mkdir "$RUN"
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  say "run folder: $RUN"
  phase3_precheck

  local f1 f1b; f1=$(fingerprint3 "$DB")
  say "  hosted fingerprint: $(fp_summary "$f1")"
  pg_dump "$DB" -Fc --no-owner --no-privileges --schema=public -f "$RUN/backup.dump" || die "pg_dump failed."
  chmod 600 "$RUN/backup.dump"
  f1b=$(fingerprint3 "$DB")
  [ "$f1" = "$f1b" ] || die "the hosted data changed during the backup (someone is using the demo). Try again in a quiet moment."
  local nt; nt=$(pg_restore -l "$RUN/backup.dump" | grep -c "TABLE DATA" || true)
  ok "backup written: $(basename "$RUN")/backup.dump ($(du -h "$RUN/backup.dump" | cut -f1), $nt tables of data)"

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
  local f2; f2=$(fingerprint3 "$L")
  [ "$f2" = "$f1" ] || die "restored copy does not match hosted in: $(fp_diff "$f1" "$f2")."
  [ "$(applied "$L")" = "$FULL_MIGRATIONS" ] || die "restored copy has a different migration history."
  ok "restored copy matches hosted exactly, row by row, plus migration history ($(fp_summary "$f2"))"

  say "  rehearsal on the restored copy:"
  local a; a=$(run_migrate2 "$L") || die "rehearsal migration failed on the restored copy."
  say "    $a"
  expect_applied3 "$a" || die "rehearsal applied an unexpected set: $a"
  phase3_verify "$L" "$f1" "rehearsal"
  a=$(run_migrate2 "$L"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "rehearsal: repeat run applies nothing"
  psql "$L" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-013-014.sql" >/dev/null || die "rollback rehearsal failed."
  [ "$(applied "$L")" = "$FULL_MIGRATIONS" ] && [ "$(phase3_tables_present "$L")" = 0 ] && [ "$(fingerprint3 "$L")" = "$f1" ] \
    || die "rollback rehearsal did not return the copy to the Phase 2 state."
  ok "rollback rehearsed: the copy returned to the exact Phase 2 state"

  printf '%s\n' "$f1" > "$RUN/PREPARED"
  say ""; say "PHASE 3 PREPARE PASSED. Backup verified; 013 and 014 rehearsed (and rolled back) on an exact copy."
  say "Next (in a quiet window, no class using the demo): bash scripts/activate.sh phase3 migrate"
  say "Report: $REPORT"
}

phase3_migrate() {
  say "== Dungeon 404 · PHASE 3 (013 + 014) · migrate · writes to the hosted demo database =="
  RUN=$(latest_run3); [ -n "$RUN" ] && [ -f "$RUN/PREPARED" ] || die "no successful 'phase3 prepare' run found in $WORK. Run it first."
  local age=$(( $(date +%s) - $(date -r "$RUN/PREPARED" +%s) ))
  [ "$age" -lt 86400 ] || die "the last phase3 prepare is more than 24 hours old. Run it again."
  [ ! -f "$RUN/MIGRATED" ] || die "this prepare run was already used. Run phase3 prepare again."
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  check_tools; pinned_tree "$PHASE3_COMMIT" phase3-b38c650; check_phase3_files "$TREE"; ask_url
  phase3_precheck
  local f1 now; f1=$(cat "$RUN/PREPARED"); now=$(fingerprint3 "$DB")
  [ "$now" = "$f1" ] || die "hosted data changed since the verified backup. Run phase3 prepare again so the backup is current."
  ok "hosted data unchanged since the verified backup ($(basename "$RUN"))"
  if [ "$TARGET" = hosted ]; then
    say ""; say "This applies 013_student_identity_minimization and 014_east_time to project $PROJECT_REF."
    local c; read -r -p "Type  ACTIVATE 013 014 $PROJECT_REF  to continue: " c
    [ "$c" = "ACTIVATE 013 014 $PROJECT_REF" ] || die "confirmation not typed; nothing applied."
  fi
  local t0 a; t0=$(date +%s)
  a=$(run_migrate2 "$DB") || die "the migration run failed. It ran in one transaction, so nothing was applied. Do not retry; send this to Claude."
  say "  $a  ($(( $(date +%s) - t0 )) s)"
  expect_applied3 "$a" || die "hosted applied an unexpected set: $a"
  phase3_verify "$DB" "$f1" "hosted"
  a=$(run_migrate2 "$DB"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "hosted: repeat run applies nothing"
  touch "$RUN/MIGRATED"
  say ""; say "PHASE 3 APPLIED AND VERIFIED. AUTO_MIGRATE was not changed. East Time email sending is OFF."
  say "Rollback, only if needed and before anyone uses East Time or structured names: psql <connection> -f db/ops/rollback-013-014.sql;"
  say "otherwise restore $RUN/backup.dump (see docs/ACTIVATION_PHASE3.md)."
  say "Report (no secrets in it): $REPORT  — paste it to Claude."
}

phase3() {
  case "${1:-}" in
    prepare) phase3_prepare ;;
    migrate) phase3_migrate ;;
    *) say "usage: bash scripts/activate.sh phase3 prepare|migrate"; exit 2 ;;
  esac
}

case "${1:-}" in
  status) status ;;
  phase1) phase1 "${2:-}" ;;
  phase2) phase2 "${2:-}" ;;
  phase3) phase3 "${2:-}" ;;
  *) sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
