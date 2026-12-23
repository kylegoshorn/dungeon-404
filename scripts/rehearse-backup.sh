#!/usr/bin/env bash
# Dungeon 404 · rehearsal of the Mac backup helper (scripts/d404-backup.sh) and the student-record deletion
# tool (scripts/student-records.ts) with FICTIONAL data on THROWAWAY PostgreSQL 17 databases (127.0.0.1 only).
#
#   bash scripts/rehearse-backup.sh                                                  # macOS
#   D404_REHEARSAL_VAULT_MOUNT=/mnt/d404-vault bash scripts/rehearse-backup.sh       # Linux (a mounted, empty volume)
#
# The vault is a real mounted volume (scripts/rehearsal-vault.sh). Run as a normal (non-root) user with PostgreSQL 17
# tools, openssl and Node 22 on PATH.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=${D404_REHEARSE_PORT:-55528}
T=$(mktemp -d /tmp/d404-backup.XXXX)
BASE="postgresql://postgres@127.0.0.1:$PORT"
PASS=0; FAIL=0
. "$ROOT/scripts/rehearsal-vault.sh"
cleanup() { pg_ctl -D "$T/pg" -m fast -w stop >/dev/null 2>&1 || true; vault_teardown; rm -rf "$T"; }
trap cleanup EXIT

check() {   # $1 name, $2 expected exit (0|fail|3), $3 text the output must contain, rest: command
  local name=$1 want=$2 needle=$3; shift 3
  local out rc=0; out=$("$@" 2>&1 </dev/null) || rc=$?
  if { [ "$want" = 0 ] && [ $rc = 0 ]; } || { [ "$want" = fail ] && [ $rc != 0 ]; } || { [ "$want" = 3 ] && [ $rc = 3 ]; }; then
    if printf '%s' "$out" | grep -qF -- "$needle"; then PASS=$((PASS+1)); printf '  PASS  %s\n' "$name"; return; fi
  fi
  FAIL=$((FAIL+1)); printf '  FAIL  %s (exit %s)\n%s\n' "$name" "$rc" "$(printf '%s' "$out" | tail -15 | sed 's/^/        /')"
}
sql() { psql "$BASE/$1" -X -q -At -v ON_ERROR_STOP=1 -c "$2"; }
helper() { (cd "$ROOT" && env D404_VAULT="$VAULT" D404_REHEARSAL=1 DATABASE_URL="$BASE/$1" "${@:3}" bash scripts/d404-backup.sh $2); }
records() { (cd "$ROOT" && env D404_VAULT="$VAULT" D404_REHEARSAL=1 DATABASE_URL="$BASE/$1" ADMIN_USERNAME=demo.overseer "${@:3}" node --experimental-strip-types scripts/student-records.ts "$2"); }
# Content fingerprint of a whole database (same normalisation as the helper).
fp() { psql "$BASE/$1" -X -q -At -v ON_ERROR_STOP=1 -c "set timezone='UTC'" -c "select md5(string_agg(t || ':' || (xpath('/row/h/text()', query_to_xml(format('select md5(coalesce(string_agg(r::text, chr(10) order by r::text collate \"C\"), '''')) as h from public.%I r', t), false, true, '')))[1]::text, ',' order by t)) from (select tablename t from pg_tables where schemaname='public') z"; }
leftovers() { find "$VAULT" \( -name '.work-*' -o -name '*.dump' \) | wc -l | tr -d ' '; }
newest() { ls -t "$VAULT"/d404_*.dump.enc | head -1; }

echo "== local PostgreSQL $(pg_ctl --version | grep -oE '[0-9]+' | head -1) on 127.0.0.1:$PORT (throwaway) =="
initdb -D "$T/pg" -U postgres -A trust >/dev/null
pg_ctl -D "$T/pg" -o "-p $PORT -k $T -c listen_addresses=127.0.0.1" -l "$T/pg.log" -w start >/dev/null
for d in source restored2; do sql postgres "create database $d"; done
sql postgres "create role anon nologin; create role authenticated nologin"
(cd "$ROOT" && DATABASE_URL="$BASE/source" node --experimental-strip-types scripts/db.ts setup >/dev/null 2>&1)
check "fictional source database (stand-in for production)" 0 "75" sql source "select count(*) from students"
openssl rand -base64 32 > "$VAULT/.passphrase"

echo "== backup helper: refusals =="
chmod 600 "$VAULT/.passphrase"
mkdir -p "$T/plain/D404-Backups"; cp "$VAULT/.passphrase" "$T/plain/D404-Backups/"; ln -s "$VAULT" "$T/link"; : > "$T/other.dmg"
check "refuses an ordinary folder with the expected name" fail "is an ordinary folder, not a mounted disk image" helper source "backup weekly" D404_VAULT="$T/plain/D404-Backups"
check "refuses a symbolic link to the volume"        fail "is a symbolic link" helper source "backup weekly" D404_VAULT="$T/link"
check "refuses when the vault is not mounted"        fail "is not mounted at" helper source "backup weekly" D404_VAULT="$T/none/D404-Backups"
check "refuses a volume attached from another image" fail "is not attached from" helper source "backup weekly" D404_VAULT_IMAGE="$T/other.dmg"
if [ -z "$MACIMG" ]; then
  check "refuses an unencrypted volume"              fail "is not an encrypted volume" helper source "backup weekly" FAKE_ENCRYPTED=No
  check "refuses a volume not attached from any image" fail "is not attached from" helper source "backup weekly" FAKE_ATTACHED=0
  check "refuses outside macOS (no emulation)"       fail "Not on a Mac" helper source "backup weekly" PATH="${PATH#"$T/shim:"}"
fi
check "vault-check passes on the mounted encrypted volume" 0 "VAULT OK" helper source vault-check
check "nothing written by the refusals"              0 "0" bash -c 'ls "$1"/d404_* 2>/dev/null | wc -l | tr -d " "' _ "$VAULT"
chmod 644 "$VAULT/.passphrase"
check "refuses a readable passphrase file"           fail "must be private" helper source "backup weekly"
chmod 600 "$VAULT/.passphrase"
check "refuses an unknown label"                     fail "Choose a label" helper source "backup daily"
check "refuses without DATABASE_URL"                 fail "DATABASE_URL is not set" bash -c "cd '$ROOT' && D404_VAULT='$VAULT' D404_REHEARSAL=1 bash scripts/d404-backup.sh backup weekly"
check "refuses the OASIS project"                    fail "OASIS" helper source "backup weekly" DATABASE_URL="postgresql://postgres.atizmtqwmhjtdhqqduya:x@127.0.0.1:1/postgres"

echo "== backup helper: verified backup =="
SRC_FP=$(fp source)
check "backup: encrypted, restored privately, every table's contents identical" 0 "BACKUP VERIFIED" helper source "backup weekly"
ENC=$(newest); REC="${ENC%.dump.enc}.verified.json"
check "receipt says verified, with target and row count" 0 '"status": "verified"' cat "$REC"
check "receipt names this database"                   0 "127.0.0.1:$PORT/source" cat "$REC"
check "receipt records the migration history"          0 "\"migrations_sha256\": \"$(printf '%s' "$(sql source "select string_agg(name, ',' order by name) from schema_migrations")" | sha256sum | cut -c1-64)\"" cat "$REC"
check "receipt records the production marker (none on fictional data)" 0 '"production_marker": "none"' cat "$REC"
check "fingerprint command matches the backup's saved fingerprint (read-only)" 0 "$(printf '%s' "$(cat "${ENC%.dump.enc}.fp")" | sha256sum | cut -c1-64)" helper source fingerprint
check "no decrypted copy or throwaway database left"  0 "0" leftovers
check "backup file is encrypted (not a readable dump)" fail "does not appear to be a valid archive" bash -c "pg_restore -l '$ENC' 2>&1 | head -1; false"
check "source database unchanged by the backup"      0 "$SRC_FP" fp source
check "list shows the verified backup"                0 "$(basename "${ENC%.dump.enc}")" helper source list

echo "== backup helper: verification catches problems and stops =="
# Same row counts, one changed cell: a count-only comparison would miss this.
cp "$ENC" "$T/good.enc"; cp "$ENC.sha256" "$T/good.sha256"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$ENC" -out "$T/x.dump" -pass file:"$VAULT/.passphrase"
sql postgres "create database tamper"; pg_restore --no-owner --no-privileges -d "$BASE/tamper" "$T/x.dump" 2>/dev/null || true
sql tamper "update students set xp = xp + 1 where user_id = (select user_id from students order by user_id limit 1)"
pg_dump "$BASE/tamper" -Fc --schema=public --no-owner --no-privileges -f "$T/x.dump"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$T/x.dump" -out "$ENC" -pass file:"$VAULT/.passphrase"; rm -f "$T/x.dump"
printf '%s  %s\n' "$(sha256sum "$ENC" | cut -d' ' -f1)" "$(basename "$ENC")" > "$ENC.sha256"
check "changed contents with identical row counts are detected" fail "does not match" helper source "verify $(basename "$ENC")"
check "…and the differing table is named"            fail "  students" helper source "verify $(basename "$ENC")"
cp "$T/good.enc" "$ENC"; cp "$T/good.sha256" "$ENC.sha256"
printf 'X' | dd of="$ENC" bs=1 seek=200 count=1 conv=notrunc 2>/dev/null
check "a damaged file stops at the checksum"          fail "Checksum mismatch" helper source "verify $(basename "$ENC")"
cp "$T/good.enc" "$ENC"
cp "$VAULT/.passphrase" "$T/pass"; openssl rand -base64 32 > "$VAULT/.passphrase"
check "a wrong passphrase stops"                      fail "Decryption failed" helper source "verify $(basename "$ENC")"
cp "$T/pass" "$VAULT/.passphrase"; chmod 600 "$VAULT/.passphrase"
check "the intact backup re-verifies"                 0 "BACKUP VERIFIED AGAIN" helper source "verify $(basename "$ENC")"
# A restore error (not a real dump) must stop, not be shrugged off as a warning.
BAD="$VAULT/d404_2000-01-01_0000_manual"; head -c 4096 /dev/urandom > "$T/junk"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$T/junk" -out "$BAD.dump.enc" -pass file:"$VAULT/.passphrase"
printf '%s  %s\n' "$(sha256sum "$BAD.dump.enc" | cut -d' ' -f1)" "$(basename "$BAD.dump.enc")" > "$BAD.dump.enc.sha256"
cp "${ENC%.dump.enc}.fp" "$BAD.fp"; sed "s/$(sha256sum "${ENC%.dump.enc}.fp" | cut -d' ' -f1)/$(sha256sum "$BAD.fp" | cut -d' ' -f1)/" "$REC" > "$BAD.verified.json"
check "a restore error stops the run"                 fail "restore reported an error" helper source "verify $(basename "$BAD.dump.enc")"
check "nothing left behind after the failures"        0 "0" leftovers
rm -f "$BAD".*

echo "== backup helper: the throwaway database can never be production =="
check "verification ignores PG* variables pointing at the source" 0 "BACKUP VERIFIED AGAIN" \
  helper source "verify $(basename "$ENC")" PGHOST=127.0.0.1 PGPORT=$PORT PGDATABASE=source PGUSER=postgres
check "source still unchanged (nothing restored into it)" 0 "$SRC_FP" fp source
check "the throwaway database listens on no network port" 0 "listen_addresses=''" grep -F -m1 -o "listen_addresses=''" "$ROOT/scripts/d404-backup.sh"

echo "== student-record deletion (administrator only) =="
CODE=$(sql source "select student_code from students where xp > 0 order by student_code limit 1")
NAME=$(sql source "select real_name from students where student_code = '$CODE'"); CRAWLER=$(sql source "select crawler_name from students where student_code = '$CODE'")
OTHERS_FP=$(sql source "select md5(string_agg(s::text, ',' order by user_id)) from students s where student_code <> '$CODE'")
check "preview lists the student and the confirmation; changes nothing" 0 "CONFIRM=\"DELETE 1 STUDENT " records source preview STUDENT_IDS="$CODE"
check "source unchanged after preview"                0 "$SRC_FP" fp source
CONFIRM=$(records source preview STUDENT_IDS="$CODE" 2>/dev/null | sed -n 's/.*CONFIRM="\(.*\)"/\1/p')
check "demo administrator refused outside the rehearsal" fail "is a demo account" env -u D404_REHEARSAL bash -c "cd '$ROOT' && D404_VAULT='$VAULT' DATABASE_URL='$BASE/source' ADMIN_USERNAME=demo.overseer STUDENT_IDS='$CODE' node --experimental-strip-types scripts/student-records.ts preview"
check "teacher account refused"                       fail "not an active administrator" records source preview STUDENT_IDS="$CODE" ADMIN_USERNAME=demo.teacher
check "delete refused without a backup receipt"       fail "BACKUP_RECEIPT is required" records source delete STUDENT_IDS="$CODE" CONFIRM="$CONFIRM"
check "delete refused with the wrong confirmation"    fail "Type exactly" records source delete STUDENT_IDS="$CODE" CONFIRM="DELETE 1 STUDENT" BACKUP_RECEIPT="$REC"
check "delete refused with another database's backup" fail "not of this database" records restored2 delete STUDENT_IDS="$CODE" CONFIRM="$CONFIRM" BACKUP_RECEIPT="$REC"
check "delete with verified backup + exact confirmation" 0 "Deleted 1 student(s)" records source delete STUDENT_IDS="$CODE" CONFIRM="$CONFIRM" BACKUP_RECEIPT="$REC"
check "student gone"                                  0 "0" sql source "select count(*) from students where student_code = '$CODE'"
check "every other student's record identical"        0 "$OTHERS_FP" sql source "select md5(string_agg(s::text, ',' order by user_id)) from students s where student_code <> '$CODE'"
check "ledger receipt saved without names"            0 "d404-student-deletion" bash -c "cat '$VAULT'/deletions/*.json"
check "ledger has no school ID, name or crawler name" 0 "clean" bash -c "! grep -rqF -e \"\$1\" -e \"\$2\" -e \"\$3\" '$VAULT/deletions' && echo clean" _ "$CODE" "$NAME" "$CRAWLER"
check "tombstone stored as a hash"                    0 "1" sql source "select count(*) from app_secrets where name like 'tombstone:student:%'"

echo "== a backup from before the deletion cannot quietly bring the student back =="
check "re-verifying the older backup warns it predates a deletion" 0 "deleted later" helper source "verify $(basename "$ENC")"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$ENC" -out "$T/old.dump" -pass file:"$VAULT/.passphrase"
pg_restore --exit-on-error --no-owner --no-privileges -d "$BASE/restored2" "$T/old.dump" 2>"$T/r.err" || { sql restored2 "drop schema public cascade"; pg_restore --exit-on-error --no-owner --no-privileges -d "$BASE/restored2" "$T/old.dump"; }
rm -f "$T/old.dump"
check "ledger-check finds the deleted student in the restored copy" 3 "Present in this database: 1" records restored2 ledger-check
check "a fresh verified backup of the restored copy"  0 "BACKUP VERIFIED" helper restored2 "backup pre-release"
REC2="$(ls -t "$VAULT"/d404_*.verified.json | head -1)"
check "reapply deletes them again and restores the tombstone" 0 "1 student(s) removed again" records restored2 reapply BACKUP_RECEIPT="$REC2"
check "ledger-check is clean afterwards"              0 "Present in this database: 0" records restored2 ledger-check
check "cleanup command"                               0 "Clean." helper source cleanup

echo
echo "RESULT: $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
