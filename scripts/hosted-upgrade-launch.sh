#!/usr/bin/env bash
# Dungeon 404 · guarded upgrade for the January 2027 classroom launch: migrations 100, 101 and 102 ONLY.
# (docs/classroom-experience/PRODUCTION_MIGRATION_100_102.md)
#
# PRODUCTION (post-conversion) MODE: for the converted production database (project jlcadmjgqupqjjjfajma): the
# 22-migration release-candidate upgrade and `npm run prod:convert` have ALREADY been done. This script never converts,
# resets, seeds or restores anything. Run on the teacher's Mac, from a checkout of the approved commit:
#
#   bash scripts/hosted-upgrade-launch.sh production-preflight   # READ-ONLY: identity, migration state, marker, accounts
#   ACK_ACCOUNTS="…" bash scripts/hosted-upgrade-launch.sh production-prepare
#                         # encrypted, restore-verified backup in the vault + full rehearsal on a private copy in the vault
#   ACK_ACCOUNTS="…" bash scripts/hosted-upgrade-launch.sh production-migrate   # typed confirmation; applies 100–102
#   bash scripts/hosted-upgrade-launch.sh production-verify      # READ-ONLY post-migration integrity and security
#   bash scripts/hosted-upgrade-launch.sh rollback-check         # READ-ONLY: is a schema rollback still safe?
#
# FICTIONAL MODE (unchanged guard, for fictional demo databases and local rehearsal only): `prepare` / `migrate`.
# It refuses any database with a real (non-demo) account or the production marker, exactly as before.
#
# Safeguards (both modes):
#   - the connection string is typed at a hidden prompt, never printed, never saved; OASIS (atizmtqwmhjtdhqqduya) is
#     refused anywhere in it, and in production mode the project is identified exactly (host or pooler user name);
#   - every migration file must match its approved full SHA-256 (the 22 from ab6e745, the 3 from 2471c04); no others;
#   - every database check runs in a READ ONLY transaction; only `migrate` writes, after a typed confirmation;
#   - backups go ONLY through scripts/d404-backup.sh into the mounted, encrypted vault (/Volumes/D404-Backups from
#     ~/Documents/D404-Backups.dmg); the rehearsal copy, its socket and every report also live inside the vault and
#     the copy listens on no network port; nothing is written to ~/dungeon404-backups or anywhere else;
#   - migrate refuses unless the receipt of a verified backup matches this database, its migration state, its
#     production marker and its CURRENT contents; pre-conversion-quarantine/ is never read, changed, moved or deleted
#     (the script checks its listing is unchanged before and after).
# Rehearsal on throwaway local PostgreSQL with fictional data: bash scripts/rehearse-hosted-upgrade-launch.sh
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
# …and of the only three files this script may apply (identical to the Classroom Experience checkpoint 2471c04).
APPROVED="100_student_registration.sql:9f6c7ae7ddf6e47dabb31bbe1be7a110f4993b4877771707ada639932b3c80ac
101_academic_calendar.sql:b9e8b8bd27cbd28c10ba6e42a2af7740e115a035317c098ea02c5c3c9338a3ed
102_cookbook.sql:14ae44f0e40f4bea669b9f9ac1aabb61e3c5385defbd0563ab5788e496c45db5"
BASE_MIGRATIONS="001_dungeon_core.sql,002_live_checkpoint.sql,003_broadcast_room.sql,004_weekly_xp_import.sql,005_season_automation.sql,006_classroom_quiet.sql,007_lesson_library.sql,008_bell_work.sql,009_bell_attendance.sql,010_bell_grading.sql,011_curriculum_engine.sql,012_mission_timer.sql,013_student_identity_minimization.sql,014_east_time.sql,015_bell_guidance_history.sql,016_non_bell_attendance.sql,050_hall_of_legends.sql,060_crawler_intake.sql,070_account_security.sql,080_student_pin_policy.sql,090_ascension_progression.sql,091_ascension_row_security.sql"
PENDING_MIGRATIONS="100_student_registration.sql,101_academic_calendar.sql,102_cookbook.sql"
ALL_MIGRATIONS="$BASE_MIGRATIONS,$PENDING_MIGRATIONS"
# Tables the 22-file baseline must already have (46 from 005–070 + 4 from 015–091).
BASE_TABLES="'season_calendars','season_deliveries','classroom_presentation','lesson_templates','classroom_lessons','classroom_schedules','bell_sessions','bell_roster','bell_responses','bell_response_revisions','bell_attendance','bell_checkins','bell_makeups','grading_policies','bell_evaluations','bell_week_grades','bell_review_flags','grading_batches','bell_suggestions','canvas_exports','recognition_settings','recognition_prefs','weekly_awards','recognition_dismissals','showcase_entries','enrollment_history','student_contacts','roster_imports','quarter_plans','curriculum_imports','curriculum_quarters','curriculum_items','curriculum_item_versions','pacing_plans','pacing_entries','curriculum_links','mission_timers','identity_policy','east_time_teams','east_time_teachers','east_time_team_teachers','east_time_members','east_time_reports','east_time_notifications','east_time_mail','east_time_nonces','bell_guidance_revisions','classroom_non_bell_attendance','ascension_progress','ascension_events'"
BASE_TABLE_COUNT=50
# Tables 100–102 create: none may exist before, all must exist after.
NEW_TABLES="'classroom_registration','student_registrations','academic_calendar_exceptions','academic_semesters','cookbook_notes','cookbook_note_versions','cookbook_reflections','cookbook_quarter_lessons','cookbook_sequence_changes'"
NEW_TABLE_COUNT=9
MARK=dungeon404:production

ROOT=$(cd "$(dirname "$0")/.." && pwd)
BACKUP="$ROOT/scripts/d404-backup.sh"
export D404_VAULT=${D404_VAULT:-/Volumes/D404-Backups}
VAULT=$D404_VAULT
RUNS="$VAULT/launch-upgrade"
QUAR="$VAULT/pre-conversion-quarantine"
LOCAL_PORT=${D404_RESTORE_PORT:-55433}
W=""

say()  { printf '%s\n' "$*"; }
ok()   { printf '  ✔ %s\n' "$*"; }
die()  { printf '\n  ✘ STOPPED: %s\n  Nothing further was done. Send this message to Claude.\n' "$*" >&2; exit 1; }
sha()  { (sha256sum "$1" 2>/dev/null || shasum -a 256 "$1") | cut -c1-64; }
strsha() { if command -v shasum >/dev/null 2>&1; then printf '%s' "$1" | shasum -a 256 | cut -c1-64; else printf '%s' "$1" | sha256sum | cut -c1-64; fi; }
field() { sed -n "s/^  \"$2\": \"\{0,1\}\([^\",]*\)\"\{0,1\},\{0,1\}\$/\1/p" "$1" | head -1; }   # JSON receipt field
kv() { sed -n "s/^$2=//p" "$1" | head -1; }                                                     # PREPARED field

cleanup_work() {   # the rehearsal copy lives inside the vault; stop it and remove it on every exit
  set +e
  if [ -n "$W" ] && [ -d "$W" ]; then
    [ -f "$W/pg/postmaster.pid" ] && pg_ctl -D "$W/pg" -m immediate -w stop >/dev/null 2>&1
    rm -rf "$W"
  fi
}
trap cleanup_work EXIT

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
  for pair in $BASELINE_HASHES $APPROVED; do
    f=${pair%%:*}; h=${pair##*:}
    [ -f "$ROOT/db/migrations/$f" ] || die "$f is missing from this checkout."
    actual=$(sha "$ROOT/db/migrations/$f")
    [ "$actual" = "$h" ] || die "$f hash $actual does not match the approved $h."
  done
  local extra; extra=$(ls "$ROOT/db/migrations" | grep -E '\.sql$' | grep -vxE "${ALL_MIGRATIONS//,/|}" || true)
  [ -z "$extra" ] || die "unapproved migration file(s) present: $extra"
  ok "the 22 applied files and the 3 launch files match their approved full SHA-256; no other migration files"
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
  if [ -n "${D404_TEST_DATABASE_URL:-}" ]; then   # automated rehearsal only: a LOCAL database, never hosted
    case "$D404_TEST_DATABASE_URL" in *"$OASIS_REF"*) die "that is the OASIS project. Dungeon 404 must never touch it.";; esac
    case "$D404_TEST_DATABASE_URL" in *@127.0.0.1:*|*@localhost:*|*@localhost/*|*@127.0.0.1/*) DB="$D404_TEST_DATABASE_URL"; TARGET=local-test; LABEL=local-test;;
      *) die "D404_TEST_DATABASE_URL must point at localhost.";; esac
    TARGET_ID=$(cd "$ROOT" && DATABASE_URL="$DB" node --experimental-strip-types scripts/student-records.ts target 2>/dev/null) || die "could not identify the test database."
    return
  fi
  say ""; say "Paste the Supabase *Session pooler* connection string for project $PROJECT_REF"
  say "(Supabase → Connect → Session pooler, with your database password filled in). Nothing is shown while you paste."
  DB=""; IFS= read -rs -p "Connection string: " DB || true; say ""
  case "$DB" in postgres://*|postgresql://*) ;; *) die "that does not look like a postgres:// connection string.";; esac
  case "$DB" in *"$OASIS_REF"*) die "that is the OASIS project. Dungeon 404 must never touch it.";; esac
  local ref; ref=$(url_ref "$DB")
  [ "$ref" = "$PROJECT_REF" ] || die "the connection string identifies project '${ref:-unknown}', not $PROJECT_REF (checked on the host or pooler user name, not anywhere in the text)."
  TARGET=hosted; LABEL=$PROJECT_REF; TARGET_ID="supabase:$PROJECT_REF"
  ok "connection string accepted for project $PROJECT_REF (not displayed)"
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

history_verdict() {   # $1 recorded history, $2 label: explains every state other than the 22-file baseline
  local migs=$1 n
  [ "$migs" = "$BASE_MIGRATIONS" ] && return 0
  [ "$migs" = "$ALL_MIGRATIONS" ] && die "$2: migrations 100, 101 and 102 are already recorded (25 files). Nothing to apply: run production-verify."
  case ",$migs," in *,100_*|*,101_*|*,102_*) die "$2: only part of 100–102 is recorded. The runner applies all three in one transaction, so this was done by hand. Do not retry; stop and send this to Claude (forward recovery, never a restore of an old backup).";; esac
  n=$(printf '%s' "$migs" | tr ',' '\n' | grep -c . || true)
  [ "$n" = 17 ] && die "$2: the database is still at the 17-file baseline. It is not the converted production database this script expects."
  die "$2: migration history ($n files) is not exactly the 22 release-candidate files."
}

check_schema() {   # $1 url, $2 label
  local base new cols pincol norls grants
  IFS='|' read -r base new cols pincol norls grants <<<"$(schema_state "$1")"
  [ "$base" = "$BASE_TABLE_COUNT" ] && [ "$cols" = 3 ] && [ "$pincol" = 1 ] || die "$2: baseline schema incomplete ($base of $BASE_TABLE_COUNT tables, $cols of 3 account columns, PIN column=$pincol)."
  ok "$2: baseline schema present ($BASE_TABLE_COUNT tables, account-security and PIN columns)"
  [ "$new" = 0 ] || die "$2: $new of the tables from 100–102 exist without a recorded migration. Something ran by hand: compare the history and stop."
  ok "$2: none of the 100, 101, 102 tables exist yet"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] || die "$2: security baseline failed (no RLS=$norls, grants=$grants)."
  ok "$2: security baseline: RLS everywhere, 0 Data API grants"
}

# Production (post-conversion) state: exact history, conversion marker, staff present, no demo accounts, counts acknowledged.
check_production() {   # $1 url, $2 label, $3 require-ack (yes|no)
  local migs mark summary demo unknown admins teachers
  migs=$(migrations_of "$1") || die "$2: could not read schema_migrations (read-only)."
  history_verdict "$migs" "$2"
  ok "$2: migration history is exactly the 22 release-candidate files"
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
  if [ "$migs" != "$BASE_MIGRATIONS" ]; then
    [ "$(printf '%s' "$migs" | tr ',' '\n' | grep -c . || true)" = 17 ] && die "$2: the database is still at the 17-file baseline. Run the release-candidate upgrade (scripts/hosted-upgrade.sh from commit ab6e745) first."
    die "$2: migration history is not exactly the 22 release-candidate files."
  fi
  ok "$2: migration history is exactly the 22 release-candidate files"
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
  ok "$2: applied exactly 100, 101, 102; none of the 22 earlier migrations ran again"
}

post_verify() {   # $1 url, $2 expected fingerprint (or empty), $3 label — READ ONLY
  local s migs base new norls grants pols chk mark
  s=$(ro "$1" "select concat_ws('|',
    (select string_agg(name, ',' order by name) from schema_migrations),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($BASE_TABLES)),
    (select count(*) from pg_tables where schemaname='public' and tablename in ($NEW_TABLES)),
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname<>'schema_migrations'),
    (select count(*) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')),
    (select count(*) from pg_policies where schemaname='public'),
    (select count(*) from pg_constraint where conname='enrollment_history_reason_check' and pg_get_constraintdef(oid) like '%registration%' and convalidated))")
  IFS='|' read -r migs base new norls grants pols chk <<<"$s"
  [ "$migs" = "$ALL_MIGRATIONS" ] || die "$3: migration history is not the expected 25 files."
  ok "$3: all 25 migrations recorded"
  [ "$base" = "$BASE_TABLE_COUNT" ] && [ "$new" = "$NEW_TABLE_COUNT" ] || die "$3: $base of $BASE_TABLE_COUNT baseline tables and $new of $NEW_TABLE_COUNT new tables exist."
  ok "$3: $BASE_TABLE_COUNT baseline tables kept; 9 new tables (registration, academic calendar, Cookbook)"
  [ "$norls" = 0 ] && [ "$grants" = 0 ] && [ "$pols" = 0 ] || die "$3: security check failed (tables without RLS=$norls, Data API grants=$grants, policies=$pols)."
  ok "$3: RLS on every table (new ones included), 0 Data API grants, 0 policies"
  [ "$chk" = 1 ] || die "$3: the enrollment history reason check was not widened and validated."
  ok "$3: enrollment history reason check widened (adds 'registration') and validated against every existing row"
  if [ "$MODE" = production ]; then
    mark=$(marker_of "$1"); case "$mark" in "$MARK"*) ok "$3: production conversion marker still present";; *) die "$3: the production marker is gone after the upgrade.";; esac
  fi
  if [ -n "$2" ]; then
    local f; f=$(fingerprint "$1")
    [ "$f" = "$2" ] || die "$3: existing records changed (content fingerprint differs)."
    ok "$3: every existing table identical, row by row ($(tables_in "$f") tables, credentials included)"
  fi
}

run_migrate() {   # $1 url → prints the runner's "Applied migrations:" line
  (cd "$ROOT" && env -u AUTO_MIGRATE DATABASE_URL="$1" AUTO_MIGRATE=false npm run -s db:migrate 2>>"${RUN:-/dev/null}/migrate-stderr.log" | grep '^Applied migrations:')
}

rollback_state() {   # SAFE | UNSAFE:<counts> | NONE  — READ ONLY
  local migs; migs=$(migrations_of "$1")
  [ "$migs" = "$ALL_MIGRATIONS" ] || { echo NONE; return; }
  local d; d=$(ro "$1" "select concat_ws(',',
    (select 'classroom_registration=' || count(*) from classroom_registration), (select 'student_registrations=' || count(*) from student_registrations),
    (select 'academic_calendar_exceptions=' || count(*) from academic_calendar_exceptions), (select 'academic_semesters=' || count(*) from academic_semesters),
    (select 'cookbook_notes=' || count(*) from cookbook_notes), (select 'cookbook_note_versions=' || count(*) from cookbook_note_versions),
    (select 'cookbook_reflections=' || count(*) from cookbook_reflections), (select 'cookbook_quarter_lessons=' || count(*) from cookbook_quarter_lessons),
    (select 'cookbook_sequence_changes=' || count(*) from cookbook_sequence_changes),
    (select 'registration_history=' || count(*) from enrollment_history where reason = 'registration'))")
  if printf '%s' "$d" | tr ',' '\n' | grep -qv '=0$'; then echo "UNSAFE:$(printf '%s' "$d" | tr ',' '\n' | grep -v '=0$' | paste -sd, -)"; else echo SAFE; fi
}

# ---------------------------------------------------------------- backup binding (receipt ↔ database ↔ state ↔ file)
check_receipt() {   # $1 receipt path, $2 expected .dump.enc sha (or empty) — fails closed on any mismatch
  local r=$1 base enc fp want_marker age vat
  case "$r" in *pre-conversion-quarantine*) die "a quarantined backup can never vouch for an upgrade.";; esac
  case "$r" in "$VAULT"/d404_*_pre-release.verified.json) ;; *) die "the receipt is not a pre-release backup at the top of the vault.";; esac
  [ -f "$r" ] || die "backup receipt $(basename "$r") not found in the vault."
  base=${r%.verified.json}; enc="$base.dump.enc"; fp="$base.fp"
  [ -f "$enc" ] && [ -f "$enc.sha256" ] && [ -f "$fp" ] || die "the backup, its .sha256 or its .fp is missing next to $(basename "$r")."
  [ "$(field "$r" status)" = verified ] || die "the receipt does not say verified."
  [ "$(field "$r" sha256)" = "$(sha "$enc")" ] && [ "$(cut -c1-64 "$enc.sha256")" = "$(sha "$enc")" ] || die "the encrypted backup does not match its receipt (changed or damaged)."
  [ -z "$2" ] || [ "$2" = "$(sha "$enc")" ] || die "the encrypted backup is not the one prepare verified."
  [ "$(field "$r" fingerprint_sha256)" = "$(sha "$fp")" ] || die "the saved fingerprint does not match its receipt."
  [ "$(field "$r" target)" = "$TARGET_ID" ] || die "the receipt is for $(field "$r" target), not this database ($TARGET_ID)."
  [ "$(field "$r" migrations)" = 22 ] && [ "$(field "$r" migrations_sha256)" = "$(strsha "$BASE_MIGRATIONS")" ] || die "the receipt was taken at a different migration state (not the 22-file baseline)."
  want_marker=none; [ "$MODE" = production ] && want_marker=present
  [ "$(field "$r" production_marker)" = "$want_marker" ] || die "the receipt's production marker is '$(field "$r" production_marker)', expected '$want_marker'."
  vat=$(node -e 'process.stdout.write(String(Math.floor(Date.parse(process.argv[1]) / 1000) || 0))' "$(field "$r" verified_at)")
  age=$(( $(date -u +%s) - vat ))
  [ "$vat" -gt 0 ] && [ "$age" -ge 0 ] && [ "$age" -lt 86400 ] || die "the backup receipt is more than 24 hours old (or undated). Run prepare again."
  ok "verified backup receipt matches: $(basename "$enc") · $TARGET_ID · 22 migrations · marker $want_marker · $(field "$r" rows) rows"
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
  say ""; say "PREFLIGHT PASSED. $LABEL is the converted production database at the 22-file state; 100–102 are pending."
  say "If these counts are what you expect, the next step uses:  ACK_ACCOUNTS=\"$ACCOUNTS\""
}

prepare() {
  say "== Dungeon 404 · LAUNCH UPGRADE PREPARE ($MODE mode: read-only on the database; encrypted backup; private rehearsal) =="
  check_tools; check_hashes
  bash "$BACKUP" vault-check || die "the encrypted backup vault check failed (see above)."
  ok "vault mounted from the encrypted image, passphrase file private"
  local q0; q0=$(quarantine_state)
  ask_url
  check_state "$DB" "$TARGET" yes
  mkdir -p "$RUNS"; chmod 700 "$RUNS"
  RUN="$RUNS/run-$(date +%Y%m%d-%H%M%S)-$$"; mkdir "$RUN"
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  say "run folder (inside the vault): $RUN"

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
  rm -f "$W/copy.dump"
  [ "$(ro "$L" "select inet_server_addr() is null")" = t ] || die "the rehearsal copy is reachable over a network address."
  [ "$(fingerprint "$L")" = "$f1" ] || die "the restored copy does not match the database (content fingerprint differs)."
  ok "copy restored from the encrypted backup matches the database exactly (every table, row by row)"
  check_state "$L" "rehearsal copy" yes
  local a; a=$(run_migrate "$L") || die "the rehearsal migration failed on the copy."
  say "    $a"
  check_applied "$a" "rehearsal"
  post_verify "$L" "$f1" "rehearsal"
  a=$(run_migrate "$L"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "rehearsal: repeat run applies nothing"
  [ "$(rollback_state "$L")" = SAFE ] || die "rehearsal: a fresh upgrade should be safe to roll back."
  psql "$L" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-100-102.sql" >/dev/null || die "rehearsal: rollback of the empty new tables failed."
  [ "$(migrations_of "$L")" = "$BASE_MIGRATIONS" ] && [ "$(fingerprint "$L")" = "$f1" ] || die "rehearsal: rollback did not return the copy to its exact earlier state."
  ok "rehearsal: schema rollback while the new tables are empty returns the exact earlier state"
  a=$(run_migrate "$L"); check_applied "$a" "rehearsal forward recovery"
  post_verify "$L" "$f1" "rehearsal forward recovery"
  cleanup_work; W=""
  ok "private copy stopped and deleted (nothing decrypted is left in the vault)"

  [ "$(quarantine_state)" = "$q0" ] || die "pre-conversion-quarantine changed during prepare."
  ok "pre-conversion-quarantine untouched"
  printf '%s\n' "$f1" > "$RUN/launch.fp"
  { echo "mode=$MODE"; echo "target=$TARGET_ID"; echo "receipt=$(basename "$rec")"; echo "enc_sha256=$(sha "$VAULT/$enc")"
    echo "accounts=$ACCOUNTS"; echo "launch_fp_sha256=$(strsha "$f1")"; echo "quarantine=$q0"; echo "prepared_epoch=$(date -u +%s)"; } > "$RUN/PREPARED"
  say ""; say "PREPARE PASSED. Encrypted backup verified ($(basename "$enc")) and the upgrade rehearsed on an exact private copy."
  if [ "$MODE" = production ]; then say "Next (quiet window, nobody signed in): ACK_ACCOUNTS=\"$ACCOUNTS\" bash scripts/hosted-upgrade-launch.sh production-migrate"
  else say "Next: bash scripts/hosted-upgrade-launch.sh migrate"; fi
  say "Report (no secrets, no names): $REPORT"
}

migrate() {
  say "== Dungeon 404 · LAUNCH UPGRADE MIGRATE ($MODE mode: writes 100, 101, 102) =="
  check_tools; check_hashes
  bash "$BACKUP" vault-check || die "the encrypted backup vault check failed (see above)."
  RUN=$(latest_run); [ -n "$RUN" ] && [ -f "$RUN/PREPARED" ] || die "no successful prepare run found in $RUNS. Run prepare first."
  [ ! -f "$RUN/MIGRATED" ] || die "the last prepare was already used by a completed migrate run. Run prepare again."
  [ "$(kv "$RUN/PREPARED" mode)" = "$MODE" ] || die "the last prepare was made in $(kv "$RUN/PREPARED" mode) mode, not $MODE mode."
  local age=$(( $(date -u +%s) - $(kv "$RUN/PREPARED" prepared_epoch) ))
  [ "$age" -lt 86400 ] || die "the last prepare is more than 24 hours old. Run prepare again."
  REPORT="$RUN/report.txt"; exec > >(tee -a "$REPORT") 2>&1
  ask_url
  [ "$(kv "$RUN/PREPARED" target)" = "$TARGET_ID" ] || die "the last prepare was for $(kv "$RUN/PREPARED" target), not $TARGET_ID."
  local f1; f1=$(cat "$RUN/launch.fp")
  [ "$(strsha "$f1")" = "$(kv "$RUN/PREPARED" launch_fp_sha256)" ] || die "the saved fingerprint of the prepare run was changed."
  [ "$(quarantine_state)" = "$(kv "$RUN/PREPARED" quarantine)" ] || die "pre-conversion-quarantine changed since prepare. Stop and find out why."

  # Interrupted earlier run: the runner applies 100–102 in ONE transaction, so the database holds either 22 or 25.
  if [ -f "$RUN/MIGRATING" ]; then
    local migs; migs=$(migrations_of "$DB")
    if [ "$migs" = "$ALL_MIGRATIONS" ]; then
      say "  An earlier migrate run was interrupted after its transaction committed. Verifying it now (read-only):"
      post_verify "$DB" "$f1" "$TARGET (completed earlier run)"
      [ "$MODE" != production ] || [ "$(accounts_of "$DB" | cut -d'|' -f1)" = "$(kv "$RUN/PREPARED" accounts)" ] || die "account counts differ from the prepare run."
      touch "$RUN/MIGRATED"; say ""; say "LAUNCH MIGRATION VERIFIED (the interrupted run had committed: 25 migrations). Nothing was re-applied."
      return
    elif [ "$migs" = "$BASE_MIGRATIONS" ] && [ "$(schema_state "$DB" | cut -d'|' -f2)" = 0 ]; then
      say "  An earlier migrate run was interrupted before its transaction committed: PostgreSQL discarded it; nothing was applied."
      rm -f "$RUN/MIGRATING"
    else
      die "an earlier migrate run was interrupted and the database is in an unexpected state. Do not retry; send this to Claude."
    fi
  fi

  check_receipt "$VAULT/$(kv "$RUN/PREPARED" receipt)" "$(kv "$RUN/PREPARED" enc_sha256)"
  [ "$(fingerprint "$DB")" = "$f1" ] || die "the data changed since the verified backup. Run prepare again so the backup is current."
  check_state "$DB" "$TARGET (re-checked before writing)" yes
  [ "$ACCOUNTS" = "$(kv "$RUN/PREPARED" accounts)" ] || die "account counts differ from the prepare run."
  say ""; say "This applies 100, 101 and 102 (and nothing else) to $LABEL. Verified backup: $(kv "$RUN/PREPARED" receipt)"
  local c=""; read -r -p "Type  MIGRATE $LABEL  to continue: " c || true
  [ "$c" = "MIGRATE $LABEL" ] || die "confirmation not typed; nothing applied."
  touch "$RUN/MIGRATING"
  local t0 a; t0=$(date +%s)
  a=$(run_migrate "$DB") || die "the migration run failed. It ran in one transaction, so nothing was applied. Do not retry; send this to Claude."
  say "  $a  ($(( $(date +%s) - t0 )) s)"
  check_applied "$a" "$TARGET"
  post_verify "$DB" "$f1" "$TARGET"
  a=$(run_migrate "$DB"); [ "$a" = "Applied migrations: (none pending)" ] || die "repeat run applied something: $a"
  ok "$TARGET: repeat run applies nothing"
  if [ "$MODE" = production ]; then
    [ "$(accounts_of "$DB" | cut -d'|' -f1)" = "$(kv "$RUN/PREPARED" accounts)" ] || die "account counts changed during the upgrade."
    ok "$TARGET: account counts unchanged ($(kv "$RUN/PREPARED" accounts))"
  fi
  [ "$(quarantine_state)" = "$(kv "$RUN/PREPARED" quarantine)" ] || die "pre-conversion-quarantine changed during migrate."
  ok "pre-conversion-quarantine untouched"
  touch "$RUN/MIGRATED"
  say ""; say "LAUNCH MIGRATION APPLIED AND VERIFIED (25 migrations). AUTO_MIGRATE was not changed. No conversion, seed or content sync was run."
  say "Report (no secrets, no names): $REPORT  — paste it to Claude."
}

verify_cmd() {
  say "== Dungeon 404 · PRODUCTION VERIFY (READ ONLY) =="
  check_tools; check_hashes; ask_url
  post_verify "$DB" "" "$TARGET"
  local summary demo unknown admins teachers
  IFS='|' read -r summary demo unknown admins teachers <<<"$(accounts_of "$DB")"
  [ "$demo" = 0 ] && [ "$unknown" = 0 ] || die "$TARGET: $demo demo account(s), $unknown unknown role(s)."
  ok "$TARGET: accounts (counts only): $summary; 0 demo accounts"
  [ -z "${ACK_ACCOUNTS:-}" ] || [ "$ACK_ACCOUNTS" = "$summary" ] || die "$TARGET: ACK_ACCOUNTS=\"$ACK_ACCOUNTS\" but the database has \"$summary\"."
  say ""; say "VERIFY PASSED: 25 migrations, 9 new tables with RLS and no Data API grants, marker present, accounts as listed."
}

rollback_check() {
  say "== Dungeon 404 · ROLLBACK CHECK (READ ONLY) =="
  check_tools; ask_url
  local s; s=$(rollback_state "$DB")
  case "$s" in
    NONE) say "Nothing to roll back: migrations 100–102 are not all recorded.";;
    SAFE) say "ROLLBACK SAFE: the 9 new tables are empty and no registration history exists. A schema rollback (db/ops/rollback-100-102.sql) would lose nothing. Prefer an application rollback: the additive schema is harmless to the previous app.";;
    *) say "ROLLBACK UNSAFE: ${s#UNSAFE:}"
       say "Live registration, calendar or Cookbook data exists. Do NOT run rollback-100-102.sql (it refuses) and do NOT restore an old backup. Use an application rollback plus forward recovery."; exit 3;;
  esac
}

case "${1:-}" in
  production-preflight) MODE=production; preflight ;;
  production-prepare)   MODE=production; prepare ;;
  production-migrate)   MODE=production; migrate ;;
  production-verify)    MODE=production; verify_cmd ;;
  rollback-check)       MODE=production; rollback_check ;;
  prepare)              MODE=fictional; prepare ;;
  migrate)              MODE=fictional; migrate ;;
  *) say "usage: bash scripts/hosted-upgrade-launch.sh production-preflight|production-prepare|production-migrate|production-verify|rollback-check"
     say "       (fictional demo databases only: prepare|migrate)"; exit 2 ;;
esac
