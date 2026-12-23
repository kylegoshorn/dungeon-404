#!/usr/bin/env bash
# Dungeon 404 backup helper for the teacher's Mac. Free: PostgreSQL 17 client tools + openssl + shasum.
#
#   read -rs DATABASE_URL && export DATABASE_URL        # Supabase "Session pooler" string; never saved anywhere
#   bash scripts/d404-backup.sh backup weekly            # weekly | pre-release | quarter-end | holiday | manual
#   bash scripts/d404-backup.sh verify d404_2027-01-08_1530_weekly.dump.enc   # re-verify an existing backup
#   bash scripts/d404-backup.sh list                     # backups and their verification receipts
#   bash scripts/d404-backup.sh cleanup                  # remove leftovers of an interrupted run
#   bash scripts/d404-backup.sh vault-check              # is the encrypted image really mounted? (no database)
#   bash scripts/d404-backup.sh fingerprint              # read-only content fingerprint of DATABASE_URL (one hash)
#
# A backup is kept only after it has been decrypted, restored into a private throwaway database and every
# table's CONTENTS (row count + checksum of all rows) match the production database. Any unexpected error
# stops the run and deletes everything it made. All files, including the decrypted copy and the throwaway
# database, live inside the encrypted disk image (D404_VAULT, default /Volumes/D404-Backups), which must be a mounted,
# encrypted volume attached from D404_VAULT_IMAGE (default ~/Documents/D404-Backups.dmg): a folder that merely has the
# expected name is refused. The receipt records the database, its migration history and its production marker, so a
# receipt can only vouch for the database state it was taken from. pre-conversion-quarantine/ is never touched.
# Works with the macOS default bash 3.2. See docs/BACKUP_AND_RECOVERY.md.
set -Eeuo pipefail
umask 077

HERE=$(cd "$(dirname "$0")/.." && pwd -P)
VAULT=${D404_VAULT:-/Volumes/D404-Backups}
VAULT_IMAGE=${D404_VAULT_IMAGE:-$HOME/Documents/D404-Backups.dmg}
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
perm() { stat -c %a "$1" 2>/dev/null || stat -f %Lp "$1"; }
devno() { stat -c %d "$1" 2>/dev/null || stat -f %d "$1"; }
major() { "$1" --version | sed -E 's/.* ([0-9]+)(\.[0-9]+)*.*/\1/' | head -1; }
need() { command -v "$1" >/dev/null 2>&1 || stop "$1 is not installed. Run: brew install postgresql@17 (then add /opt/homebrew/opt/postgresql@17/bin to PATH)."; }

# The vault must be the encrypted disk image itself, mounted: not a symbolic link, not an ordinary folder that happens
# to have the expected name (its device differs from its parent's), reported by diskutil as an encrypted volume
# mounted exactly there, and attached by hdiutil from the expected .dmg file.
image_mounted_at_vault() {
  hdiutil info 2>/dev/null | awk -v img="$VAULT_IMAGE" -v mnt="$VAULT" '
    /^=+[[:space:]]*$/ { sec = ""; next }
    /^image-path[[:space:]]*:/ { sub(/^image-path[[:space:]]*:[[:space:]]*/, ""); sec = $0; next }
    { n = split($0, f, "\t"); last = f[n]; gsub(/^[[:space:]]+|[[:space:]]+$/, "", last); if (sec == img && last == mnt) found = 1 }
    END { exit found ? 0 : 1 }'
}
check_vault() {
  [ ! -L "$VAULT" ] || stop "$VAULT is a symbolic link, not the mounted backup image."
  [ -d "$VAULT" ] || stop "The encrypted backup image is not mounted at $VAULT. Double-click D404-Backups.dmg and enter its password."
  [ "$(devno "$VAULT")" != "$(devno "$(dirname "$VAULT")")" ] || stop "$VAULT is an ordinary folder, not a mounted disk image. Eject nothing; move that folder aside, then double-click D404-Backups.dmg."
  [ -w "$VAULT" ] || stop "$VAULT is not writable."
  case "$(uname -s)" in
    Darwin)
      local info; info=$(diskutil info "$VAULT" 2>/dev/null) || stop "diskutil cannot describe $VAULT, so it is not a mounted volume."
      printf '%s\n' "$info" | grep -Eq "^[[:space:]]*Mount Point:[[:space:]]+$VAULT[[:space:]]*\$" || stop "diskutil does not report $VAULT as a mount point."
      printf '%s\n' "$info" | grep -Eq '(FileVault|Encrypted):[[:space:]]+Yes' || stop "$VAULT is not an encrypted volume. Create the encrypted image described in docs/BACKUP_AND_RECOVERY.md."
      [ -f "$VAULT_IMAGE" ] || stop "The encrypted image file $VAULT_IMAGE was not found (set D404_VAULT_IMAGE if you keep it elsewhere)."
      image_mounted_at_vault || stop "$VAULT is not attached from $VAULT_IMAGE. Eject it and open D404-Backups.dmg."
      ;;
    *) stop "Not on a Mac: refusing to keep backups outside an encrypted macOS disk image. (The fictional-data rehearsal emulates the macOS tools; see scripts/rehearse-backup.sh.)" ;;
  esac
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

# Migration history and production marker of the live database (read-only): bound into the receipt.
prod_state() { psql "$DATABASE_URL" -X -q -At -v ON_ERROR_STOP=1 -c "begin transaction read only" -c "select (select coalesce(string_agg(name, ',' order by name), '') from schema_migrations) || '|' || coalesce((select case when obj_description(to_regclass('public.settings'), 'pg_class') like 'dungeon404:production%' then 'present' end), 'none')" -c "commit"; }
strsha() { if command -v shasum >/dev/null 2>&1; then printf '%s' "$1" | shasum -a 256 | cut -d' ' -f1; else printf '%s' "$1" | sha256sum | cut -d' ' -f1; fi; }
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
    STAMP=$(date +%Y-%m-%d_%H%M%S); BASE="$VAULT/d404_${STAMP}_${LABEL}"
    [ ! -e "$BASE.dump.enc" ] || stop "$(basename "$BASE").dump.enc already exists. Wait a second and try again."
    WORK="$VAULT/.work-$STAMP-$$"; mkdir -p "$WORK"
    KEEP_ON_SUCCESS="$BASE.dump.enc $BASE.dump.enc.sha256 $BASE.fp $BASE.verified.json"
    say "• Recording the contents of every table and the migration history (read-only)"
    STATE=$(prod_state) || stop "Could not read schema_migrations (is this a Dungeon 404 database?)."
    MIGS=${STATE%|*}; MARK=${STATE##*|}
    prod_fp > "$WORK/before.fp"
    say "• Dumping the database (public schema: all Dungeon 404 data)"
    pg_dump "$DATABASE_URL" -Fc --schema=public --no-owner --no-privileges -f "$WORK/backup.dump"
    prod_fp > "$WORK/after.fp"
    diff -q "$WORK/before.fp" "$WORK/after.fp" >/dev/null || stop "The database changed while the backup was running (students were active). Run it again when classes are not in session."
    [ "$(prod_state)" = "$STATE" ] || stop "The migration history changed while the backup was running."
    say "• Encrypting"
    openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$WORK/backup.dump" -out "$BASE.dump.enc" -pass file:"$VAULT/.passphrase"
    rm -f "$WORK/backup.dump"
    printf '%s  %s\n' "$(sha "$BASE.dump.enc")" "$(basename "$BASE.dump.enc")" > "$BASE.dump.enc.sha256"
    cp "$WORK/before.fp" "$BASE.fp"
    restore_and_compare "$BASE.dump.enc" "$BASE.fp"
    printf '{\n  "status": "verified",\n  "file": "%s",\n  "sha256": "%s",\n  "fingerprint_sha256": "%s",\n  "target": "%s",\n  "label": "%s",\n  "tables": %s,\n  "rows": %s,\n  "migrations": %s,\n  "migrations_sha256": "%s",\n  "production_marker": "%s",\n  "vault_image": "%s",\n  "predates_deletions": %s,\n  "verified_at": "%s"\n}\n' \
      "$(basename "$BASE.dump.enc")" "$(sha "$BASE.dump.enc")" "$(sha "$BASE.fp")" "$TARGET" "$LABEL" "$TABLES" "$ROWS" "$(printf '%s' "$MIGS" | tr ',' '\n' | grep -c . || true)" "$(strsha "$MIGS")" "$MARK" "$(basename "$VAULT_IMAGE")" "$PREDATES" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$BASE.verified.json"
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
  vault-check)
    check_vault
    say "VAULT OK: $VAULT is mounted from $(basename "$VAULT_IMAGE"), encrypted, and the passphrase file is private."
    ;;
  fingerprint)
    need psql
    [ -n "${DATABASE_URL:-}" ] || stop "DATABASE_URL is not set."
    case "$DATABASE_URL" in *atizmtqwmhjtdhqqduya*) stop "That is the OASIS database, not Dungeon 404.";; esac
    FPOUT=$(prod_fp) || stop "Could not read the database (read-only fingerprint)."
    say "$(strsha "$FPOUT")"   # same as: strsha "$(cat <backup>.fp)" for a backup of this exact state
    ;;
  cleanup)
    check_vault
    # Top level only: pre-conversion-quarantine/ and deletions/ are never touched by this helper.
    for d in "$VAULT"/.work-*; do [ -e "$d" ] || continue
      [ -f "$d/pg/postmaster.pid" ] && pg_ctl -D "$d/pg" -m immediate stop >/dev/null 2>&1 || true
      rm -rf "$d"; say "Removed $(basename "$d")"; done
    for f in "$VAULT"/d404_*.dump.enc; do [ -e "$f" ] || continue
      [ -f "${f%.dump.enc}.verified.json" ] || { rm -f "$f" "$f.sha256" "${f%.dump.enc}.fp"; say "Removed unverified $(basename "$f")"; }; done
    say "Clean."
    ;;
  *) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; [ "$CMD" = "help" ] || exit 1 ;;
esac
