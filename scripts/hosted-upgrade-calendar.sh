#!/usr/bin/env bash
# Dungeon 404 · guarded upgrade for the CALENDAR release candidate: brings the converted production database to
# migration 105. (docs/academic-calendar/UPGRADE_100_105.md)
#
# scripts/hosted-upgrade-launch.sh (100–102 only) stays unchanged: it belongs to the approved January fallback and
# refuses to run from this checkout, because it finds the three calendar files. Use one or the other, never both at once.
#
# Two starting points, found by reading the recorded history and never typed in:
#   START 22   the January launch files were never applied:   applies 100, 101, 102, 103, 104 and 105 in one transaction;
#   START 25   the January fallback is already live:           applies 103, 104 and 105 in one transaction.
# Every other history is refused.
#
# PRODUCTION (post-conversion) MODE, on the teacher's Mac, from a checkout of the approved commit:
#   bash scripts/hosted-upgrade-calendar.sh production-preflight   # READ-ONLY: identity, migration state, marker, accounts
#   ACK_ACCOUNTS="…" bash scripts/hosted-upgrade-calendar.sh production-prepare
#                         # encrypted, restore-verified backup in the vault + full rehearsal on a private copy in the vault
#   ACK_ACCOUNTS="…" bash scripts/hosted-upgrade-calendar.sh production-migrate   # typed confirmation
#   bash scripts/hosted-upgrade-calendar.sh production-verify      # receipt-bound, read-only final operational check
#   bash scripts/hosted-upgrade-calendar.sh production-diagnostic  # unbound read-only diagnostic, never final verification
#   bash scripts/hosted-upgrade-calendar.sh production-reconcile   # read-only recovery decision, never re-applies
#   bash scripts/hosted-upgrade-calendar.sh rollback-check         # READ-ONLY: is a schema rollback still safe?
# FICTIONAL MODE (fictional demo databases and local rehearsal only): `prepare` / `migrate`.
#
# Safeguards: the same as the launch script (hidden prompt for the connection string; exact project identity; full SHA-256
# of every migration file; READ ONLY transactions for every check; encrypted vault only; the rehearsal copy listens on no
# network port; the receipt is bound to database, migration state, marker and current contents; the quarantine is never touched).
# Rehearsal on throwaway local PostgreSQL with fictional data: bash scripts/rehearse-hosted-upgrade-calendar.sh
set -euo pipefail
umask 077

PROJECT_REF=jlcadmjgqupqjjjfajma
OASIS_REF=atizmtqwmhjtdhqqduya
# Full SHA-256 of the 22 files applied on production (identical to the approved production baseline ab6e745)…
BASELINE_HASHES="001_dungeon_core.sql:1b103f6a3224d806d535d749545985b5bc969dd9d40708206419fe5936d6893a
002_live_checkpoint.sql:8acc9e9dd67ba00e3a6b966a53d070a3f50cc2a427dbdad1cfd19195e140b55f
003_broadcast_room.sql:183fb2e4bdf31d4dc0d398585820e37f52415b84a6b52dfee33afa56b1309263
004_weekly_xp_import.sql:25a2b0faed585b2496fe8c5d8016c8f6ec030808d0c123ed8f2fd02da7744d15
005_season_automation.sql:45241b51b25dbae10aa60b9739641d086f718a62615ca2f1404b87e0e4f032e6
006_classroom_quiet.sql:c0d86b0c135a34d365299b127170b7a68db8a4841e5b6621d8f330401520ec2a
007_lesson_library.sql:920a7f8f32ad3a2bbb4e95c2b26ef43fc9f3dbcc61b1004cbcb2a9f2049b2a21
008_bell_work.sql:6f15c97e8bcdc1133d47385c7ca6606181cb21c9c8acfc4f38837dbee443783d
009_bell_attendance.sql:5c022f278f5807801af7aca56198d95af556b87ff7555ade03b2be65a4f44de9
010_bell_grading.sql:0e49a6d019489cefc41a7835359c755c8e266dbcee22f8063349c41b28727056
011_curriculum_engine.sql:750fe6685e9aede9240e491c3ce3f33b81c586b4eb3b9b02b4b09c24755f6cc4
012_mission_timer.sql:6c7610173f761bc8bcc1b5180346dabfe4f08424f327510cf53bf38d9b9f3c60
013_student_identity_minimization.sql:40e12b1b5438587392b5f6620a2a5fab8060c764a38cf735d93e7183ae73c54d
014_east_time.sql:60ca07de39540ff914bc683f80bb11fcfbaab7cc70ecbffbfd55f648c9e47560
015_bell_guidance_history.sql:6eafe1d6435a6e22d6aa68398c4c3883d931f1de64300d867979be398b11aa8b
016_non_bell_attendance.sql:9055ae5755c6d19bd751c02f24ac2177427dbe266078f68abf65b4c87ada45fe
050_hall_of_legends.sql:a4247b276b277f579ac0a7803b7ed413a5e3ee94b52de7251859761dfdf3b07d
060_crawler_intake.sql:c41a7aadb77767edaa212e55ff8bb6471a66645b54f7fc579f7c5a8edd847f6b
070_account_security.sql:087a416d058dac9421afe95d4dc90794843efe6190ede9cf4963ac292409e74d
080_student_pin_policy.sql:f9b5b0ec116049e62319e8fb1df55af6b884aafa932529ae85d96c3f6b0b5e91
090_ascension_progression.sql:905d5fd550f09f1ab99f43dc2e4b7468124b64a1b1b40ccb5e6604acf48b4df7
091_ascension_row_security.sql:9a069567ab7a746662139a4a36f519a1a1ed244ab31637fd6f8306e124573c17"
# …of the three launch files (identical to the approved January release)…
LAUNCH_HASHES="100_student_registration.sql:9f6c7ae7ddf6e47dabb31bbe1be7a110f4993b4877771707ada639932b3c80ac
101_academic_calendar.sql:b9e8b8bd27cbd28c10ba6e42a2af7740e115a035317c098ea02c5c3c9338a3ed
102_cookbook.sql:14ae44f0e40f4bea669b9f9ac1aabb61e3c5385defbd0563ab5788e496c45db5"
# …and of the three calendar files.
CALENDAR_HASHES="103_school_day_scopes_and_school_years.sql:137bc5cec317304a31eedb0abc51d1218c0c3adb50fcbd274c21a46a19379b2b
104_pacing_calendar.sql:5f9036b4ea8ad88042c0720560b46b5866f2e20ddb6f73191f02a6c7063613eb
105_day_closures_and_class_makeups.sql:d16c5f41034a61dbab32cf90e3fb03549e567fce91fe8cddde626d81dba58ec1"
HISTORY_22="001_dungeon_core.sql,002_live_checkpoint.sql,003_broadcast_room.sql,004_weekly_xp_import.sql,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,011_curriculum_engine.sql,012_mission_timer.sql,013_student_identity_minimization.sql,014_east_time.sql,015_bell_guidance_history.sql,016_non_bell_attendance.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql,080_student_pin_policy.sql,090_ascension_progression.sql,091_ascension_row_security.sql"
LAUNCH_MIGRATIONS="100_student_registration.sql,101_academic_calendar.sql,102_cookbook.sql"
CALENDAR_MIGRATIONS="103_school_day_scopes_and_school_years.sql,104_pacing_calendar.sql,105_day_closures_and_class_makeups.sql"
HISTORY_25="$HISTORY_22,$LAUNCH_MIGRATIONS"
ALL_MIGRATIONS="$HISTORY_25,$CALENDAR_MIGRATIONS"
ALL_COUNT=28
# Tables the 22-file baseline must already have (46 from 005–070 + 4 from 015–091).
TABLES_22="'season_calendars','season_deliveries','classroom_presentation','lesson_templates','classroom_lessons','classroom_schedules','bell_sessions','bell_roster','bell_responses','bell_response_revisions','bell_attendance','bell_checkins','bell_makeups','grading_policies','bell_evaluations','bell_week_grades','bell_review_flags','grading_batches','bell_suggestions','canvas_exports','recognition_settings','recognition_prefs','weekly_awards','recognition_dismissals','showcase_entries','enrollment_history','student_contacts','roster_imports','quarter_plans','curriculum_imports','curriculum_quarters','curriculum_items','curriculum_item_versions','pacing_plans','pacing_entries','curriculum_links','mission_timers','identity_policy','east_time_teams','east_time_teachers','east_time_team_teachers','east_time_members','east_time_reports','east_time_notifications','east_time_mail','east_time_nonces','bell_guidance_revisions','classroom_non_bell_attendance','ascension_progress','ascension_events'"
# Tables 100–102 create (9) and tables 103–105 create (7): none of the pending ones may exist before, all must exist after.
LAUNCH_TABLES="'classroom_registration','student_registrations','academic_calendar_exceptions','academic_semesters','cookbook_notes','cookbook_note_versions','cookbook_reflections','cookbook_quarter_lessons','cookbook_sequence_changes'"
CALENDAR_TABLES="'academic_day_overrides','academic_school_years','academic_year_quarters','pacing_calendar_changes','pacing_class_makeups','bell_day_closures','bell_day_closure_rows'"
# Everything below that depends on the starting point is set here, once, from the recorded history.
set_start() {
  START=$1
  case "$1" in
    22) BASE_MIGRATIONS=$HISTORY_22; PENDING_MIGRATIONS="$LAUNCH_MIGRATIONS,$CALENDAR_MIGRATIONS"; BASE_TABLES=$TABLES_22; BASE_TABLE_COUNT=50; NEW_TABLES="$LAUNCH_TABLES,$CALENDAR_TABLES"; NEW_TABLE_COUNT=16; RANGE="100–105";;
    25) BASE_MIGRATIONS=$HISTORY_25; PENDING_MIGRATIONS=$CALENDAR_MIGRATIONS; BASE_TABLES="$TABLES_22,$LAUNCH_TABLES"; BASE_TABLE_COUNT=59; NEW_TABLES=$CALENDAR_TABLES; NEW_TABLE_COUNT=7; RANGE="103–105";;
    *) die "unknown starting point '$1'.";;
  esac
}
MARK=dungeon404:production

ROOT=$(cd "$(dirname "$0")/.." && pwd)
BACKUP="$ROOT/scripts/d404-backup.sh"
CORE="$ROOT/scripts/calendar-operation.mjs"
# Ignore inherited libpq routing and trust overrides before any client invocation.
for k in $(env | sed -n 's/^\(PG[A-Z0-9_]*\)=.*/\1/p'); do unset "$k"; done
export PGCONNECT_TIMEOUT=15
GATE=""
export D404_VAULT=${D404_VAULT:-/Volumes/D404-Backups}
VAULT=$D404_VAULT
RUNS="$VAULT/calendar-upgrade"
QUAR="$VAULT/pre-conversion-quarantine"
LOCAL_PORT=${D404_RESTORE_PORT:-55433}
W=""

say()  { printf '%s\n' "$*"; }
ok()   { printf '  ✔ %s\n' "$*"; }
die()  { printf '\n  ✘ STOPPED: %s\n  Stop; do not retry or restore until the exact operation state is reconciled.\n' "$*" >&2; exit 1; }
sha()  { (sha256sum "$1" 2>/dev/null || shasum -a 256 "$1") | cut -c1-64; }
strsha() { if command -v shasum >/dev/null 2>&1; then printf '%s' "$1" | shasum -a 256 | cut -c1-64; else printf '%s' "$1" | sha256sum | cut -c1-64; fi; }
field() { node -e 'const o=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));if(o[process.argv[2]]!==undefined)process.stdout.write(String(o[process.argv[2]]))' "$1" "$2"; }
core() { local url=$1; shift; DATABASE_URL="$url" node "$CORE" "$@"; }
vault_gate() {
  bash "$BACKUP" vault-check || die "the encrypted backup vault check failed (see above)."
  GATE="$VAULT/.calendar-operation-lock"
  if ! mkdir "$GATE" 2>/dev/null; then GATE=""; die "another operator or interrupted lock exists. Stop and reconcile; do not remove a live lock."; fi
  printf '%s\n' "$$" > "$GATE/pid"
}
kv() { sed -n "s/^$2=//p" "$1" | head -1; }                                                     # PREPARED field

cleanup_work() {   # the rehearsal copy lives inside the vault; stop it and remove it on every exit
  set +e
  if [ -n "$W" ] && [ -d "$W" ]; then
    [ -f "$W/pg/postmaster.pid" ] && pg_ctl -D "$W/pg" -m immediate -w stop >/dev/null 2>&1
    rm -rf "$W"
  fi
}
trap 'cleanup_work; if [ -n "$GATE" ]; then rm -f "$GATE/pid"; rmdir "$GATE"; fi' EXIT

# ---------------------------------------------------------------- checkout and target
check_tools() {
  for t in pg_dump pg_restore psql initdb pg_ctl openssl node npm; do command -v "$t" >/dev/null || die "'$t' not found. Install PostgreSQL 17 (macOS: brew install postgresql@17, then add it to PATH), openssl@3 and Node 22."; done
  local v; v=$(pg_dump --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')
  [ "$v" -ge 17 ] || die "pg_dump is version $v; version 17 or newer is required for the hosted PostgreSQL 17 server."
  [ -d "$ROOT/node_modules" ] || die "Run 'npm ci' in $ROOT first."
  [ -f "$BACKUP" ] || die "scripts/d404-backup.sh is missing from this checkout."
  ok "tools: $(pg_dump --version), node $(node --version)"
}

check_hashes() {
  local pair f h actual
  for pair in $BASELINE_HASHES $LAUNCH_HASHES $CALENDAR_HASHES; do
    f=${pair%%:*}; h=${pair##*:}
    [ -f "$ROOT/db/migrations/$f" ] || die "$f is missing from this checkout."
    actual=$(sha "$ROOT/db/migrations/$f")
    [ "$actual" = "$h" ] || die "$f hash $actual does not match the approved $h."
  done
  local extra; extra=$(ls "$ROOT/db/migrations" | grep -E '\.sql$' | grep -vxE "${ALL_MIGRATIONS//,/|}" || true)
  [ -z "$extra" ] || die "unapproved migration file(s) present: $extra"
  ok "all 28 migration files (22 baseline, 3 launch, 3 calendar) match their approved full SHA-256; no other migration files"
}

url_ref() {   # exact Supabase project of a connection string (direct host db.<ref>.supabase.co or pooler user postgres.<ref>)
  printf '%s' "$1" | node -e '
    let s = ""; process.stdin.on("data", d => s += d).on("end", () => {
      try {
        const u = new URL(s), user = decodeURIComponent(u.username)
        const direct = /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(u.hostname)
        const pooler = /\.pooler\.supabase\.com$/.test(u.hostname) ? /^postgres\.([a-z0-9]{20})$/.exec(user) : null
        process.stdout.write(direct ? direct[1] : pooler ? pooler[1] : "")
      } catch { process.stdout.write("") }
    })'
}

ask_url() {
  local raw kind
  if [ -n "${D404_TEST_DATABASE_URL:-}" ]; then
    raw=$D404_TEST_DATABASE_URL; kind=local; TARGET=local-test; LABEL=local-test
  else
    [ "$MODE" = production ] || die "fictional mode requires a loopback test URL"
    say "Paste the approved Supabase session/direct connection string (hidden)."
    raw=""; IFS= read -rs -p "Connection string: " raw || true; say ""
    kind=hosted; TARGET=hosted; LABEL=$PROJECT_REF
  fi
  DB=$(printf '%s' "$raw" | node "$CORE" url "$kind") || die "connection identity or TLS policy refused"
  TARGET_ID=$(cd "$ROOT" && DATABASE_URL="$DB" node --experimental-strip-types scripts/student-records.ts target 2>/dev/null) || die "could not identify the database."
  if [ "$kind" = hosted ]; then
    [ "$TARGET_ID" = "supabase:$PROJECT_REF" ] || die "unexpected target identity"
    ok "approved project and verified-TLS connection policy (no alternate routing)"
  fi
}

ro() { PGCONNECT_TIMEOUT=15 psql "$1" -X -q -At -v ON_ERROR_STOP=1 -c "begin transaction read only" -c "$2" -c "commit"; }

# Every table that exists before the upgrade: row count and checksum of every row (credentials included).
FP_ROW="md5(to_jsonb(t)::text)"
fingerprint() {
  local sel
  sel=$(ro "$1" "select string_agg(format('select %L || ''='' || count(*) || '':'' || coalesce(md5(string_agg(%s, '''' order by %s)), ''-'') from public.%I t', tablename, \$r\$$FP_ROW\$r\$, \$r\$$FP_ROW\$r\$, tablename), ' union all ' order by tablename)
    from pg_tables where schemaname='public' and tablename <> 'schema_migrations' and tablename not in ($NEW_TABLES)")
  [ -n "$sel" ] || die "could not list the existing tables."
  ro "$1" "set local timezone to 'UTC'; set local datestyle to 'ISO, YMD'; set local intervalstyle to 'postgres'; set local extra_float_digits to 3; select string_agg(x, ' ' order by x) from ($sel) f(x)"
}
tables_in() { printf '%s' "$1" | wc -w | tr -d ' '; }

quarantine_state() {   # names, sizes and times only (never contents): proves the quarantine was left exactly as it was
  if [ -d "$QUAR" ]; then (cd "$QUAR" && find . -print0 | sort -z | xargs -0 ls -ldn 2>/dev/null | awk '{ $2 = ""; print }' | { shasum -a 256 2>/dev/null || sha256sum; } | cut -c1-64); else echo absent; fi
}

# ---------------------------------------------------------------- database state (all READ ONLY)
schema_state() {   # base_tables|new_tables|cols070|pin_column|no_rls|grants
  ro "$1" "select concat_ws('|',
    (select count(*) from pg_tables where schemaname='public' and tablename in ($BASE_TABLES)),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($NEW_TABLES)),
    (select count(*) from information_schema.columns where table_schema='public' and table_name='app_users' and column_name in ('short_code_seen_at','must_change_password','credential_changed_at')),
    (select count(*) from information_schema.columns where table_schema='public' and table_name='app_users' and column_name='pin_six_digit_at'),
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname<>'schema_migrations'),
    (select count(*) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')))"
}
migrations_of() { ro "$1" "select coalesce(string_agg(name, ',' order by name), '') from schema_migrations"; }
marker_of() { ro "$1" "select coalesce(obj_description(to_regclass('public.settings'), 'pg_class'), '')"; }
# Aggregate account counts only (no names): real accounts by role, plus demo accounts and unknown roles.
accounts_of() {
  ro "$1" "select format('admin=%s teacher=%s team_teacher=%s student=%s|%s|%s|%s|%s',
      count(*) filter (where not is_demo and role = 'admin'), count(*) filter (where not is_demo and role = 'teacher'),
      count(*) filter (where not is_demo and role = 'team_teacher'), count(*) filter (where not is_demo and role = 'student'),
      count(*) filter (where is_demo), count(*) filter (where role not in ('admin','teacher','team_teacher','student')),
      count(*) filter (where not is_demo and active and role = 'admin'), count(*) filter (where not is_demo and active and role = 'teacher'))
    from app_users"
}

history_verdict() {   # $1 recorded history, $2 label: finds the starting point; explains every other state
  local migs=$1 n
  case "$migs" in
    "$HISTORY_22") found_start 22 "$2"; return 0;;
    "$HISTORY_25") found_start 25 "$2"; return 0;;
    "$ALL_MIGRATIONS") die "$2: migrations 100 to 105 are already recorded ($ALL_COUNT files). Nothing to apply: run production-verify.";;
  esac
  case ",$migs," in *,10[0-9]_*) die "$2: only part of 100–102 or 103–105 is recorded. The runner applies all pending files in one transaction, so this was done by hand. Do not retry; stop and send this to Claude (forward recovery, never a restore of an old backup).";; esac
  n=$(printf '%s' "$migs" | tr ',' '\n' | grep -c . || true)
  [ "$n" = 17 ] && die "$2: the database is still at the 17-file baseline. It is not the converted production database this script expects."
  die "$2: migration history ($n files) is not exactly the 22 release-candidate files, nor those plus the 3 launch files."
}
found_start() {   # a prepared run fixes the starting point; the database must still be there
  [ -z "${START:-}" ] || [ "$START" = "$1" ] || die "$2: the database is at $1 migration files, but this run was prepared for $START."
  set_start "$1"
}

check_schema() {   # $1 url, $2 label
  local base new cols pincol norls grants
  IFS='|' read -r base new cols pincol norls grants <<<"$(schema_state "$1")"
  [ "$base" = "$BASE_TABLE_COUNT" ] && [ "$cols" = 3 ] && [ "$pincol" = 1 ] || die "$2: baseline schema incomplete ($base of $BASE_TABLE_COUNT tables, $cols of 3 account columns, PIN column=$pincol)."
  ok "$2: baseline schema present ($BASE_TABLE_COUNT tables, account-security and PIN columns)"
  [ "$new" = 0 ] || die "$2: $new of the tables from $RANGE exist without a recorded migration. Something ran by hand: compare the history and stop."
  ok "$2: none of the $RANGE tables exist yet"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] || die "$2: security baseline failed (no RLS=$norls, grants=$grants)."
  ok "$2: security baseline: RLS everywhere, 0 Data API grants"
  core "$1" snapshot "$START" "$MODE" >/dev/null || die "$2: exact catalog verification failed"
}

# Production (post-conversion) state: exact history, conversion marker, staff present, no demo accounts, counts acknowledged.
check_production() {   # $1 url, $2 label, $3 require-ack (yes|no)
  local migs mark summary demo unknown admins teachers
  migs=$(migrations_of "$1") || die "$2: could not read schema_migrations (read-only)."
  history_verdict "$migs" "$2"
  ok "$2: migration history is exactly the $START expected files; pending: $RANGE"
  mark=$(marker_of "$1")
  case "$mark" in "$MARK"*) ok "$2: production conversion marker present ($mark)";;
    *) die "$2: the production conversion marker ($MARK on the settings table) is missing. This is not the converted production database. Never run prod:convert from here; stop and send this to Claude.";; esac
  IFS='|' read -r summary demo unknown admins teachers <<<"$(accounts_of "$1")"
  [ "$unknown" = 0 ] || die "$2: $unknown account(s) with an unknown role."
  [ "$demo" = 0 ] || die "$2: $demo fictional demo account(s) found in the converted database. The conversion removed every demo account; something re-seeded it. Stop."
  [ "$admins" -ge 1 ] && [ "$teachers" -ge 1 ] || die "$2: expected at least one active administrator and one active teacher (found $admins and $teachers)."
  ok "$2: accounts (counts only): $summary; 0 demo accounts"
  ACCOUNTS=$summary
  if [ "$3" = yes ]; then
    [ -n "${ACK_ACCOUNTS:-}" ] || die "$2: compare these counts with what you expect, then run again with ACK_ACCOUNTS=\"$summary\" in front of the command."
    [ "$ACK_ACCOUNTS" = "$summary" ] || die "$2: ACK_ACCOUNTS=\"$ACK_ACCOUNTS\" but the database has \"$summary\". Stop and find out why before going on."
    ok "$2: account counts match your acknowledgement"
  fi
  check_schema "$1" "$2"
}

# Fictional mode: the original guard, unchanged in substance. Refuses every real account and the production marker.
PORTAL_OK="u.role = 'team_teacher' and u.is_demo and u.username !~ '^demo\.'
  and (select count(*) from east_time_teachers e join app_users o on o.id = e.owner_id
       where e.user_id = u.id and o.is_demo and o.username ~ '^demo\.' and o.role in ('teacher','admin')) = 1"
PORTAL_IDLE="not u.active and not exists (select 1 from sessions x where x.user_id = u.id)"
check_accounts() {   # $1 label, $2 counted by the guard, $3 not is_demo, $4 portal accounts (linked), $5 of those disabled and idle
  local ack=${ACK_EAST_TIME_PORTAL_ACCOUNTS:-}
  if [ "$2" = 0 ]; then
    [ -z "$ack" ] || die "$1: ACK_EAST_TIME_PORTAL_ACCOUNTS=$ack is set, but there are no East Time portal accounts. Unset it."
    ok "$1: every account is a fictional demo account"; return
  fi
  [ "$3" = 0 ] || die "$1: $2 non-demo account(s) found. Fictional mode is for the fictional demo database only (the converted production database uses the production-* commands)."
  [ "$4" = "$2" ] || die "$1: $2 non-demo account(s) found ($4 of them East Time portal accounts of the demo teacher). This upgrade is approved for the fictional demo database only."
  [ "$5" = "$4" ] || die "$1: $4 East Time teacher portal account(s) found; $(( $4 - $5 )) still enabled or signed in. Disable each one first (Teams → Teachers → Disable account), then run this again."
  [ -n "$ack" ] || die "$1: $4 East Time teacher portal account(s) found (disabled, created by the demo teacher). If that is intended, run again with ACK_EAST_TIME_PORTAL_ACCOUNTS=$4 in front of the command."
  [ "$ack" = "$4" ] || die "$1: ACK_EAST_TIME_PORTAL_ACCOUNTS=$ack, but $4 East Time teacher portal account(s) were found. Stop and compare with the read-only assessment."
  ok "$1: no non-demo accounts; $4 East Time teacher portal account(s) acknowledged"
}
check_fictional() {   # $1 url, $2 label
  local migs mark nondemo real portal ready
  migs=$(migrations_of "$1") || die "$2: could not read schema_migrations (read-only)."
  history_verdict "$migs" "$2"
  ok "$2: migration history is exactly the $START expected files; pending: $RANGE"
  mark=$(marker_of "$1")
  case "$mark" in "$MARK"*) die "$2: this database carries the production conversion marker. Fictional mode never touches production: use production-preflight.";; esac
  IFS='|' read -r nondemo real portal ready <<<"$(ro "$1" "select concat_ws('|',
    (select count(*) from app_users where not is_demo or (username !~ '^demo\.' and role <> 'student')),
    (select count(*) from app_users where not is_demo),
    (select count(*) from app_users u where $PORTAL_OK),
    (select count(*) from app_users u where $PORTAL_OK and $PORTAL_IDLE))")"
  check_accounts "$2" "$nondemo" "$real" "$portal" "$ready"
  ACCOUNTS="fictional"
  check_schema "$1" "$2"
}

check_state() { if [ "$MODE" = production ]; then check_production "$@"; else check_fictional "$1" "$2"; fi; }

check_applied() {   # $1 the runner's line, $2 label
  [ "$1" = "Applied migrations: $PENDING_MIGRATIONS" ] || [ "$1" = "Applied migrations: ${PENDING_MIGRATIONS//,/, }" ] || die "$2: the runner applied an unexpected set: $1"
  ok "$2: applied exactly $RANGE; none of the $START earlier migrations ran again"
}

post_verify() {   # $1 url, $2 expected fingerprint (or empty), $3 label — READ ONLY
  local s migs base new norls grants pols chk cols mark
  s=$(ro "$1" "select concat_ws('|',
    (select string_agg(name, ',' order by name) from schema_migrations),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($BASE_TABLES)),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($NEW_TABLES)),
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname<>'schema_migrations'),
    (select count(*) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')),
    (select count(*) from pg_policies where schemaname='public'),
    (select count(*) from pg_constraint where conname='enrollment_history_reason_check' and pg_get_constraintdef(oid) like '%registration%' and convalidated),
    (select count(*) from information_schema.columns where table_schema='public' and table_name='pacing_class_makeups' and column_name in ('prepared_at','bell_session_id')))")
  IFS='|' read -r migs base new norls grants pols chk cols <<<"$s"
  [ "$migs" = "$ALL_MIGRATIONS" ] || die "$3: migration history is not the expected $ALL_COUNT files."
  ok "$3: all $ALL_COUNT migrations recorded"
  core "$1" snapshot 28 "$MODE" >/dev/null || die "$3: exact catalog or staff verification failed"
  [ "$base" = "$BASE_TABLE_COUNT" ] && [ "$new" = "$NEW_TABLE_COUNT" ] || die "$3: $base of $BASE_TABLE_COUNT baseline tables and $new of $NEW_TABLE_COUNT new tables exist."
  ok "$3: $BASE_TABLE_COUNT baseline tables kept; $NEW_TABLE_COUNT new tables ($RANGE)"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] && [ "$pols" = 0 ] || die "$3: security check failed (tables without RLS=$norls, Data API grants=$grants, policies=$pols)."
  ok "$3: RLS on every table (new ones included), 0 Data API grants, 0 policies"
  [ "$chk" = 1 ] || die "$3: the enrollment history reason check was not widened and validated."
  ok "$3: enrollment history reason check is the widened one (with 'registration') and validated against every existing row"
  [ "$cols" = 2 ] || die "$3: the class makeup columns of migration 105 are missing."
  ok "$3: class makeup columns present (105)"
  if [ "$MODE" = production ]; then
    mark=$(marker_of "$1"); case "$mark" in "$MARK"*) ok "$3: production conversion marker still present";; *) die "$3: the production marker is gone after the upgrade.";; esac
  fi
  if [ -n "$2" ]; then
    local f; f=$(fingerprint "$1")
    [ "$f" = "$2" ] || die "$3: existing records changed (content fingerprint differs)."
    ok "$3: every existing table identical, row by row ($(tables_in "$f") tables, credentials included)"
  fi
}

run_migrate() { # private restored rehearsal ONLY; never the hosted target
  local url=$1 p="$W/rehearsal-pre.json" o="$W/rehearsal-operation.json"
  if [ "$(migrations_of "$url")" = "$ALL_MIGRATIONS" ]; then core "$url" snapshot 28 "$MODE" >/dev/null || return 1; echo "Applied migrations: (none pending)"; return; fi
  core "$url" snapshot "$START" "$MODE" > "$p" || return 1
  rm -f "$o"
  D404_OPERATION_FILE="$o" node "$CORE" operation "$p" "$START" "$MODE" rehearsal private || return 1
  node "$CORE" sql "$p" "$o" | psql "$url" -Xq -v ON_ERROR_STOP=1 >/dev/null || return 1
  [ "$(core "$url" reconcile "$p" "$o")" = COMMITTED ] || return 1
  echo "Applied migrations: ${PENDING_MIGRATIONS//,/, }"
}

counts_of() {   # $1 url, $2 name=query lines → SAFE | UNSAFE:<counts>
  local d; d=$(ro "$1" "$2")
  if printf '%s' "$d" | tr ',' '\n' | grep -qv '=0$'; then echo "UNSAFE:$(printf '%s' "$d" | tr ',' '\n' | grep -v '=0$' | paste -sd, -)"; else echo SAFE; fi
}
rollback_state() {   # $1 url, $2 calendar|launch → SAFE | UNSAFE:<counts> | NONE  — READ ONLY
  local migs; migs=$(migrations_of "$1")
  [ "$migs" = "$ALL_MIGRATIONS" ] || { echo NONE; return; }
  if [ "$2" = calendar ]; then counts_of "$1" "select concat_ws(',',
    (select 'academic_day_overrides=' || count(*) from academic_day_overrides), (select 'academic_school_years=' || count(*) from academic_school_years),
    (select 'academic_year_quarters=' || count(*) from academic_year_quarters), (select 'pacing_calendar_changes=' || count(*) from pacing_calendar_changes),
    (select 'pacing_class_makeups=' || count(*) from pacing_class_makeups), (select 'bell_day_closures=' || count(*) from bell_day_closures),
    (select 'bell_day_closure_rows=' || count(*) from bell_day_closure_rows))"
  else counts_of "$1" "select concat_ws(',',
    (select 'classroom_registration=' || count(*) from classroom_registration), (select 'student_registrations=' || count(*) from student_registrations),
    (select 'academic_calendar_exceptions=' || count(*) from academic_calendar_exceptions), (select 'academic_semesters=' || count(*) from academic_semesters),
    (select 'cookbook_notes=' || count(*) from cookbook_notes), (select 'cookbook_note_versions=' || count(*) from cookbook_note_versions),
    (select 'cookbook_reflections=' || count(*) from cookbook_reflections), (select 'cookbook_quarter_lessons=' || count(*) from cookbook_quarter_lessons),
    (select 'cookbook_sequence_changes=' || count(*) from cookbook_sequence_changes),
    (select 'registration_history=' || count(*) from enrollment_history where reason = 'registration'))"; fi
}
roll_back() {   # $1 url: 105, 104, 103 and, when this upgrade also applied them, 102–100. Each file refuses if its tables hold data.
  local f files="rollback-105 rollback-104 rollback-103"; [ "$START" = 22 ] && files="$files rollback-100-102"
  for f in $files; do psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/$f.sql" >/dev/null || return 1; done
}

# ---------------------------------------------------------------- backup binding (receipt ↔ database ↔ state ↔ file)
check_receipt() {   # $1 receipt path, $2 expected .dump.enc sha (or empty) — fails closed on any mismatch
  local r=$1 base enc fp want_marker age vat
  case "$r" in *pre-conversion-quarantine*) die "a quarantined backup can never vouch for an upgrade.";; esac
  case "$r" in "$VAULT"/d404_*_pre-release.verified.json) ;; *) die "the receipt is not a pre-release backup at the top of the vault.";; esac
  [ -f "$r" ] || die "backup receipt $(basename "$r") not found in the vault."
  base=${r%.verified.json}; enc="$base.dump.enc"; fp="$base.fp"
  [ -f "$enc" ] && [ -f "$enc.sha256" ] && [ -f "$fp" ] || die "the backup, its .sha256 or its .fp is missing next to $(basename "$r")."
  [ ! -L "$r" ] && [ ! -L "$enc" ] && [ ! -L "$fp" ] && [ ! -L "$enc.sha256" ] || die "symlinked receipt artifacts refused."
  [ "$(field "$r" file)" = "$(basename "$enc")" ] && [ "$(field "$r" label)" = pre-release ] && [ "$(field "$r" predates_deletions)" = 0 ] || die "backup receipt metadata invalid."
  [ "$(field "$r" status)" = verified ] || die "the receipt does not say verified."
  [ "$(field "$r" sha256)" = "$(sha "$enc")" ] && [ "$(cut -c1-64 "$enc.sha256")" = "$(sha "$enc")" ] || die "the encrypted backup does not match its receipt (changed or damaged)."
  [ -z "$2" ] || [ "$2" = "$(sha "$enc")" ] || die "the encrypted backup is not the one prepare verified."
  [ "$(field "$r" fingerprint_sha256)" = "$(sha "$fp")" ] || die "the saved fingerprint does not match its receipt."
  [ "$(field "$r" target)" = "$TARGET_ID" ] || die "the receipt is for $(field "$r" target), not this database ($TARGET_ID)."
  [ "$(field "$r" migrations)" = "$START" ] && [ "$(field "$r" migrations_sha256)" = "$(strsha "$BASE_MIGRATIONS")" ] || die "the receipt was taken at a different migration state (not the $START files this run starts from)."
  want_marker=none; [ "$MODE" = production ] && want_marker=present
  [ "$(field "$r" production_marker)" = "$want_marker" ] || die "the receipt's production marker is '$(field "$r" production_marker)', expected '$want_marker'."
  vat=$(node -e 'process.stdout.write(String(Math.floor(Date.parse(process.argv[1]) / 1000) || 0))' "$(field "$r" verified_at)")
  age=$(( $(date -u +%s) - vat ))
  [ "$vat" -gt 0 ] && [ "$age" -ge 0 ] && [ "$age" -lt 86400 ] || die "the backup receipt is more than 24 hours old (or undated). Run prepare again."
  ok "verified backup receipt matches: $(basename "$enc") · $TARGET_ID · $START migrations · marker $want_marker · $(field "$r" rows) rows"
  [ "${3:-live}" = bound-only ] && return 0
  local live; live=$(DATABASE_URL="$DB" bash "$BACKUP" fingerprint 2>/dev/null | tail -1) || die "could not take the read-only content fingerprint."
  [ "$live" = "$(strsha "$(cat "$fp")")" ] || die "the database changed since the verified backup ($(basename "$enc")). Run prepare again so the backup is current."
  ok "the database is exactly what the verified backup holds (content fingerprint matches)"
}

latest_run() { { ls -1d "$RUNS"/run-* 2>/dev/null || true; } | tail -1; }

# ---------------------------------------------------------------- commands
preflight() {
  say "== Dungeon 404 · PRODUCTION PREFLIGHT (READ ONLY: nothing is written anywhere) =="
  check_tools; check_hashes; ask_url
  check_production "$DB" "$TARGET" no
  say ""; say "PREFLIGHT PASSED. $LABEL is the converted production database at the $START-file state; $RANGE are pending."
  say "If these counts are what you expect, the next step uses:  ACK_ACCOUNTS=\"$ACCOUNTS\""
}

prepare() {
  say "== Dungeon 404 · CALENDAR UPGRADE PREPARE ($MODE mode: read-only on the database; encrypted backup; private rehearsal) =="
  check_tools; check_hashes
  ask_url
  check_state "$DB" "$TARGET" yes
  vault_gate
  local pending; pending=$(latest_run)
  if [ -n "$pending" ] && [ -f "$pending/operation.json" ] && [ ! -f "$pending/MIGRATED" ] && [ ! -f "$pending/ABORTED" ]; then die "previous operation unresolved; run production-reconcile first."; fi
  ok "vault mounted from the encrypted image, passphrase file private"
  local q0; q0=$(quarantine_state)
  mkdir -p "$RUNS"; chmod 700 "$RUNS"
  RUN="$RUNS/run-$(date +%Y%m%d-%H%M%S)-$$"; mkdir "$RUN"
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  say "run folder (inside the vault): $RUN"

  core "$DB" snapshot "$START" "$MODE" > "$RUN/pre.json" || die "could not record exact prepared state"
  local f1; f1=$(fingerprint "$DB")
  ok "content fingerprint taken ($(tables_in "$f1") tables)"
  say "  encrypted backup through scripts/d404-backup.sh (restored and compared inside the vault):"
  local out; out=$(DATABASE_URL="$DB" bash "$BACKUP" backup pre-release 2>&1) || { printf '%s\n' "$out" | sed 's/^/    /'; die "the encrypted backup did not verify."; }
  printf '%s\n' "$out" | grep -E '^(BACKUP VERIFIED|  [0-9]+ tables)' | sed 's/^/    /'
  local enc; enc=$(printf '%s\n' "$out" | sed -n 's/^BACKUP VERIFIED: //p' | head -1)
  [ -n "$enc" ] || die "the backup helper did not report a verified backup."
  local rec="$VAULT/${enc%.dump.enc}.verified.json"
  check_receipt "$rec" ""
  [ "$(fingerprint "$DB")" = "$f1" ] || die "the data changed during the backup. Try again in a quiet moment."
  core "$DB" snapshot "$START" "$MODE" > "$RUN/after-backup.json"
  cmp -s "$RUN/pre.json" "$RUN/after-backup.json" || die "exact state changed during backup"

  say "  rehearsal on a private copy restored from the encrypted backup (inside the vault, no network listener):"
  W="$VAULT/.work-launch-$$"; mkdir -p "$W/s"
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$VAULT/$enc" -out "$W/copy.dump" -pass file:"$VAULT/.passphrase" 2>/dev/null || die "could not decrypt the backup for the rehearsal."
  ( unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGPASSWORD PGSERVICE
    initdb -D "$W/pg" -U postgres -A trust --no-instructions -E UTF8 --locale=C >/dev/null
    pg_ctl -D "$W/pg" -o "-c listen_addresses='' -k $W/s -p $LOCAL_PORT" -l "$W/pg.log" -w start >/dev/null ) || die "the private rehearsal database did not start."
  psql "host=$W/s port=$LOCAL_PORT user=postgres dbname=postgres" -X -q -v ON_ERROR_STOP=1 -c "create database d404copy template template0" -c "create role anon nologin" -c "create role authenticated nologin" >/dev/null
  local L="postgresql://postgres@localhost/d404copy?host=$W/s&port=$LOCAL_PORT"
  psql "$L" -X -q -c "drop schema public cascade" >/dev/null
  pg_restore --exit-on-error --no-owner --no-privileges -d "$L" "$W/copy.dump" 2>"$W/restore.err" || die "the rehearsal restore failed: $(head -1 "$W/restore.err")"
  psql "$L" -Xq -v ON_ERROR_STOP=1 -c "alter schema public owner to pg_database_owner; grant usage on schema public to public" >/dev/null
  rm -f "$W/copy.dump"
  [ "$(ro "$L" "select inet_server_addr() is null")" = t ] || die "the rehearsal copy is reachable over a network address."
  [ "$(fingerprint "$L")" = "$f1" ] || die "the restored copy does not match the database (content fingerprint differs)."
  ok "copy restored from the encrypted backup matches the database exactly (every table, row by row)"
  check_state "$L" "rehearsal copy" yes
  core "$L" snapshot "$START" "$MODE" > "$W/restored.json"
  node "$CORE" compare "$RUN/pre.json" "$W/restored.json" || die "restored state not exact"
  local a; a=$(run_migrate "$L") || die "the rehearsal migration failed on the copy."
  say "    $a"
  check_applied "$a" "rehearsal"
  post_verify "$L" "$f1" "rehearsal"
  a=$(run_migrate "$L"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "rehearsal: repeat run applies nothing"
  [ "$(rollback_state "$L" calendar)" = SAFE ] && { [ "$START" = 25 ] || [ "$(rollback_state "$L" launch)" = SAFE ]; } || die "rehearsal: a fresh upgrade should be safe to roll back."
  roll_back "$L" || die "rehearsal: rollback of the empty new tables failed."
  [ "$(migrations_of "$L")" = "$BASE_MIGRATIONS" ] && [ "$(fingerprint "$L")" = "$f1" ] || die "rehearsal: rollback did not return the copy to its exact earlier state."
  ok "rehearsal: schema rollback while the new tables are empty returns the exact earlier state"
  a=$(run_migrate "$L"); check_applied "$a" "rehearsal forward recovery"
  post_verify "$L" "$f1" "rehearsal forward recovery"
  cleanup_work; W=""
  ok "private copy stopped and deleted (nothing decrypted is left in the vault)"

  [ "$(quarantine_state)" = "$q0" ] || die "pre-conversion-quarantine changed during prepare."
  ok "pre-conversion-quarantine untouched"
  printf '%s\n' "$f1" > "$RUN/launch.fp"
  { echo "mode=$MODE"; echo "start=$START"; echo "target=$TARGET_ID"; echo "receipt=$(basename "$rec")"; echo "enc_sha256=$(sha "$VAULT/$enc")"
    echo "receipt_sha256=$(sha "$rec")"; echo "pre_sha256=$(node "$CORE" digest "$RUN/pre.json")"; echo "accounts=$ACCOUNTS"; echo "launch_fp_sha256=$(strsha "$f1")"; echo "quarantine=$q0"; echo "prepared_epoch=$(date -u +%s)"; } > "$RUN/PREPARED"
  say ""; say "PREPARE PASSED. Encrypted backup verified ($(basename "$enc")) and the upgrade rehearsed on an exact private copy."
  if [ "$MODE" = production ]; then say "Next (quiet window, nobody signed in): ACK_ACCOUNTS=\"$ACCOUNTS\" bash scripts/hosted-upgrade-calendar.sh production-migrate"
  else say "Next: bash scripts/hosted-upgrade-calendar.sh migrate"; fi
  say "Report (no secrets, no names): $REPORT"
}

load_run() {
  check_tools; check_hashes; ask_url; vault_gate
  RUN=$(latest_run)
  [ ! -L "$RUN" ] || die "symlinked run refused."
  [ -n "$RUN" ] && [ -f "$RUN/PREPARED" ] && [ -f "$RUN/pre.json" ] || die "no successful prepare run found. Run prepare first."
  [ "$(kv "$RUN/PREPARED" mode)" = "$MODE" ] || die "the last prepare was made in $(kv "$RUN/PREPARED" mode) mode, not $MODE mode."
  [ "$(kv "$RUN/PREPARED" target)" = "$TARGET_ID" ] || die "the last prepare was for a different target."
  set_start "$(kv "$RUN/PREPARED" start)"
  local receipt_name; receipt_name=$(kv "$RUN/PREPARED" receipt)
  case "$receipt_name" in */*|*..*) die "receipt must be a basename.";; d404_*_pre-release.verified.json) ;; *) die "invalid prepared receipt name.";; esac
  REC="$VAULT/$receipt_name"
  [ "$(node "$CORE" digest "$RUN/pre.json")" = "$(kv "$RUN/PREPARED" pre_sha256)" ] || die "prepared exact state was changed."
  [ -f "$REC" ] || die "backup receipt not found in the vault."
  [ "$(sha "$REC")" = "$(kv "$RUN/PREPARED" receipt_sha256)" ] || die "prepared receipt changed."
  [ "$(quarantine_state)" = "$(kv "$RUN/PREPARED" quarantine)" ] || die "quarantine changed."
}
bound_operation() {
  [ -f "$RUN/operation.json" ] || die "no durable migration operation exists."
  [ "$(field "$RUN/operation.json" target)" = "$TARGET_ID" ] && [ "$(field "$RUN/operation.json" receiptDigest)" = "$(sha "$REC")" ] || die "operation receipt or target identity mismatch."
  check_receipt "$REC" "$(kv "$RUN/PREPARED" enc_sha256)" bound-only
}
migrate() {
  load_run
  exec > >(tee -a "$RUN/report.txt") 2>&1
  [ ! -f "$RUN/operation.json" ] || die "this prepare already used or is unresolved; run production-reconcile, never retry."
  [ ! -f "$RUN/ABORTED" ] || die "operation aborted; new prepare required."
  check_receipt "$REC" "$(kv "$RUN/PREPARED" enc_sha256)"
  check_state "$DB" "$TARGET" yes
  [ "$ACCOUNTS" = "$(kv "$RUN/PREPARED" accounts)" ] || die "account acknowledgement differs."
  [ "${ACK_MAINTENANCE:-}" = "ALL WRITERS STOPPED" ] || die "freeze all application/administrative writers and set ACK_MAINTENANCE='ALL WRITERS STOPPED'."
  local c=""; read -r -p "Type  MIGRATE $LABEL  to continue: " c || true
  [ "$c" = "MIGRATE $LABEL" ] || die "confirmation not typed; no migration attempted."
  # Receipt bytes and age rechecked after the potentially unbounded confirmation.
  [ "$(sha "$REC")" = "$(kv "$RUN/PREPARED" receipt_sha256)" ] || die "prepared receipt changed during confirmation."
  check_receipt "$REC" "$(kv "$RUN/PREPARED" enc_sha256)"
  D404_OPERATION_FILE="$RUN/operation.json" node "$CORE" operation "$RUN/pre.json" "$START" "$MODE" "$(sha "$REC")" "$TARGET_ID" || die "durable operation could not be recorded."
  touch "$RUN/MIGRATING"
  # Every state assertion, all table locks, the ledger identity, DDL and post-state verification are in ONE transaction.
  # On a transport error never claim rollback: the COMMIT acknowledgement may have been lost.
  if ! node "$CORE" sql "$RUN/pre.json" "$RUN/operation.json" | psql "$DB" -Xq -v ON_ERROR_STOP=1; then
    die "migration outcome UNKNOWN. Keep maintenance active. Run production-reconcile (read-only); do not retry or restore."
  fi
  [ "$(core "$DB" reconcile "$RUN/pre.json" "$RUN/operation.json")" = COMMITTED ] || die "commit outcome cannot be verified; reconcile."
  touch "$RUN/MIGRATED"
  say "Operation $(field "$RUN/operation.json" id): pre=$(field "$RUN/operation.json" preHash) post=$(field "$RUN/operation.json" postHash)"
  say "CALENDAR MIGRATION APPLIED AND VERIFIED (28 migrations); keep maintenance active for production-verify. This is not release approval."
}
reconcile_cmd() {
  load_run; bound_operation
  [ "${ACK_MAINTENANCE:-}" = "ALL WRITERS STOPPED" ] || die "reconciliation requires maintenance to remain active."
  local result; result=$(core "$DB" reconcile "$RUN/pre.json" "$RUN/operation.json") || die "read-only reconciliation failed."
  case "$result" in
    COMMITTED) touch "$RUN/MIGRATED"; say "COMMITTED: exact operation ledger and post-state verified. Nothing was re-applied.";;
    NOT_COMMITTED) touch "$RUN/ABORTED"; say "NOT_COMMITTED: exact original state verified. New prepare and confirmation required; do not retry this operation.";;
    *) die "UNKNOWN: state is neither exact pre-state nor exact operation post-state. Freeze writes, preserve archive, obtain independent forward-recovery direction.";;
  esac
}
verify_cmd() {
  load_run; bound_operation
  [ -f "$RUN/MIGRATED" ] || die "no committed migration receipt; reconcile first."
  [ "${ACK_MAINTENANCE:-}" = "ALL WRITERS STOPPED" ] || die "final verification requires maintenance to remain active."
  [ "$(core "$DB" reconcile "$RUN/pre.json" "$RUN/operation.json")" = COMMITTED ] || die "exact committed state or active staff not verified."
  local summary; summary=$(accounts_of "$DB" | cut -d'|' -f1)
  [ -z "${ACK_ACCOUNTS:-}" ] || [ "$ACK_ACCOUNTS" = "$summary" ] || die "acknowledged accounts differ."
  say "Operation $(field "$RUN/operation.json" id): pre=$(field "$RUN/operation.json" preHash) post=$(field "$RUN/operation.json" postHash)"
  say "VERIFY PASSED: exact committed operation, backup/restore receipt, target, ledger, catalog, fingerprints and active staff. Independent release approval still required."
}
diagnostic_cmd() {
  check_tools; check_hashes; ask_url
  core "$DB" diagnostic "$MODE" || die "exact diagnostic failed"
}

rollback_check() {
  say "== Dungeon 404 · ROLLBACK CHECK (READ ONLY) =="
  check_tools; check_hashes; ask_url
  core "$DB" diagnostic production || die "exact state could not be recognized"
  local c l; c=$(rollback_state "$DB" calendar)
  [ "$c" != NONE ] || { say "Nothing to roll back: migrations 100 to 105 are not all recorded."; return; }
  l=$(rollback_state "$DB" launch)
  if [ "$c" = SAFE ]; then say "CALENDAR ROLLBACK SAFE only as an empty-table observation: the 7 tables of 103–105 are empty. This does not authorize schema or application rollback."; fi
  if [ "$c" = SAFE ] && [ "$l" = SAFE ]; then say "LAUNCH ROLLBACK SAFE as well only as an empty-table observation; no rollback authorized."; fi
  if [ "$c" = SAFE ] && [ "$l" != SAFE ]; then say "Keep 100–102: ${l#UNSAFE:}. rollback-100-102.sql refuses."; fi
  [ "$c" = SAFE ] && { say "Empty calendar tables only: this is a read-only observation, not rollback authorization. Freeze all writes and obtain independent approval before using the frozen fallback."; return; }
  say "CALENDAR ROLLBACK UNSAFE: ${c#UNSAFE:}"
  say "Live calendar data exists. Do NOT deploy or operate the frozen fallback, run schema rollback, or restore an old backup. Freeze writes and use state-preserving forward recovery (docs/academic-calendar/UPGRADE_100_105.md, section 5)."; exit 3
}

case "${1:-}" in
  production-preflight) MODE=production; preflight ;;
  production-prepare)   MODE=production; prepare ;;
  production-migrate)   MODE=production; migrate ;;
  production-verify)    MODE=production; verify_cmd ;;
  production-diagnostic) MODE=production; diagnostic_cmd ;;
  production-reconcile) MODE=production; reconcile_cmd ;;
  reconcile) MODE=fictional; reconcile_cmd ;;
  rollback-check)       MODE=production; rollback_check ;;
  prepare)              MODE=fictional; prepare ;;
  migrate)              MODE=fictional; migrate ;;
  *) say "usage: bash scripts/hosted-upgrade-calendar.sh production-preflight|production-prepare|production-migrate|production-verify|production-diagnostic|production-reconcile|rollback-check"
     say "       (fictional demo databases only: prepare|migrate)"; exit 2 ;;
esac
