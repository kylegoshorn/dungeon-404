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
#   - on Linux use --native-only: no mounted vault tests or simulated macOS tools.
#
#   bash scripts/rehearse-hosted-upgrade-calendar.sh                                   # macOS
#   bash scripts/rehearse-hosted-upgrade-calendar.sh --native-only   # Linux, as a non-root user
#
# Run as a normal (non-root) user with PostgreSQL 17 tools, openssl and Node 22 on PATH, after `npm ci`.
set -euo pipefail
umask 077
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/scripts/calendar-pg-version.sh"
source "$ROOT/scripts/calendar-rehearsal-portable.sh"
source "$ROOT/scripts/calendar-rehearsal-cleanup.sh"
source "$ROOT/scripts/calendar-vault-stage-ledger.sh"
[ "$(id -u)" != 0 ] || { echo 'STOP: refuse root'; exit 1; }
calendar_require_pg17 pg_ctl initdb postgres psql pg_dump pg_restore || exit 1
PORT=${D404_STANDIN_PORT:-55637}
[[ "$PORT" =~ ^[0-9]+$ ]] || exit 1
NATIVE_ONLY=0; [ "${1:-}" != --native-only ] || NATIVE_ONLY=1
if [ "$NATIVE_ONLY" = 0 ] && [ "$(uname -s)" != Darwin ]; then
  echo 'Genuine encrypted vault required: use --native-only on this host.'; exit 1
fi
if [ "$NATIVE_ONLY" = 0 ]; then
  [ "$(command -v hdiutil)" = /usr/bin/hdiutil ] && [ "$(command -v diskutil)" = /usr/sbin/diskutil ] || {
    echo 'STOP: expected native macOS hdiutil and diskutil, not replacements'; exit 1; }
fi
T=$(mktemp -d /tmp/d404-calendar-upgrade.XXXXXX)
T=$(cd "$T" && pwd -P)
export HOME="$T/home"
ADMIN="postgresql://postgres@127.0.0.1:$PORT/postgres"
PASS=0; FAIL=0
# All evidence lives OUTSIDE the disposable database/image directory, even for
# a standalone native-only run. The physical driver supplies a fresh directory.
if [ -z "${D404_MAC_EVIDENCE_DIR:-}" ]; then
  D404_MAC_EVIDENCE_DIR=$(mktemp -d /tmp/d404-calendar-rehearsal-evidence.XXXXXX) || { rmdir "$T"; exit 1; }
fi
export D404_MAC_EVIDENCE_DIR
EVID="$D404_MAC_EVIDENCE_DIR"
# Create evidence once; driver may have preinitialized its pristine ledgers.
if [ -f "$EVID/VAULT_STAGE_STATUS.tsv" ]; then
  [ ! -L "$EVID" ] && [ "$(grep -c 'NOT_REACHED' "$EVID/VAULT_STAGE_STATUS.tsv")" = 9 ] &&
    [ "$(grep -c 'NOT_REACHED' "$EVID/ORIGINAL_127_CASE_STATUS.tsv")" = 127 ] &&
    [ "$(wc -l < "$EVID/CASE_EVENTS.tsv" | tr -d ' ')" = 1 ] || { echo 'STOP: evidence ledger is not pristine'; rmdir "$T"; exit 1; }
else
  calendar_vault_ledger_init "$EVID" || { echo 'STOP: cannot initialize stage ledgers'; rmdir "$T"; exit 1; }
fi
echo "Historical rehearsal evidence: $EVID"
# No simulated vault. Native-only mode runs non-vault cases and explicitly lists the remainder.
unset DATABASE_URL D404_TEST_DATABASE_URL D404_VAULT D404_VAULT_IMAGE VERCEL
for k in $(env | sed -n 's/^\(PG[A-Z0-9_]*\)=.*/\1/p'); do unset "$k"; done
unset TEST_DATABASE_URL D404_TLS_ROOT_CERT
UP="$ROOT/scripts/hosted-upgrade-calendar.sh"; BK="$ROOT/scripts/d404-backup.sh"; GATE="$ROOT/scripts/d404-restore-gate.sh"
on() { printf 'postgresql://postgres@127.0.0.1:%s/%s' "$PORT" "$1"; }
export D404_RESTORE_PORT=$((PORT + 1)) D404_VERIFY_PORT=$((PORT + 2))

# Define own paths and install cleanup before allocating/attaching either image.
VAULT="$T/mount"; export D404_VAULT="$VAULT" D404_VAULT_IMAGE="$T/disposable-calendar-vault.dmg"
MACIMG=0
if [ "$NATIVE_ONLY" = 1 ]; then
  VAULT="$T/not-a-vault"; export D404_VAULT="$VAULT" D404_VAULT_IMAGE="$T/nonexistent.dmg"
fi
capture_vault_evidence() {
  # Only the disposable Mac image from THIS rehearsal. Never collect passphrases,
  # raw/decrypted dumps, existing backup files, or metadata about unrelated mounts.
  [ "$MACIMG" = 1 ] && [ -n "${D404_MAC_EVIDENCE_DIR:-}" ] || return 0
  [ "$VAULT" = "$T/mount" ] && [ "$D404_VAULT_IMAGE" = "$T/disposable-calendar-vault.dmg" ] || return 1
  local dest="$D404_MAC_EVIDENCE_DIR"; mkdir -p "$dest/runs" "$dest/receipts" || return 1
  local result=0
  hdiutil info | calendar_image_section "$D404_VAULT_IMAGE" > "$dest/disposable-attachment.txt" || result=1
  if ! calendar_mount_field "$VAULT" < "$dest/disposable-attachment.txt"; then
    echo 'STOP: evidence capture cannot prove the exact mounted disposable image; no receipt traversal' >&2
    return 1
  fi
  diskutil info "$VAULT" > "$dest/disposable-diskutil.txt" || result=1
  for f in "$VAULT"/d404_*.verified.json "$VAULT"/d404_*.dump.enc.sha256 "$VAULT"/d404_*.fp; do
    [ -f "$f" ] || continue; cp "$f" "$dest/receipts/" || result=1
  done
  for r in "$VAULT"/calendar-upgrade/run-*; do
    [ -d "$r" ] || continue; mkdir -p "$dest/runs/$(basename "$r")" || { result=1; continue; }
    for name in PREPARED MIGRATING MIGRATED ABORTED pre.json after-backup.json operation.json launch.fp report.txt; do
      [ -f "$r/$name" ] || continue; cp "$r/$name" "$dest/runs/$(basename "$r")/" || result=1
    done
  done
  for f in "$T"/*-fault.log; do [ -f "$f" ] || continue; cp "$f" "$dest/" || result=1; done
  if [ "$result" = 0 ]; then
    echo "Preserved disposable image metadata, fictional receipt/fingerprint, operation and fault logs in $dest"
  else
    echo "STOP: incomplete vault metadata; partial evidence at $dest" >&2
  fi
  return "$result"
}
cleanup() {
  local rc="$1" clean=0 pg_clean=0 d attached
  trap - EXIT INT TERM
  set +e
  echo "CLEANUP begin directory=$T suite_exit=$rc"
  calendar_stage_begin "$EVID" disposable-cleanup || clean=1
  calendar_stop_test_cluster "$T/cluster" || pg_clean=1
  if [ "$NATIVE_ONLY" = 0 ]; then
    if [ "$MACIMG" = 1 ]; then
      if attached=$(hdiutil info | calendar_image_section "$D404_VAULT_IMAGE") &&
         printf '%s\n' "$attached" | calendar_mount_field "$VAULT"; then
        for d in "$VAULT"/.work-*/pg; do
          [ -d "$d" ] || continue
          calendar_stop_test_cluster "$d" || pg_clean=1
        done
      else
        echo 'CLEANUP exact disposable mount association not established; no traversal or detach' >&2
        pg_clean=1
      fi
      capture_vault_evidence || clean=1
    fi
    if [ "$pg_clean" = 0 ]; then
      calendar_detach_test_image "$T/unencrypted.dmg" "$T/plain-mount" || clean=1
      calendar_detach_test_image "$D404_VAULT_IMAGE" "$VAULT" || clean=1
    else
      echo 'CLEANUP detach not attempted; database stop unresolved' >&2
    fi
  fi
  [ "$pg_clean" = 0 ] || clean=1
  if [ "$clean" = 0 ]; then
    calendar_remove_test_directory "$T" || clean=1
  fi
  if [ "$clean" = 0 ]; then
    calendar_stage_complete "$EVID" disposable-cleanup 'test cluster stopped; disposable directory removed; native image detached if allocated' || clean=1
  else
    calendar_stage_fail "$EVID" disposable-cleanup 'cleanup unverified; see cleanup log' || true
  fi
  [ "$clean" = 0 ] || echo "STOP: cleanup unresolved; preserve $T (do not delete or force-detach)" >&2
  printf 'CLEANUP result=%s suite_exit=%s completed_checks=%s failed_checks=%s\n' "$clean" "$rc" "$PASS" "$FAIL"
  [ "$rc" != 0 ] || rc=$clean
  exit "$rc"
}
trap 'cleanup "$?"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$HOME"
if [ "$NATIVE_ONLY" = 1 ]; then
  mkdir "$VAULT"
else
  # Only a brand-new AES-256 image and private mount. No vault safety bypasses.
  calendar_stage_begin "$EVID" initial-image
  openssl rand -hex 32 > "$T/imgpass"
  tr -d '\n' < "$T/imgpass" | hdiutil create -quiet -size 1g -fs APFS -volname D404-Calendar-Disposable -encryption AES-256 -stdinpass "$D404_VAULT_IMAGE"
  MACIMG=1 # even a partial attach MUST be inspected at cleanup
  tr -d '\n' < "$T/imgpass" | hdiutil attach -quiet -stdinpass -nobrowse -mountpoint "$VAULT" "$D404_VAULT_IMAGE"
  hdiutil info | calendar_image_section "$D404_VAULT_IMAGE" > "$EVID/initial-image-attachment.txt"
  calendar_mount_field "$VAULT" < "$EVID/initial-image-attachment.txt"
  diskutil info "$VAULT" > "$EVID/initial-image-diskutil.txt"
  initial_dev=$(calendar_diskutil_field 'Device Identifier' < "$EVID/initial-image-diskutil.txt")
  [[ "$initial_dev" =~ ^disk[0-9]+s[0-9]+$ ]] &&
    calendar_image_matches_device "$initial_dev" "$VAULT" < "$EVID/initial-image-attachment.txt" &&
    calendar_image_is_encrypted < "$EVID/initial-image-attachment.txt" &&
    calendar_volume_is_unencrypted < "$EVID/initial-image-diskutil.txt" &&
    [ "$(calendar_diskutil_field 'Mount Point' < "$EVID/initial-image-diskutil.txt")" = "$VAULT" ] &&
    [ "$(calendar_diskutil_field 'Mounted' < "$EVID/initial-image-diskutil.txt")" = Yes ] &&
    [ "$(calendar_diskutil_field 'Protocol' < "$EVID/initial-image-diskutil.txt")" = 'Disk Image' ] &&
    [ "$(calendar_diskutil_field 'File System Personality' < "$EVID/initial-image-diskutil.txt")" = APFS ] || { echo 'STOP: initial disposable image/volume metadata not established'; exit 1; }
  calendar_stage_complete "$EVID" initial-image 'native exact attachment verified; outer image encrypted, inner APFS unencrypted'
fi

check() {   # ID, name, expected exit (0|fail|3), expected output, command
  local id=$1 name=$2 want=$3 needle=$4; shift 4
  local out rc=0; out=$(printf '%s' "${STDIN:-}" | "$@" 2>&1) || rc=$?
  if { [ "$want" = 0 ] && [ $rc = 0 ]; } || { [ "$want" = fail ] && [ $rc != 0 ]; } || { [ "$want" = 3 ] && [ $rc = 3 ]; }; then
    if calendar_rehearsal_output_contains "$out" "$needle"; then
      calendar_case_record "$EVID" "$id" PASS "$rc" || { echo 'STOP: case ledger write failed'; exit 1; }
      PASS=$((PASS+1)); printf '  PASS  %s\n' "$name"; return
    fi
  fi
  calendar_case_record "$EVID" "$id" FAIL "$rc" || { echo 'STOP: case ledger write failed'; exit 1; }
  FAIL=$((FAIL+1)); printf '  FAIL  %s (exit %s)\n%s\n'  "$name" "$rc" "$(printf '%s' "$out" | tail -15 | sed 's/^/        /')"
}
record_vault_gate() {
  local logfile="$1" rc=0
  bash "$BK" vault-check > "$logfile" 2>&1 || rc=$?
  printf 'helper_exit=%s\n' "$rc" > "$logfile.exit" || return 1
  cat "$logfile" || return 1
  return "$rc"
}
# A genuine AES-256 image can contain an unencrypted APFS filesystem. Treat
# image encryption and APFS volume encryption as separate required layers.
# Never encrypt by a hard-coded disk identifier or volume name.
dual_layer_setup() {
  local dest="$EVID" info section dev container current j apfs ready=0 enc_rc=0 verify_rc=0
  mkdir -p "$dest" || return 1
  calendar_stage_begin "$EVID" image-only-refusal || return 1
  echo '== genuine initial AES-encrypted image; APFS not yet encrypted =='
  info=$(diskutil info "$VAULT") || return 1
  section=$(hdiutil info | calendar_image_section "$D404_VAULT_IMAGE") || return 1
  printf '%s\n' "$info" > "$dest/image-only-diskutil.txt" || return 1
  printf '%s\n' "$section" > "$dest/image-only-attachment.txt" || return 1
  dev=$(printf '%s\n' "$info" | calendar_diskutil_field 'Device Identifier') || return 1
  container=$(printf '%s\n' "$info" | calendar_diskutil_field 'APFS Container') || return 1
  [[ "$dev" =~ ^disk[0-9]+s[0-9]+$ ]] && [[ "$container" =~ ^disk[0-9]+$ ]] &&
    [ "$(printf '%s\n' "$info" | calendar_diskutil_field 'Mount Point')" = "$VAULT" ] &&
    [ "$(printf '%s\n' "$info" | calendar_diskutil_field 'Mounted')" = Yes ] &&
    [ "$(printf '%s\n' "$info" | calendar_diskutil_field 'Protocol')" = 'Disk Image' ] &&
    [ "$(printf '%s\n' "$info" | calendar_diskutil_field 'File System Personality')" = APFS ] &&
    printf '%s\n' "$section" | calendar_image_matches_device "$dev" "$VAULT" || {
      echo 'STOP: cannot prove disposable mounted APFS volume identity'; return 1; }
  printf '%s\n' "$section" | calendar_image_is_encrypted || { echo 'STOP: image-level encryption not proven'; return 1; }
  if ! printf '%s\n' "$info" | calendar_volume_is_unencrypted; then
    echo 'STOP: expected initially unencrypted APFS volume for image-only negative test'; return 1
  fi
  [ -f "$VAULT/.passphrase" ] || return 1
  check X1 'image encrypted but APFS unencrypted: frozen helper refuses' fail 'is not an encrypted volume' record_vault_gate "$dest/image-only-gate.log"
  [ "$FAIL" = 0 ] || return 1
  calendar_stage_complete "$EVID" image-only-refusal 'unchanged helper refused image-only encryption (actual exit and log)' || return 1
  calendar_stage_begin "$EVID" inner-apfs-encryption || return 1
  # Check identity again immediately before changing ONLY the just-created volume.
  current=$(diskutil info "$VAULT") || return 1
  [ "$(printf '%s\n' "$current" | calendar_diskutil_field 'Device Identifier')" = "$dev" ] || return 1
  section=$(hdiutil info | calendar_image_section "$D404_VAULT_IMAGE") || return 1
  printf '%s\n' "$section" | calendar_image_matches_device "$dev" "$VAULT" || return 1
  printf '%s\n' "$section" | calendar_image_is_encrypted || return 1
  echo "Encrypting only verified disposable APFS volume /dev/$dev inside $D404_VAULT_IMAGE"
  openssl rand -hex 32 > "$T/volpass" || return 1
  # Native documented diskutil syntax; passphrase via stdin, not argv or logs.
  diskutil apfs encryptVolume "$dev" -user disk -stdinpassphrase < "$T/volpass" > "$dest/apfs-encrypt-command.log" 2>&1 || enc_rc=$?
  printf 'diskutil_exit=%s\n' "$enc_rc" > "$dest/apfs-encrypt-command.exit" || return 1
  [ "$enc_rc" = 0 ] || return 1
  calendar_stage_complete "$EVID" inner-apfs-encryption 'native encryptVolume command exited 0; completion independently checked next' || return 1
  calendar_stage_begin "$EVID" dual-layer-metadata || return 1
  # Encryption may complete asynchronously. Require actual volume metadata,
  # same attachment and no APFS encryption progress before trusting it.
  for j in $(seq 1 120); do
    info=$(diskutil info "$VAULT") || return 1
    apfs=$(diskutil apfs list "$container") || return 1
    printf '%s\n' "$info" > "$dest/dual-layer-diskutil.txt" || return 1
    printf '%s\n' "$apfs" > "$dest/dual-layer-apfs-list.txt" || return 1
    [ "$(printf '%s\n' "$info" | calendar_diskutil_field 'Device Identifier')" = "$dev" ] &&
      [ "$(printf '%s\n' "$info" | calendar_diskutil_field 'Mount Point')" = "$VAULT" ] &&
      [ "$(printf '%s\n' "$info" | calendar_diskutil_field 'Mounted')" = Yes ] || return 1
    if printf '%s\n' "$info" | calendar_volume_is_encrypted &&
       ! printf '%s\n' "$apfs" | grep -Ei 'Encryption Progress|Encrypting|Decryption Progress|Decrypting'; then
      ready=1; break
    fi
    sleep 2
  done
  [ "$ready" = 1 ] || { echo 'STOP: APFS encryption completion not established in time'; return 1; }
  section=$(hdiutil info | calendar_image_section "$D404_VAULT_IMAGE") || return 1
  printf '%s\n' "$section" > "$dest/dual-layer-attachment.txt" || return 1
  printf '%s\n' "$section" | calendar_image_matches_device "$dev" "$VAULT" || return 1
  printf '%s\n' "$section" | calendar_image_is_encrypted || return 1
  printf '%s\n' "$info" | calendar_volume_is_encrypted || return 1
  calendar_stage_complete "$EVID" dual-layer-metadata 'native exact attachment, encrypted image and independently encrypted APFS volume; no encryption in progress' || return 1
  calendar_stage_begin "$EVID" apfs-passphrase || return 1
  # A native passphrase verification proves the independent APFS credential;
  # no unlock/remount or password output is needed.
  diskutil apfs unlockVolume "$dev" -user disk -stdinpassphrase -verify < "$T/volpass" > "$dest/apfs-passphrase-verification.txt" 2>&1 || verify_rc=$?
  printf 'diskutil_exit=%s\n' "$verify_rc" > "$dest/apfs-passphrase-verification.exit" || return 1
  [ "$verify_rc" = 0 ] || { echo 'STOP: APFS passphrase verification failed; preserve evidence'; return 1; }
  calendar_stage_complete "$EVID" apfs-passphrase 'native passphrase verification exited 0; no passphrase recorded' || return 1
  calendar_stage_begin "$EVID" frozen-helper-positive || return 1
  echo 'NATIVE METADATA VERIFIED: image-encrypted TRUE; APFS Encrypted/FileVault Yes; APFS passphrase verified.'
  # Do not bypass frozen production helper even if both independent tests pass.
  check X2 'dual-layer genuine vault passes unchanged backup helper' 0 'VAULT OK' record_vault_gate "$dest/dual-layer-gate.log"
  [ "$FAIL" = 0 ] || return 1
  calendar_stage_complete "$EVID" frozen-helper-positive 'unchanged backup helper exited 0 with VAULT OK' || return 1
}
catalog_capture() {
  # The diagnostic only reads catalog metadata in verified loopback test cluster.
  local db=$1 n=$2
  node "$ROOT/scripts/calendar-catalog-diagnostic.mjs" "$ROOT" "$T/cluster" "$PORT" "$db" "$n" | tee "$EVID/catalog-$db-$n.json"
}
sql() { psql "${2:-$(on prod)}" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
fp() { calendar_rehearsal_fp "$UP" "$1" "${2:-22}"; }
runner() { (cd "$ROOT" && DATABASE_URL="$1" AUTO_MIGRATE=false npm run -s db:migrate 2>/dev/null | grep '^Applied migrations:'); }
up() { local db=$1; shift; env D404_TEST_DATABASE_URL="$(on "$db")" bash "$UP" "$@"; }
hosted() { env -u D404_TEST_DATABASE_URL bash "$UP" "$@"; }   # hosted path: the URL is "typed" on stdin
plaintext() { { find "$T" "$HOME/dungeon404-backups" \( -name '*.dump' -o -name 'PG_VERSION' -o -name 'restore-cluster' \) -not -path "$T/cluster/*" 2>/dev/null || true; } | wc -l | tr -d ' '; }
leftovers() { find "$VAULT" -maxdepth 1 -name '.work-*' | wc -l | tr -d ' '; }
qsum() { calendar_rehearsal_quarantine_sha "$VAULT/pre-conversion-quarantine"; }
cleanup_qsum() { bash "$BK" cleanup >/dev/null && qsum; }
readonly_write_probe() { calendar_readonly_probe_sql "$2" | psql "$1" -X -q -At -v ON_ERROR_STOP=1 -f -; }


echo "== production-shaped stand-in: local PostgreSQL $(calendar_pg_major pg_ctl "$(LC_ALL=C pg_ctl --version)") on 127.0.0.1:$PORT =="
initdb -D "$T/cluster" -U postgres -A trust --no-locale -E UTF8 >/dev/null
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
check 1 "fictional classroom history written at the Phase 1 state, as on hosted" 0 "Fictional classroom fixture:" env FIXTURE_DATABASE_URL="$B" node --experimental-strip-types "$T/b38c650/scripts/activation-fixture.ts"
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" phase23 "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
psql "$B" -X -q -c "alter table schema_migrations enable row level security" -c "revoke all on all tables in schema public from anon, authenticated" >/dev/null
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" rc "$B" 2>&1 | grep -v NOTICE | sed 's/^/  /')
check 2 "fictional demo stand-in holds exactly the 22 release-candidate files" 0 "22" sql "select count(*) from schema_migrations" "$B"

psql "$ADMIN" -X -q -c "create database prod template base22" >/dev/null
check 3 "converted with the approved production code (ab6e745 prod:convert)" 0 "Removed fictional records" \
  env -u AUTO_MIGRATE DATABASE_URL="$(on prod)" DEMO_MODE=false CONFIRM="CONVERT prod" INIT_ADMIN_USERNAME=rehearsal.admin INIT_ADMIN_NAME="Rehearsal Admin" \
  INIT_TEACHER_USERNAME=rehearsal.teacher INIT_TEACHER_NAME="Rehearsal Teacher" bash -c "cd '$T/ab6e745' && node --experimental-strip-types scripts/production-db.ts convert"
sql "with c as (insert into classrooms(name, grade, period, campaign_grade, teacher_id) select 'Fictional Seventh', '7th', '2', '7th', id from app_users where username = 'rehearsal.teacher' returning id),
  u as (insert into app_users(role, username, display_name, is_demo) values ('student', 'fic.stu.one', 'Ada L.', false), ('student', 'fic.stu.two', 'Ben K.', false) returning id, username)
  insert into students(user_id, classroom_id, real_name, crawler_name, first_name, last_initial)
  select u.id, c.id, case when u.username = 'fic.stu.one' then 'Ada L' else 'Ben K' end, case when u.username = 'fic.stu.one' then 'AdaCrawler' else 'BenCrawler' end,
         case when u.username = 'fic.stu.one' then 'Ada' else 'Ben' end, case when u.username = 'fic.stu.one' then 'L' else 'K' end from u, c" >/dev/null
sql "insert into app_users(role, username, display_name, is_demo) values ('team_teacher', 'fic.portal', 'Portal Teacher', false)" >/dev/null
ACK="admin=1 teacher=1 team_teacher=1 student=2"
check 4 "converted stand-in: 22 files, production marker, $ACK, 0 demo" 0 "22|true|$ACK|0" sql "select (select count(*) from schema_migrations) || '|' || (obj_description('public.settings'::regclass, 'pg_class') like 'dungeon404:production%') || '|' || format('admin=%s teacher=%s team_teacher=%s student=%s', count(*) filter (where role='admin'), count(*) filter (where role='teacher'), count(*) filter (where role='team_teacher'), count(*) filter (where role='student')) || '|' || count(*) filter (where is_demo) from app_users"
[ "$FAIL" = 0 ] || { echo "Stand-in setup failed; stopping."; exit 1; }
for d in nomark at17 partial partcal extra manual already demoback noadmin prodfic interrupted committed rollback january; do psql "$ADMIN" -X -q -c "create database $d template prod" >/dev/null; done
psql "$ADMIN" -X -q -c "create database realacct template base22" >/dev/null
# The January fallback already live: 100–102 applied, then used (a closed day, a semester, a private Cookbook note).
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" january "$(on january)" 2>&1 | grep -v NOTICE | sed 's/^/  /')
sql "insert into academic_calendar_exceptions(owner_id, day, kind, label) select id, '2027-01-18', 'non-instructional', 'Fictional holiday' from app_users where username = 'rehearsal.teacher'" "$(on january)"
sql "insert into academic_semesters(owner_id, name, starts_on, ends_on) select id, 'Fictional semester', '2027-01-05', '2027-05-28' from app_users where username = 'rehearsal.teacher'" "$(on january)"
check 5 "January stand-in: 25 files and calendar data in use" 0 "25|1|1" sql "select (select count(*) from schema_migrations) || '|' || (select count(*) from academic_calendar_exceptions) || '|' || (select count(*) from academic_semesters)" "$(on january)"

# Read-only native catalog evidence; original verifier assertions below remain unchanged.
check X10 'native catalog diagnostic base22' 0 '"catalogExactMatch": true' catalog_capture base22 22
check X11 'native catalog diagnostic converted 22' 0 '"catalogExactMatch": true' catalog_capture prod 22
check X12 'native catalog diagnostic January 25' 0 '"catalogExactMatch": true' catalog_capture january 25

# Fictional quarantine with the layout of the real one: must never be read, changed, moved or deleted.
mkdir -m 700 "$VAULT/pre-conversion-quarantine"; head -c 2048 /dev/urandom > "$VAULT/pre-conversion-quarantine/d404_2026-12-20_1530_pre-release.dump.enc"
printf 'marker:settings none -\n' > "$VAULT/pre-conversion-quarantine/d404_2026-12-20_1530_pre-release.fp"
printf '{\n  "status": "verified",\n  "verified_at": "2026-12-20T15:30:00Z"\n}\n' > "$VAULT/pre-conversion-quarantine/d404_2026-12-20_1530_pre-release.verified.json"
Q0=$(qsum)
openssl rand -base64 32 > "$VAULT/.passphrase"; chmod 600 "$VAULT/.passphrase"

echo "== checkout checks (fail closed before connecting) =="
check 6 "non-local test URL refused" fail "must point at localhost" env D404_TEST_DATABASE_URL=postgresql://postgres@db.example.com:5432/x bash "$UP" production-preflight
fake() { rm -rf "$T/fake"; mkdir -p "$T/fake/scripts" "$T/fake/db"; cp "$UP" "$BK" "$ROOT/scripts/calendar-operation.mjs" "$T/fake/scripts/"; cp -R "$ROOT/db/migrations" "$ROOT/db/ops" "$T/fake/db/"; ln -s "$ROOT/node_modules" "$T/fake/node_modules"; }
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/102_cookbook.sql"
check 7 "edited launch migration refused (full SHA-256)" fail "102_cookbook.sql hash" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/091_ascension_row_security.sql"
check 8 "edited already-applied migration refused (full SHA-256)" fail "091_ascension_row_security.sql hash" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight
fake; echo "select 1;" > "$T/fake/db/migrations/106_unreviewed.sql"
check 9 "unapproved extra migration file refused" fail "unapproved migration file(s) present: 106_unreviewed.sql" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight
fake; printf '\n-- edited\n' >> "$T/fake/db/migrations/105_day_closures_and_class_makeups.sql"
check 10 "edited calendar migration refused (full SHA-256)" fail "105_day_closures_and_class_makeups.sql hash" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight
check 11 "the January script refuses this checkout before connecting (it approves 100–102 only)" fail "unapproved migration file(s) present: 103_school_day_scopes_and_school_years.sql" bash "$ROOT/scripts/hosted-upgrade-launch.sh" production-preflight
fake; rm "$T/fake/db/migrations/101_academic_calendar.sql"
check 12 "missing launch migration refused" fail "101_academic_calendar.sql is missing" bash "$T/fake/scripts/hosted-upgrade-calendar.sh" production-preflight

echo "== project identity (the typed connection string; refused before any connection) =="
STDIN="postgresql://postgres.atizmtqwmhjtdhqqduya:x@aws-0-us-east-2.pooler.supabase.com:5432/postgres" check 13 "original OASIS project refused" fail "that is the OASIS project" hosted production-preflight
STDIN="postgresql://postgres.abcdefghijabcdefghij:x@aws-0-us-east-2.pooler.supabase.com:5432/postgres" check 14 "wrong database project refused" fail "unapproved project or endpoint" hosted production-preflight
PROD_REF=jlcadmjgqupqjjjfajma   # fictional test vector: the production ref placed only in the password and the path
STDIN="postgresql://postgres:$PROD_REF@db.example.com:5432/$PROD_REF" check 15 "project ref only in password/path, not the host or pooler user, refused" fail "unapproved project or endpoint" hosted production-preflight
STDIN="postgresql://postgres.jlcadmjgqupqjjjfajma:x@evil.example.com:5432/postgres" check 16 "right pooler user on a non-Supabase host refused" fail "unapproved project or endpoint" hosted production-preflight
STDIN="not a url" check 17 "something that is not a connection string refused" fail "connection identity or TLS policy refused" hosted production-preflight
check 18 "OASIS refused in the local test URL as well" fail "OASIS" env D404_TEST_DATABASE_URL="postgresql://postgres.atizmtqwmhjtdhqqduya@127.0.0.1:$PORT/prod" bash "$UP" production-preflight

echo "== read-only preflight on the converted stand-in =="
F0=$(fp "$(on prod)")
check 19 "preflight passes: 22 files, marker, staff present, 0 demo, 100–105 pending" 0 "at the 22-file state; 100–105 are pending" up prod production-preflight
check 20 "preflight prints the exact acknowledgement to use" 0 "ACK_ACCOUNTS=\"$ACK\"" up prod production-preflight
check 21 "preflight wrote nothing (every table identical, still 22 files)" 0 "same|22" bash -c '[ "$1" = "$2" ] && printf "same|%s" "$(psql "$3" -X -At -c "select count(*) from schema_migrations")"' _ "$F0" "$(fp "$(on prod)")" "$(on prod)"
check 22 "every database check runs in a READ ONLY transaction" 0 'begin transaction read only' grep -F -m1 -o 'begin transaction read only' "$UP"
PRE="$ROOT/db/ops/calendar-preflight-readonly.sql"
check 23 "independent SQL preflight: 22 files, approved history hash, marker, 0 demo, 0 launch and calendar tables, RLS/grants 0" 0 \
  "migrations_recorded|22 migrations_sha256|$(printf '%s' "$(sql "select string_agg(name, ',' order by name) from schema_migrations")" | calendar_rehearsal_sha) launch_files_recorded|0 calendar_files_recorded|0 production_marker|dungeon404:production accounts_by_role|$ACK demo_accounts|0 unknown_roles|0 launch_tables_present|0 calendar_tables_present|0 tables_without_rls|0 data_api_grants|0" \
  bash -c 'psql "$1" -X -q -At -F"|" -v ON_ERROR_STOP=1 -f "$2" | grep -E "^(migrations_recorded|migrations_sha256|launch_files_recorded|calendar_files_recorded|production_marker|accounts_by_role|demo_accounts|unknown_roles|launch_tables_present|calendar_tables_present|tables_without_rls|data_api_grants)\|" | paste -sd" " -' _ "$(on prod)" "$PRE"
check 24 "the approved 22-file history hash in the SQL file's comment matches the script's pinned history" 0 "$(printf '%s' "$(sed -n 's/^HISTORY_22="\(.*\)"$/\1/p' "$UP")" | calendar_rehearsal_sha)" cat "$PRE"
check 25 "independent SQL preflight is read-only (a write inside its transaction is rejected by PostgreSQL)" fail "read-only transaction" \
  readonly_write_probe "$(on prod)" "$PRE"
check 26 "SQL preflight wrote nothing" 0 "same" bash -c '[ "$1" = "$2" ] && echo same' _ "$F0" "$(fp "$(on prod)")"

echo "== unexpected states are refused (fail closed) =="
sql "comment on table settings is null" "$(on nomark)"
check 27 "missing production conversion marker" fail "production conversion marker (dungeon404:production on the settings table) is missing" up nomark production-preflight
check 28 "unconverted fictional demo database (no marker)" fail "marker" up base22 production-preflight
sql "delete from schema_migrations where name in ('015_bell_guidance_history.sql','016_non_bell_attendance.sql','080_student_pin_policy.sql','090_ascension_progression.sql','091_ascension_row_security.sql')" "$(on at17)"
check 29 "unexpected migration state: 17-file history" fail "still at the 17-file baseline" up at17 production-preflight
sql "insert into schema_migrations(name) values ('100_student_registration.sql')" "$(on partial)"
check 30 "unexpected migration state: only part of 100–102 recorded" fail "only part of 100–102 or 103–105 is recorded" up partial production-preflight
(cd "$ROOT" && node --experimental-strip-types "$T/standin.ts" january "$(on partcal)" >/dev/null 2>&1); sql "insert into schema_migrations(name) values ('103_school_day_scopes_and_school_years.sql')" "$(on partcal)"
check 31 "unexpected migration state: only part of 103–105 recorded" fail "only part of 100–102 or 103–105 is recorded" up partcal production-preflight
sql "insert into schema_migrations(name) values ('099_unknown.sql')" "$(on extra)"
check 32 "unexpected migration state: unknown extra migration recorded" fail "not exactly the 22 release-candidate files" up extra production-preflight
psql "$(on manual)" -X -q -c "create table cookbook_notes(id uuid primary key)" -c "alter table cookbook_notes enable row level security" >/dev/null
check 33 "unexpected schema: a 100–102 table exists without a recorded migration" fail "without a recorded migration" up manual production-preflight
runner "$(on already)" >/dev/null
check X13 'native catalog diagnostic upgraded 28' 0 '"catalogExactMatch": true' catalog_capture already 28
check 34 "already upgraded (28 files): nothing to apply, points to production-verify" fail "already recorded (28 files)" up already production-preflight
sql "insert into app_users(role, username, display_name, is_demo) values ('teacher', 'demo.teacher', 'Demo Teacher', true)" "$(on demoback)"
check 35 "unexpected account state: a demo account in the converted database" fail "fictional demo account(s) found in the converted database" up demoback production-preflight
sql "update app_users set active = false where role = 'admin'" "$(on noadmin)"
check 36 "unexpected account state: no active administrator" fail "at least one active administrator" up noadmin production-preflight
check 37 "prepare without ACK_ACCOUNTS stops and names the counts" fail "ACK_ACCOUNTS=\"$ACK\"" up prod production-prepare
check 38 "prepare with mismatched ACK_ACCOUNTS stops" fail "but the database has" env ACK_ACCOUNTS="admin=1 teacher=1 team_teacher=0 student=0" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
check 39 "refusals changed nothing (prod still 22 files, every table identical)" 0 "same|22" bash -c '[ "$1" = "$2" ] && printf "same|%s" "$(psql "$3" -X -At -c "select count(*) from schema_migrations")"' _ "$F0" "$(fp "$(on prod)")" "$(on prod)"

echo "== fictional-database guard preserved =="
check 40 "fictional mode refuses the converted (marked) database" fail "carries the production conversion marker" up prodfic prepare
sql "update app_users set is_demo = false where id = (select id from app_users where role = 'student' order by id limit 1)" "$(on realacct)"
check 41 "fictional mode still refuses a real (non-demo) account" fail "non-demo account(s) found" up realacct prepare
if [ "$NATIVE_ONLY" = 1 ]; then
  export ACK_ACCOUNTS="$ACK"
  check X3 "migrate refused without a genuine vault" fail "encrypted backup vault check failed" up prod production-migrate
  check 46 "plain folder with the expected name refused (not a mounted volume)" fail "is an ordinary folder, not a mounted disk image" up prod production-prepare
  ln -s "$VAULT" "$T/linkvault"
  check 47 "symbolic link to the volume refused" fail "is a symbolic link" env ACK_ACCOUNTS="$ACK" D404_VAULT="$T/linkvault" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
  check 48 "vault not mounted refused" fail "is not mounted at" env ACK_ACCOUNTS="$ACK" D404_VAULT="$T/missing-vault" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
  if [ "$(uname -s)" != Darwin ] && [ -d /dev/shm ] && [ "$(stat -c %d /dev/shm)" != "$(stat -c %d /dev)" ]; then
    check 51 "not on a Mac: refused outright (no emulation)" fail "Not on a Mac" env D404_VAULT=/dev/shm bash "$BK" vault-check
  fi
  check 95 "preflight finds the 25-file start by itself" 0 "at the 25-file state; 103–105 are pending" up january production-preflight
  check X4 "direct final verification without receipt is refused" fail "encrypted backup vault check failed" up already production-verify
  check 85 "prepare refused once upgraded" fail "already recorded (28 files)" up already production-prepare
  # Original post-upgrade read-only and rollback cases do not require a vault.
  # "already" was cloned from prod before any migration, and upgraded on the native runner.
  check 80 "every existing table identical after the upgrade (row by row, credentials included)" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$F0" "$(fp "$(on already)")"
  check 81 "the 22 earlier schema_migrations rows untouched" 0 same bash -c '[ "$1" = "$2" ] && echo same' _ "$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations")" "$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations where name < '100'" "$(on already)")"
  check 82 "accounts unchanged and still no demo account" 0 "$ACK|0" sql "select format('admin=%s teacher=%s team_teacher=%s student=%s', count(*) filter (where role='admin'), count(*) filter (where role='teacher'), count(*) filter (where role='team_teacher'), count(*) filter (where role='student')) || '|' || count(*) filter (where is_demo) from app_users" "$(on already)"
  check 83 "production marker survived" 0 t sql "select obj_description('public.settings'::regclass, 'pg_class') like 'dungeon404:production%'" "$(on already)"
  check 87 "independent SQL preflight after the upgrade: 28 files, 3 launch and 3 calendar files, 9 and 7 tables, marker and accounts unchanged, RLS/grants 0" 0 "migrations_recorded|28 launch_files_recorded|3 calendar_files_recorded|3 production_marker|dungeon404:production accounts_by_role|$ACK demo_accounts|0 launch_tables_present|9 calendar_tables_present|7 tables_without_rls|0 data_api_grants|0" bash -c 'psql "$1" -X -q -At -F"|" -v ON_ERROR_STOP=1 -f "$2" | grep -E "^(migrations_recorded|launch_files_recorded|calendar_files_recorded|production_marker|accounts_by_role|demo_accounts|launch_tables_present|calendar_tables_present|tables_without_rls|data_api_grants)\|" | paste -sd" " -' _ "$(on already)" "$PRE"
  J=$(on january); J0=$(fp "$J" 25); runner "$J" >/dev/null
  check 102 "every table of the January release identical after the upgrade" 0 same bash -c '[ "$1" = "$2" ] && echo same' _ "$J0" "$(fp "$J" 25)"
  check 103 "rollback-check keeps 100–102 when January data exists" 0 "Keep 100–102: academic_calendar_exceptions=1,academic_semesters=1" up january rollback-check
  check 104 "calendar rollback alone (105, 104, 103) returns the exact January state" 0 "25|same" bash -c 'for f in 105 104 103; do psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$2/rollback-$f.sql" >/dev/null || exit 1; done; printf "%s|same" "$(psql "$1" -XAtqc "select count(*) from schema_migrations")"' _ "$J" "$ROOT/db/ops"
  check 105 "…and every January row is unchanged" 0 same bash -c '[ "$1" = "$2" ] && echo same' _ "$J0" "$(fp "$J" 25)"
  check 106 "forward recovery applies 103–105 again" 0 "103_school_day_scopes_and_school_years.sql, 104_pacing_calendar.sql, 105_day_closures_and_class_makeups.sql" runner "$J"
  sql "insert into academic_semesters(owner_id,name,starts_on,ends_on) select id,'Fictional semester','2027-01-05','2027-05-28' from app_users where username='rehearsal.teacher'" "$(on already)"
  sql "with c as (insert into bell_day_closures(classroom_id,day,students) select id,'2027-01-18',1 from classrooms where name='Fictional Seventh' returning id) insert into bell_day_closure_rows(closure_id,source,student_id,data) select c.id,'bell_roster',u.id,jsonb_build_object('student_id',u.id,'deadline','2027-01-18T15:00:00Z') from c,app_users u where u.username='fic.stu.one'" "$(on already)"
  sql "insert into academic_day_overrides(owner_id,day,kind,label,classroom_id) select teacher_id,'2027-01-19','non-instructional','Fictional',id from classrooms where name='Fictional Seventh'" "$(on already)"
  check 109 "rollback-check: UNSAFE once live data exists (exit 3)" 3 "CALENDAR ROLLBACK UNSAFE: academic_day_overrides=1,bell_day_closures=1,bell_day_closure_rows=1" up already rollback-check
  check 110 "rollback-105 refuses" fail "closed days or prepared makeups are recorded" psql "$(on already)" -Xq -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-105.sql"
  check 111 "rollback-104 refuses while 105 is installed" fail "Run db/ops/rollback-105.sql first" psql "$(on already)" -Xq -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-104.sql"
  check 112 "rollback-103 refuses" fail "the calendar tables hold data" psql "$(on already)" -Xq -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-103.sql"
  check 113 "rollback-100-102 refuses" fail "launch tables hold data" psql "$(on already)" -Xq -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-100-102.sql"
  check 114 "data intact after the refused rollbacks" 0 "1|1|1|28" sql "select (select count(*) from academic_semesters) || '|' || (select count(*) from bell_day_closures) || '|' || (select count(*) from bell_day_closure_rows) || '|' || (select count(*) from schema_migrations)" "$(on already)"
  mkdir -p "$T/fictional-quarantine/pre-conversion-quarantine"; : > "$T/fictional-quarantine/pre-conversion-quarantine/disposable.dump.enc"
  check 118 "restore gate refuses the quarantined pre-conversion backup" fail REFUSED bash "$GATE" "$T/fictional-quarantine/pre-conversion-quarantine/disposable.dump.enc"
  RB0=$(fp "$(on rollback)")
  runner "$(on rollback)" >/dev/null
  check 107 "rollback-check: SAFE right after the upgrade (new tables empty)" 0 "CALENDAR ROLLBACK SAFE" up rollback rollback-check
  check 108 "…and the launch part as well" 0 "LAUNCH ROLLBACK SAFE as well" up rollback rollback-check
  check 120 "rollback of all empty new tables (separate copy) succeeds in the documented order" 0 "ROLLBACK 105 DONE ROLLBACK 104 DONE ROLLBACK 103 DONE ROLLBACK 100-102 DONE" bash -c 'for f in 105 104 103 100-102; do psql "$1" -X -q -At -v ON_ERROR_STOP=1 -f "$2/rollback-$f.sql" || exit 1; done | grep DONE | paste -sd" " -' _ "$(on rollback)" "$ROOT/db/ops"
  check 121 "after rollback: 22 files and every original row identical" 0 "22|same" bash -c 'printf "%s|" "$(psql "$1" -XAtqc "select count(*) from schema_migrations")"; [ "$2" = "$3" ] && echo same' _ "$(on rollback)" "$RB0" "$(fp "$(on rollback)")"
  check 122 "forward recovery re-applies exactly 100–105" 0 "100_student_registration.sql, 101_academic_calendar.sql, 102_cookbook.sql, 103_school_day_scopes_and_school_years.sql, 104_pacing_calendar.sql, 105_day_closures_and_class_makeups.sql" runner "$(on rollback)"
  echo "Native-only historical fixture rehearsal: $PASS passed, $FAIL failed; remaining cases require a genuine encrypted vault or their dependent prepared state."
  [ "$FAIL" = 0 ]; exit
fi
# Before any vault-dependent backup, demand the unchanged production gate.
# A genuine image rejected by frozen tooling is a release blocker, not a substitute.
[ "$FAIL" = 0 ] || { echo 'STOP: prior read-only/negative assertions failed'; exit 1; }
dual_layer_setup || { echo 'STOP: dual-layer encryption or frozen production gate not verified'; exit 1; }
echo '== genuine vault prerequisite (unchanged production helper) =='
if ! bash "$BK" vault-check; then
  echo 'STOP: frozen production vault gate refused the genuine disposable image; vault-dependent cases remain unexecuted.' >&2
  exit 1
fi
calendar_stage_begin "$EVID" operational-backup-restore-recovery
calendar_stage_begin "$EVID" original-58-cases
check 42 "migrate refused without a prepare" fail "no successful prepare run" up prod production-migrate
psql "$ADMIN" -X -q -c "create database fic template base22" >/dev/null
check 43 "fictional mode still works on a fictional demo database (vault backup + private rehearsal)" 0 "PREPARE PASSED" up fic prepare
check 44 "fictional receipt records no production marker" 0 '"production_marker": "none"' bash -c 'cat "$(ls -t "$1"/d404_*.verified.json | head -1)"' _ "$VAULT"
check 45 "production migrate refuses a prepare made in fictional mode" fail "made in fictional mode" up prod production-migrate

echo "== encrypted vault enforcement (C2) =="
export ACK_ACCOUNTS="$ACK" ACK_MAINTENANCE="ALL WRITERS STOPPED"
N0=$(ls "$VAULT"/d404_* 2>/dev/null | wc -l | tr -d ' ')
mkdir -p "$T/plain/D404-Backups"; openssl rand -base64 32 > "$T/plain/D404-Backups/.passphrase"; chmod 600 "$T/plain/D404-Backups/.passphrase"
check 46 "plain folder with the expected name refused (not a mounted volume)" fail "is an ordinary folder, not a mounted disk image" env D404_VAULT="$T/plain/D404-Backups" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
ln -s "$VAULT" "$T/linkvault"
check 47 "symbolic link to the volume refused" fail "is a symbolic link" env D404_VAULT="$T/linkvault" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
check 48 "vault not mounted refused" fail "is not mounted at" env D404_VAULT="$T/nothing/D404-Backups" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
# Genuine unencrypted mounted disposable image (no mocked diskutil output).
hdiutil create -quiet -size 64m -fs APFS -volname D404-Plain-Disposable "$T/unencrypted.dmg"
hdiutil attach -quiet -nobrowse -mountpoint "$T/plain-mount" "$T/unencrypted.dmg"
if [ -n "${D404_MAC_EVIDENCE_DIR:-}" ]; then
  diskutil info "$T/plain-mount" > "$D404_MAC_EVIDENCE_DIR/plain-negative-diskutil.txt"
  hdiutil info | calendar_image_section "$T/unencrypted.dmg" > "$D404_MAC_EVIDENCE_DIR/plain-negative-attachment.txt"
fi
openssl rand -base64 32 > "$T/plain-mount/.passphrase"; chmod 600 "$T/plain-mount/.passphrase"
check 49 "unencrypted volume refused" fail "is not an encrypted volume" env D404_VAULT="$T/plain-mount" D404_VAULT_IMAGE="$T/unencrypted.dmg" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
check 50 "volume not attached from the encrypted image refused" fail "is not attached from" env D404_VAULT_IMAGE="$T/unencrypted.dmg" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
calendar_detach_test_image "$T/unencrypted.dmg" "$T/plain-mount"

: > "$T/other.dmg"
check 52 "wrong disk image file refused" fail "is not attached from" env D404_VAULT_IMAGE="$T/other.dmg" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
check 53 "missing disk image file refused" fail "was not found" env D404_VAULT_IMAGE="$T/missing.dmg" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-prepare
chmod 644 "$VAULT/.passphrase"
check 54 "readable passphrase file refused" fail "must be private" up prod production-prepare
chmod 600 "$VAULT/.passphrase"
check 55 "vault refusals wrote no backup anywhere" 0 "$N0|0" bash -c 'printf "%s|%s" "$(ls "$1"/d404_* 2>/dev/null | wc -l | tr -d " ")" "$2"' _ "$VAULT" "$(plaintext)"
check 56 "vault-check passes on the mounted encrypted volume" 0 "VAULT OK" bash "$BK" vault-check

echo "== prepare: verified encrypted backup + rehearsal on a private copy, all inside the vault =="
check 57 "prepare passes" 0 "PREPARE PASSED" up prod production-prepare
R=$(ls -1d "$VAULT"/calendar-upgrade/run-* | tail -1); REC="$VAULT/$(sed -n 's/^receipt=//p' "$R/PREPARED")"; ENC="${REC%.verified.json}.dump.enc"
check 58 "the backup is encrypted (not a readable dump)" fail "valid archive" bash -c "pg_restore -l '$ENC' 2>&1 | head -1; false"
check 59 "receipt binds the database"            0 "\"target\": \"127.0.0.1:$PORT/prod\"" cat "$REC"
check 60 "receipt binds the migration state (22 files)" 0 "\"migrations\": 22," cat "$REC"
check 61 "receipt binds the production marker"    0 "\"production_marker\": \"present\"" cat "$REC"
check 62 "rehearsal applied exactly 100–105 on the private copy" 0 "rehearsal: applied exactly 100–105" cat "$R/report.txt"
check 63 "rehearsal: rollback of empty tables returns the exact state; forward recovery verified" 0 "rehearsal forward recovery: every existing table identical" cat "$R/report.txt"
check 64 "private copy listened on no network address and was deleted" 0 "private copy stopped and deleted" cat "$R/report.txt"
check 65 "no work folder, decrypted dump or database cluster left in the vault" 0 "0" leftovers
check 66 "no plaintext dump or restore cluster anywhere outside the vault" 0 "0" plaintext
check 67 "prepare left the database untouched (22 files, every table identical)" 0 "same|22" bash -c '[ "$1" = "$2" ] && printf "same|%s" "$(psql "$3" -X -At -c "select count(*) from schema_migrations")"' _ "$F0" "$(fp "$(on prod)")" "$(on prod)"

echo "== migrate refuses an unverified or mismatched backup =="
cp "$REC" "$T/rec.bak"; cp "$ENC" "$T/enc.bak"
calendar_rewrite_receipt "$REC" 's/"target": "[^"]*"/"target": "127.0.0.1:1\/other"/'
check 68 "receipt for another database refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; calendar_rewrite_receipt "$REC" 's/"migrations": 22,/"migrations": 25,/'
check 69 "receipt taken at a different migration state refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; calendar_rewrite_receipt "$REC" 's/"production_marker": "present"/"production_marker": "none"/'
check 70 "receipt without the production marker refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; calendar_rewrite_receipt "$REC" 's/"status": "verified"/"status": "pending"/'
check 71 "receipt that does not say verified refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; calendar_rewrite_receipt "$REC" 's/"verified_at": "[^"]*"/"verified_at": "2026-01-01T00:00:00Z"/'
check 72 "receipt older than 24 hours refused" fail "prepared receipt changed" up prod production-migrate
cp "$T/rec.bak" "$REC"; printf 'X' | dd of="$ENC" bs=1 seek=100 count=1 conv=notrunc 2>/dev/null
check 73 "changed encrypted backup refused" fail "does not match its receipt" up prod production-migrate
cp "$T/enc.bak" "$ENC"; mv "$REC" "$T/rec.away"
check 74 "missing receipt refused" fail "not found in the vault" up prod production-migrate
mv "$T/rec.away" "$REC"
sql "update app_users set display_name = display_name || '.' where username = 'rehearsal.teacher'"
check 75 "database changed since the verified backup refused" fail "changed since the verified backup" up prod production-migrate
sql "update app_users set display_name = left(display_name, length(display_name) - 1) where username = 'rehearsal.teacher'"
STDIN="MIGRATE jlcadmjgqupqjjjfajma" check 76 "wrong typed confirmation refused; nothing applied" fail "confirmation not typed" up prod production-migrate
check 77 "account acknowledgement changed since prepare refused" fail "but the database has" env ACK_ACCOUNTS="admin=1 teacher=1 team_teacher=1 student=3" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-migrate
check 78 "every refusal changed nothing (22 files, every table identical)" 0 "same|22" bash -c '[ "$1" = "$2" ] && printf "same|%s" "$(psql "$3" -X -At -c "select count(*) from schema_migrations")"' _ "$F0" "$(fp "$(on prod)")" "$(on prod)"

echo "== migrate (post-conversion production mode) =="
A0=$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations")
STDIN="MIGRATE local-test" check 79 "migrate applies 100–105 and verifies" 0 "CALENDAR MIGRATION APPLIED AND VERIFIED (28 migrations)" up prod production-migrate
check 80 "every existing table identical after the upgrade (row by row, credentials included)" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$F0" "$(fp "$(on prod)")"
check 81 "the 22 earlier schema_migrations rows untouched" 0 "same" bash -c '[ "$1" = "$2" ] && echo same' _ "$A0" "$(sql "select string_agg(name || '@' || applied_at, ',' order by name) from schema_migrations where name < '100'")"
check 82 "accounts unchanged and still no demo account" 0 "$ACK|0" sql "select format('admin=%s teacher=%s team_teacher=%s student=%s', count(*) filter (where role='admin'), count(*) filter (where role='teacher'), count(*) filter (where role='team_teacher'), count(*) filter (where role='student')) || '|' || count(*) filter (where is_demo) from app_users"
check 83 "production marker survived" 0 "t" sql "select obj_description('public.settings'::regclass, 'pg_class') like 'dungeon404:production%'"
check 84 "repeat migrate refused (prepare already used)" fail "already used" up prod production-migrate
check 85 "prepare refused once upgraded" fail "already recorded (28 files)" up prod production-prepare
check 86 "production-verify passes (read-only)" 0 "VERIFY PASSED" up prod production-verify
check 87 "independent SQL preflight after the upgrade: 28 files, 3 launch and 3 calendar files, 9 and 7 tables, marker and accounts unchanged, RLS/grants 0" 0 \
  "migrations_recorded|28 launch_files_recorded|3 calendar_files_recorded|3 production_marker|dungeon404:production accounts_by_role|$ACK demo_accounts|0 launch_tables_present|9 calendar_tables_present|7 tables_without_rls|0 data_api_grants|0" \
  bash -c 'psql "$1" -X -q -At -F"|" -v ON_ERROR_STOP=1 -f "$2" | grep -E "^(migrations_recorded|launch_files_recorded|calendar_files_recorded|production_marker|accounts_by_role|demo_accounts|launch_tables_present|calendar_tables_present|tables_without_rls|data_api_grants)\|" | paste -sd" " -' _ "$(on prod)" "$ROOT/db/ops/calendar-preflight-readonly.sql"
check 88 "production-verify with different expected counts fails" fail "acknowledged accounts differ" env ACK_ACCOUNTS="admin=2 teacher=1 team_teacher=1 student=2" D404_TEST_DATABASE_URL="$(on prod)" bash "$UP" production-verify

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
check 89 "prepare (interrupted copy)" 0 "PREPARE PASSED" up interrupted production-prepare
check X5 "actual wrapper interruption before COMMIT" 0 "outcome UNKNOWN" fault_migrate interrupted before
check 90 "interrupted run left the marker file and committed nothing (22 files, no new tables)" 0 "22|0" sql "select (select count(*) from schema_migrations)||'|'||(select count(*) from pg_tables where tablename like 'cookbook_%')" "$(on interrupted)"
check 91a "retry of an interrupted operation refused" fail "already used or is unresolved" up interrupted production-migrate
check 91b "read-only reconciliation detects exact discarded attempt" 0 "NOT_COMMITTED" up interrupted production-reconcile
check 91c "new prepare required after discarded attempt" 0 "PREPARE PASSED" up interrupted production-prepare
STDIN="MIGRATE local-test" check 91d "new confirmed operation completes safely" 0 "CALENDAR MIGRATION APPLIED AND VERIFIED" up interrupted production-migrate
check 92 "…and the upgrade is complete and verified" 0 "VERIFY PASSED" up interrupted production-verify
check 93 "prepare (committed copy)" 0 "PREPARE PASSED" up committed production-prepare
check X6 "actual wrapper interruption after COMMIT" 0 "outcome UNKNOWN" fault_migrate committed after
check 94 "a run interrupted after commit is verified, not re-applied" 0 "Nothing was re-applied" up committed production-reconcile
check X7 "reconciled committed operation final verification" 0 "VERIFY PASSED" up committed production-verify
sql "update app_users set active=false where role in ('teacher','admin')" "$(on committed)"
check X8 "final verify refuses inactive staff despite valid receipt" fail "exact committed state" up committed production-verify
sql "update app_users set active=true where role in ('teacher','admin')" "$(on committed)"
check X9 "real interrupted migrations and operator lock regressions" 0 "Native core:" bash "$ROOT/scripts/rehearse-calendar-operational-core.sh"
echo "== starting from the January fallback already live (25 files) =="
J=$(on january); J0=$(fp "$J" 25)
check 95 "preflight finds the 25-file start by itself" 0 "at the 25-file state; 103–105 are pending" up january production-preflight
check 96 "prepare from 25: backup, private rehearsal, rollback and forward recovery" 0 "PREPARE PASSED" up january production-prepare
RJ=$(ls -1d "$VAULT"/calendar-upgrade/run-* | tail -1)
check 97 "…the rehearsal applied exactly 103–105" 0 "rehearsal: applied exactly 103–105" cat "$RJ/report.txt"
check 98 "…the backup receipt holds the 25-file state" 0 '"migrations": 25,' cat "$VAULT/$(sed -n 's/^receipt=//p' "$RJ/PREPARED")"
check 99 "…the calendar data in use was compared row by row" 0 "rehearsal forward recovery: every existing table identical, row by row (97 tables" cat "$RJ/report.txt"
check 100 "a prepare made for 25 files cannot be used on a database at 22 files" fail "the last prepare was for" up rollback production-migrate
STDIN="MIGRATE local-test" check 101 "migrate from 25 applies 103–105 and verifies" 0 "CALENDAR MIGRATION APPLIED AND VERIFIED (28 migrations)" up january production-migrate
check 102 "every table of the January release identical after the upgrade" 0 "same" bash -c '[ "$1" = "$2" ] && [ -n "$1" ] && echo same' _ "$J0" "$(fp "$J" 25)"
check 103 "rollback-check keeps 100–102 when January data exists" 0 "Keep 100–102: academic_calendar_exceptions=1,academic_semesters=1" up january rollback-check
check 104 "calendar rollback alone (105, 104, 103) returns the exact January state" 0 "25|same" bash -c 'for f in 105 104 103; do psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$2/rollback-$f.sql" >/dev/null || exit 1; done; printf "%s|" "$(psql "$1" -X -At -c "select count(*) from schema_migrations")"; echo same' _ "$J" "$ROOT/db/ops"
check 105 "…and every January row is unchanged" 0 "same" bash -c '[ "$1" = "$2" ] && echo same' _ "$J0" "$(fp "$J" 25)"
check 106 "forward recovery applies 103–105 again" 0 "103_school_day_scopes_and_school_years.sql, 104_pacing_calendar.sql, 105_day_closures_and_class_makeups.sql" runner "$J"

echo "== rollback safety, backup of a used calendar and the restore gate =="
check 107 "rollback-check: SAFE right after the upgrade (new tables empty)" 0 "CALENDAR ROLLBACK SAFE" up prod rollback-check
check 108 "…and the launch part as well" 0 "LAUNCH ROLLBACK SAFE as well" up prod rollback-check
sql "insert into academic_semesters(owner_id, name, starts_on, ends_on) select id, 'Fictional semester', '2027-01-05', '2027-05-28' from app_users where username = 'rehearsal.teacher'"
sql "with c as (insert into bell_day_closures(classroom_id, day, students) select id, '2027-01-18', 1 from classrooms where name = 'Fictional Seventh' returning id)
  insert into bell_day_closure_rows(closure_id, source, student_id, data) select c.id, 'bell_roster', u.id, jsonb_build_object('student_id', u.id, 'deadline', '2027-01-18T15:00:00Z') from c, app_users u where u.username = 'fic.stu.one'"
sql "insert into academic_day_overrides(owner_id, day, kind, label, classroom_id) select c.teacher_id, '2027-01-19', 'non-instructional', 'Fictional', c.id from classrooms c where c.name = 'Fictional Seventh'"
check 109 "rollback-check: UNSAFE once live data exists (exit 3)" 3 "CALENDAR ROLLBACK UNSAFE: academic_day_overrides=1,bell_day_closures=1,bell_day_closure_rows=1" up prod rollback-check
check 110 "rollback-105 refuses" fail "closed days or prepared makeups are recorded" psql "$(on prod)" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-105.sql"
check 111 "rollback-104 refuses while 105 is installed" fail "Run db/ops/rollback-105.sql first" psql "$(on prod)" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-104.sql"
check 112 "rollback-103 refuses" fail "the calendar tables hold data" psql "$(on prod)" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-103.sql"
check 113 "rollback-100-102 refuses" fail "launch tables hold data" psql "$(on prod)" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/db/ops/rollback-100-102.sql"
check 114 "data intact after the refused rollbacks" 0 "1|1|1|28" sql "select (select count(*) from academic_semesters) || '|' || (select count(*) from bell_day_closures) || '|' || (select count(*) from bell_day_closure_rows) || '|' || (select count(*) from schema_migrations)"
check 115 "the unchanged backup helper backs up, restores and compares the used calendar (105 tables)" 0 "105 tables," env DATABASE_URL="$(on prod)" bash "$BK" backup manual
W28=$(ls -t "$VAULT"/d404_*_manual.verified.json | head -1)
check 116 "…its receipt records the 28-file state" 0 '"migrations": 28,' cat "$W28"
check 117 "restore gate passes that backup" 0 "RESTORE GATE PASSED" bash "$GATE" "${W28%.verified.json}.dump.enc"
check 118 "restore gate refuses the quarantined pre-conversion backup" fail "REFUSED" bash "$GATE" "$VAULT/pre-conversion-quarantine/d404_2026-12-20_1530_pre-release.dump.enc"
check 119 "restore gate passes the post-conversion pre-release backup" 0 "RESTORE GATE PASSED" bash "$GATE" "$ENC"
RB=$(on rollback); RB0=$(fp "$RB"); runner "$RB" >/dev/null
check 120 "rollback of all empty new tables (separate copy) succeeds in the documented order" 0 "ROLLBACK 105 DONE ROLLBACK 104 DONE ROLLBACK 103 DONE ROLLBACK 100-102 DONE" bash -c 'for f in 105 104 103 100-102; do psql "$1" -X -q -At -v ON_ERROR_STOP=1 -f "$2/rollback-$f.sql" || exit 1; done | grep DONE | paste -sd" " -' _ "$RB" "$ROOT/db/ops"
check 121 "after rollback: 22 files and every original row identical" 0 "22|same" bash -c 'printf "%s|" "$(psql "$1" -X -At -c "select count(*) from schema_migrations")"; [ "$2" = "$3" ] && echo same' _ "$RB" "$RB0" "$(fp "$RB")"
check 122 "forward recovery re-applies exactly 100–105" 0 "100_student_registration.sql, 101_academic_calendar.sql, 102_cookbook.sql, 103_school_day_scopes_and_school_years.sql, 104_pacing_calendar.sql, 105_day_closures_and_class_makeups.sql" runner "$RB"

echo "== quarantine and cleanliness =="
check 123 "pre-conversion-quarantine untouched (same files, same bytes)" 0 "$Q0" qsum
check 124 "no plaintext dump or cluster anywhere outside the vault" 0 "0" plaintext
check 125 "no leftover work folders in the vault" 0 "0" leftovers
check 126 "nothing written to ~/dungeon404-backups" 0 "absent" bash -c '[ -e "$HOME/dungeon404-backups" ] && echo present || echo absent'
check 127 "d404-backup cleanup leaves the quarantine alone" 0 "$Q0" cleanup_qsum

echo ""; echo "== the final production migrate report (as the teacher would see it) =="
grep -E '✔|Applied|APPLIED' "$R/report.txt" | tail -14 | sed 's/^/  /' || true
echo ""; echo "Calendar upgrade (100–105, from 22 and from 25 files) rehearsal: $PASS passed, $FAIL failed."
[ "$FAIL" = 0 ] || exit 1
calendar_vault_cases_completed "$EVID" "$ROOT/docs/academic-calendar/CALENDAR_VAULT_58_CASE_IDS.txt" || { echo 'STOP: original 58-case evidence incomplete'; exit 1; }
calendar_stage_complete "$EVID" operational-backup-restore-recovery 'all historical vault checks, transaction recovery and backup/restore assertions passed'
calendar_mac_original_cases_completed "$EVID" || { echo 'STOP: original 126 Mac-applicable case evidence incomplete'; exit 1; }
calendar_ledger_set "$EVID/ORIGINAL_127_CASE_STATUS.tsv" 51 NOT_REACHED 'Linux-only native gate test; see engineering inventory (not applicable on Mac)'
calendar_stage_complete "$EVID" original-58-cases 'all 58 original individually recorded PASS'

