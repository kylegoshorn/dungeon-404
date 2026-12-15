#!/usr/bin/env bash
# Dungeon 404 backup helper for the teacher's Mac. Free: PostgreSQL 17 client tools + openssl + shasum.
#
#   read -rs DATABASE_URL && export DATABASE_URL        # Supabase "Session pooler" string; never saved anywhere
#   bash scripts/d404-backup.sh backup weekly            # weekly | pre-release | quarter-end | holiday | manual
#   bash scripts/d404-backup.sh verify d404_2027-01-08_1530_weekly.dump.enc   # re-verify an existing backup
#   bash scripts/d404-backup.sh list                     # backups and their verification receipts
#   bash scripts/d404-backup.sh cleanup                  # remove leftovers of an interrupted run
#
# A backup is kept only after it has been decrypted, restored into a private throwaway database and every
# table's CONTENTS (row count + checksum of all rows) match the production database. Any unexpected error
# stops the run and deletes everything it made. All files, including the decrypted copy and the throwaway
# database, live inside the encrypted disk image (D404_VAULT, default /Volumes/D404-Backups).
# Works with the macOS default bash 3.2. See docs/BACKUP_AND_RECOVERY.md.
set -Eeuo pipefail
umask 077

HERE=$(cd "$(dirname "$0")/.." && pwd -P)
VAULT=${D404_VAULT:-/Volumes/D404-Backups}
CMD=${1:-help}
WORK=""; PGDATA_DIR=""; KEEP_ON_SUCCESS=""; VERIFIED=""
VPORT=${D404_VERIFY_PORT:-54329}
# Settings that make row text identical on any server (time zone, date and number formats, byte order of text).
NORM="set local timezone to 'UTC'; set local datestyle to 'ISO, YMD'; set local intervalstyle to 'postgres'; set local extra_float_digits to 1; set local bytea_output to 'hex';"
FP_SQL="select format('%s %s %s', t, (xpath('/row/n/text()', x))[1]::text, (xpath('/row/h/text()', x))[1]::text)
  from (select tablename as t, query_to_xml(format('select count(*) as n, md5(coalesce(string_agg(r::text, chr(10) order by r::text collate \"C\"), '''')) as h from public.%I r', tablename), false, true, '') as x
        from pg_tables where schemaname = 'public') z
  union all select 'marker:settings ' || coalesce(md5(obj_description('public.settings'::regclass, 'pg_class')), 'none') || ' -' where to_regclass('public.settings') is not null
  order by 1"

say() { printf '%s\n' "$*"; }
stop() { say ""; say "STOP: $*"; say "Nothing from this run was kept. Fix the problem above, then run the helper again."; exit 1; }
trap 'rc=$?; say ""; say "STOP: unexpected error (line $LINENO, exit code $rc). Nothing from this run was kept."; exit $rc' ERR

cleanup() {
  set +e
  if [ -n "$PGDATA_DIR" ] && [ -f "$PGDATA_DIR/postmaster.pid" ]; then pg_ctl -D "$PGDATA_DIR" -m immediate stop >/dev/null 2>&1; fi
  if [ -n "$WORK" ] && [ -d "$WORK" ]; then rm -rf "$WORK"; fi
  if [ -z "$VERIFIED" ] && [ -n "$KEEP_ON_SUCCESS" ]; then for f in $KEEP_ON_SUCCESS; do rm -f "$f"; done; fi
}
trap cleanup EXIT

sha() { if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1; else sha256sum "$1" | cut -d' ' -f1; fi; }
perm() { if [ "$(uname -s)" = "Darwin" ]; then stat -f %Lp "$1"; else stat -c %a "$1"; fi; }
major() { "$1" --version | sed -E 's/.* ([0-9]+)(\.[0-9]+)*.*/\1/' | head -1; }
need() { command -v "$1" >/dev/null 2>&1 || stop "$1 is not installed. Run: brew install postgresql@17 (then add /opt/homebrew/opt/postgresql@17/bin to PATH)."; }

check_vault() {
  [ -d "$VAULT" ] || stop "The encrypted backup image is not mounted at $VAULT. Double-click D404-Backups.dmg and enter its password."
  [ -w "$VAULT" ] || stop "$VAULT is not writable."
  if [ "$(uname -s)" = "Darwin" ]; then
    diskutil info "$VAULT" 2>/dev/null | grep -Eq '(FileVault|Encrypted):[[:space:]]+Yes' || stop "$VAULT is not an encrypted volume. Create the encrypted image described in docs/BACKUP_AND_RECOVERY.md."
  elif [ "${D404_REHEARSAL:-}" != "1" ]; then
    stop "Not on a Mac: refusing to keep backups outside an encrypted image (D404_REHEARSAL=1 is for the fictional-data rehearsal only)."
  fi
  [ -f "$VAULT/.passphrase" ] || stop "$VAULT/.passphrase is missing (one-time setup step 3)."
  [ "$(perm "$VAULT/.passphrase")" = "600" ] || stop "$VAULT/.passphrase must be private: run chmod 600 $VAULT/.passphrase"
}

# Everything that touches the throwaway database runs with every connection variable removed, through a
# Unix socket inside the vault (no network listener), so it can never reach production by mistake.
local_env() { ( unset DATABASE_URL PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGPASSWORD PGSERVICE PGSERVICEFILE PGPASSFILE PGOPTIONS PGSSLMODE; "$@" ); }
vconn() { printf 'host=%s port=%s dbname=d404_verify user=d404verify' "$WORK/sock" "$VPORT"; }
vpsql() { local_env psql "$(vconn)" -X -q -At -v ON_ERROR_STOP=1 "$@"; }

start_verify_db() {
  need initdb; need pg_ctl
  PGDATA_DIR="$WORK/pg"; mkdir -p "$WORK/sock"
  local_env initdb -D "$PGDATA_DIR" -U d404verify -A trust --no-instructions -E UTF8 --locale=C >/dev/null
  local_env pg_ctl -D "$PGDATA_DIR" -o "-c listen_addresses='' -k $WORK/sock -p $VPORT" -l "$WORK/pg.log" -w start >/dev/null || stop "The throwaway verification database did not start (see above)."
  local_env psql "host=$WORK/sock port=$VPORT dbname=postgres user=d404verify" -X -q -v ON_ERROR_STOP=1 \
    -c "create database d404_verify template template0" -c "create role anon nologin" -c "create role authenticated nologin" >/dev/null
  local dir; dir=$(vpsql -c "select current_setting('data_directory')")
  [ "$(cd "$dir" && pwd -P)" = "$(cd "$PGDATA_DIR" && pwd -P)" ] || stop "Verification database check failed: connected to $dir, not the throwaway database."
  vpsql -c "drop schema public cascade" >/dev/null   # the backup recreates it exactly
}

prod_fp() { psql "$DATABASE_URL" -X -q -At -v ON_ERROR_STOP=1 -c "begin transaction read only" -c "$NORM" -c "$FP_SQL" -c "commit"; }
verify_fp() { vpsql -c "begin transaction read only" -c "$NORM" -c "$FP_SQL" -c "commit"; }

# Decrypt, restore and compare an encrypted backup against a saved fingerprint.
restore_and_compare() { # <enc file> <fingerprint file>
  local enc=$1 fpfile=$2
  say "• Checking the checksum"
  [ "$(sha "$enc")" = "$(cut -d' ' -f1 "$enc.sha256")" ] || stop "Checksum mismatch: $(basename "$enc") is damaged or was changed."
  say "• Decrypting inside the encrypted image"
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$enc" -out "$WORK/verify.dump" -pass file:"$VAULT/.passphrase" 2>"$WORK/openssl.err" \
    || stop "Decryption failed (wrong .passphrase or damaged file): $(head -1 "$WORK/openssl.err")"
  say "• Restoring into a private throwaway database (no network, inside the image)"
  start_verify_db
  local_env pg_restore --exit-on-error --no-owner --no-privileges -d "$(vconn)" "$WORK/verify.dump" 2>"$WORK/restore.err" \
    || stop "The restore reported an error: $(grep -m1 -i error "$WORK/restore.err" || head -1 "$WORK/restore.err")"
  say "• Comparing the contents of every table"
  verify_fp > "$WORK/restored.fp"
  if ! diff -q "$fpfile" "$WORK/restored.fp" >/dev/null; then
    say "Tables that differ:"; { diff "$fpfile" "$WORK/restored.fp" || true; } | { grep '^[<>]' || true; } | cut -c3- | cut -d' ' -f1 | sort -u | sed 's/^/  /'
    stop "The restored copy does not match. This backup is not usable."
  fi
  TABLES=$(grep -vc '^marker:' "$WORK/restored.fp" || true)
  ROWS=$(grep -v '^marker:' "$WORK/restored.fp" | awk '{s+=$2} END {print s+0}')
  PREDATES=0
  if [ -s "$VAULT/deletions/tombstones.txt" ] && [ "$(vpsql -c "select to_regclass('public.students') is not null")" = "t" ]; then
    PREDATES=$(vpsql -c "select encode(sha256(convert_to('d404-tombstone:v1:' || upper(btrim(student_code)), 'UTF8')), 'hex') from students" | grep -c -F -x -f "$VAULT/deletions/tombstones.txt" || true)
  fi
}

target_id() { (cd "$HERE" && node --experimental-strip-types scripts/student-records.ts target 2>/dev/null) || stop "Could not identify the database (is DATABASE_URL set?)."; }

case "$CMD" in
  backup)
    LABEL=${2:-}
    case "$LABEL" in weekly|pre-release|quarter-end|holiday|manual) ;; *) stop "Choose a label: weekly, pre-release, quarter-end, holiday or manual.";; esac
    need pg_dump; need pg_restore; need psql; need openssl; need node
    [ -n "${DATABASE_URL:-}" ] || stop "DATABASE_URL is not set. Run: read -rs DATABASE_URL && export DATABASE_URL"
    case "$DATABASE_URL" in *atizmtqwmhjtdhqqduya*) stop "That is the OASIS database, not Dungeon 404.";; esac
    openssl enc -aes-256-cbc -pbkdf2 -iter 1 -pass pass:check -in /dev/null -out /dev/null 2>/dev/null || stop "This openssl cannot use -pbkdf2. Run: brew install openssl@3 (and put it first on PATH)."
    check_vault
    TARGET=$(target_id)
    SERVER=$(psql "$DATABASE_URL" -X -q -At -v ON_ERROR_STOP=1 -c "show server_version_num" | cut -c1-2)
    [ "$(major pg_dump)" -ge "$SERVER" ] || stop "pg_dump $(major pg_dump) is older than the server ($SERVER). Install postgresql@17."
    say "Dungeon 404 backup · $LABEL · $TARGET"
    STAMP=$(date +%Y-%m-%d_%H%M); BASE="$VAULT/d404_${STAMP}_${LABEL}"
    [ ! -e "$BASE.dump.enc" ] || stop "$(basename "$BASE").dump.enc already exists. Wait a minute and try again."
    WORK="$VAULT/.work-$STAMP-$$"; mkdir -p "$WORK"
    KEEP_ON_SUCCESS="$BASE.dump.enc $BASE.dump.enc.sha256 $BASE.fp $BASE.verified.json"
    say "• Recording the contents of every table (read-only)"
    prod_fp > "$WORK/before.fp"
    say "• Dumping the database (public schema: all Dungeon 404 data)"
    pg_dump "$DATABASE_URL" -Fc --schema=public --no-owner --no-privileges -f "$WORK/backup.dump"
    prod_fp > "$WORK/after.fp"
    diff -q "$WORK/before.fp" "$WORK/after.fp" >/dev/null || stop "The database changed while the backup was running (students were active). Run it again when classes are not in session."
    say "• Encrypting"
    openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$WORK/backup.dump" -out "$BASE.dump.enc" -pass file:"$VAULT/.passphrase"
    rm -f "$WORK/backup.dump"
    printf '%s  %s\n' "$(sha "$BASE.dump.enc")" "$(basename "$BASE.dump.enc")" > "$BASE.dump.enc.sha256"
    cp "$WORK/before.fp" "$BASE.fp"
    restore_and_compare "$BASE.dump.enc" "$BASE.fp"
    printf '{\n  "status": "verified",\n  "file": "%s",\n  "sha256": "%s",\n  "fingerprint_sha256": "%s",\n  "target": "%s",\n  "label": "%s",\n  "tables": %s,\n  "rows": %s,\n  "predates_deletions": %s,\n  "verified_at": "%s"\n}\n' \
      "$(basename "$BASE.dump.enc")" "$(sha "$BASE.dump.enc")" "$(sha "$BASE.fp")" "$TARGET" "$LABEL" "$TABLES" "$ROWS" "$PREDATES" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$BASE.verified.json"
    VERIFIED=1
    say ""; say "BACKUP VERIFIED: $(basename "$BASE.dump.enc")"
    say "  $TABLES tables, $ROWS rows, every table's contents identical after a full restore."
    say "  Receipt: $(basename "$BASE.verified.json")   (the decrypted copy and the throwaway database were deleted)"
    [ "$PREDATES" = "0" ] || say "  Note: contains $PREDATES student(s) deleted later. If ever restored, run the deletion 'reapply' step."
    say "  Eject the D404-Backups image when you are done."
    ;;
  verify)
    FILE=${2:-}; [ -n "$FILE" ] || stop "Name the .dump.enc file to verify."
    need pg_restore; need psql; need openssl
    check_vault
    case "$FILE" in /*) ;; *) FILE="$VAULT/$FILE";; esac
    [ -f "$FILE" ] || stop "$FILE not found."
    FP="${FILE%.dump.enc}.fp"; RECEIPT="${FILE%.dump.enc}.verified.json"
    [ -f "$FP" ] && [ -f "$RECEIPT" ] && [ -f "$FILE.sha256" ] || stop "The .sha256, .fp or .verified.json file for this backup is missing."
    grep -q "\"fingerprint_sha256\": \"$(sha "$FP")\"" "$RECEIPT" || stop "The saved fingerprint does not match its receipt (changed or damaged)."
    WORK="$VAULT/.work-verify-$$"; mkdir -p "$WORK"
    say "Re-verifying $(basename "$FILE")"
    restore_and_compare "$FILE" "$FP"
    VERIFIED=1
    say ""; say "BACKUP VERIFIED AGAIN: $TABLES tables, $ROWS rows, contents identical."
    [ "$PREDATES" = "0" ] || say "  Note: contains $PREDATES student(s) deleted later. If ever restored, run the deletion 'reapply' step."
    ;;
  list)
    check_vault
    for r in "$VAULT"/d404_*.verified.json; do [ -e "$r" ] || { say "No verified backups yet."; break; }
      say "$(basename "${r%.verified.json}")  verified $(sed -n 's/.*"verified_at": "\(.*\)".*/\1/p' "$r")  rows $(sed -n 's/.*"rows": \([0-9]*\).*/\1/p' "$r")"; done
    ;;
  cleanup)
    check_vault
    for d in "$VAULT"/.work-*; do [ -e "$d" ] || continue
      [ -f "$d/pg/postmaster.pid" ] && pg_ctl -D "$d/pg" -m immediate stop >/dev/null 2>&1 || true
      rm -rf "$d"; say "Removed $(basename "$d")"; done
    for f in "$VAULT"/d404_*.dump.enc; do [ -e "$f" ] || continue
      [ -f "${f%.dump.enc}.verified.json" ] || { rm -f "$f" "$f.sha256" "${f%.dump.enc}.fp"; say "Removed unverified $(basename "$f")"; }; done
    say "Clean."
    ;;
  *) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; [ "$CMD" = "help" ] || exit 1 ;;
esac
