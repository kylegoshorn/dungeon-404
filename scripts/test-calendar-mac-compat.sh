#!/usr/bin/env bash
# Portable syntax/metadata/status fixtures only. No database, no real image,
# no invocation of native hdiutil or diskutil, no acceptance evidence.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
ROOT=$PWD
# Generic finalizer fixtures are not native physical vault acceptance.
unset D404_REQUIRE_VAULT_LEDGER
source scripts/calendar-rehearsal-portable.sh
source scripts/calendar-rehearsal-cleanup.sh
source scripts/calendar-rehearsal-evidence.sh
D=$(mktemp -d /tmp/d404-compat.XXXXXX)
trap 'rm -rf "$D"' EXIT
pass=0; fail=0
check() {
  local want="$1" label="$2" rc=0; shift 2
  "$@" > "$D/check.log" 2>&1 || rc=$?
  if { [ "$want" = pass ] && [ "$rc" = 0 ]; } || { [ "$want" = fail ] && [ "$rc" != 0 ]; }; then
    printf 'PASS %s\n' "$label"; pass=$((pass+1))
  else
    printf 'FAIL %s (exit %s)\n' "$label" "$rc"; cat "$D/check.log"; fail=$((fail+1))
  fi
}
same() { [ "$1" = "$2" ]; }
UP=scripts/hosted-upgrade-calendar.sh
calendar_fp_extract "$UP" > "$D/fp"
check pass 'exact frozen original fingerprint definition bytes (prior GNU extraction SHA-256)' same "$(shasum -a 256 "$D/fp" | cut -c1-64)" ec268a1a2f2807959bd12d6061ee97da5a29369ef4fc504bd3f89efb22fbe666
check pass 'extracted fingerprint definitions Bash syntax' bash -n "$D/fp"
awk '!/^FP_ROW=/' "$UP" > "$D/missing"
check fail 'missing definition rejected' calendar_fp_extract "$D/missing"
cat "$UP" "$D/fp" > "$D/duplicate"
check fail 'duplicated definitions rejected' calendar_fp_extract "$D/duplicate"
awk '/^fingerprint\(\) \{/ {print;exit} {print}' "$UP" > "$D/truncated"
check fail 'unterminated fingerprint function rejected' calendar_fp_extract "$D/truncated"
check fail 'fingerprint rejects remote route before psql' calendar_rehearsal_fp "$UP" postgresql://postgres@wrong.invalid:5432/postgres 22

PRE=db/ops/calendar-preflight-readonly.sql
calendar_readonly_probe_sql "$PRE" > "$D/probe"
check pass 'read-only probe emits intended SQL on its own line' grep -Fx 'insert into settings select * from settings limit 0; update settings set key = key where false; create table x_should_fail(i int);' "$D/probe"
check pass 'read-only probe preserves original SQL bytes outside one insertion' same "$(grep -v '^insert into settings select \* from settings limit 0; update settings set key = key where false; create table x_should_fail(i int);$' "$D/probe" | calendar_rehearsal_sha)" "$(shasum -a 256 "$PRE" | cut -c1-64)"
printf 'select 1;\n' > "$D/no-commit"; printf 'commit;\ncommit;\n' > "$D/two"
check fail 'missing commit insertion point rejected' calendar_readonly_probe_sql "$D/no-commit"
check fail 'duplicate commit insertion point rejected' calendar_readonly_probe_sql "$D/two"
check pass 'portable checksum known SHA-256 without GNU dependency' same "$(printf abc | calendar_rehearsal_sha)" ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
mkdir "$D/quarantine"; printf a > "$D/quarantine/fixture one"; printf b > "$D/quarantine/fixture two"
q=$(calendar_rehearsal_quarantine_sha "$D/quarantine")
check pass 'stable quarantine checksum via same native shasum path' same "$q" "$(calendar_rehearsal_quarantine_sha "$D/quarantine")"
printf x >> "$D/quarantine/fixture one"
check fail 'quarantine modification changes checksum' same "$q" "$(calendar_rehearsal_quarantine_sha "$D/quarantine")"
check pass 'portable paste stdin operand' same "$(printf 'one\ntwo\n' | paste -sd" " -)" 'one two'

cat > "$D/receipt-original" <<'JSON'
{
  "target": "127.0.0.1:55637/prod",
  "migrations": 22,
  "production_marker": "present",
  "status": "verified",
  "verified_at": "2026-12-29T00:00:00Z"
}
JSON
mutate() {
  cp "$D/receipt-original" "$D/receipt" && calendar_rewrite_receipt "$D/receipt" "$1" && grep -Fq "$2" "$D/receipt"
}
check pass 'portable target tamper' mutate 's/"target": "[^"]*"/"target": "127.0.0.1:1\/other"/' '"target": "127.0.0.1:1/other"'
check pass 'portable migration tamper' mutate 's/"migrations": 22,/"migrations": 25,/' '"migrations": 25,'
check pass 'portable production-marker tamper' mutate 's/"production_marker": "present"/"production_marker": "none"/' '"production_marker": "none"'
check pass 'portable receipt status tamper' mutate 's/"status": "verified"/"status": "pending"/' '"status": "pending"'
check pass 'portable receipt timestamp tamper' mutate 's/"verified_at": "[^"]*"/"verified_at": "2026-01-01T00:00:00Z"/' '"verified_at": "2026-01-01T00:00:00Z"'
check fail 'no-op receipt mutation refused' calendar_rewrite_receipt "$D/receipt" 's/DOESNOTEXIST/changed/'
# Synthetic metadata only: never presented as an encrypted image.
IMG="$D/image.dmg"; MNT="$D/mount"
{
  printf '====\nimage-path : %s-prefix\nimage-encrypted : TRUE\n/dev/disk9s1\tAPFS\t%s-other\n' "$IMG" "$MNT"
  printf '====\nimage-path : %s\nimage-encrypted : TRUE\n/dev/disk7s1\tAPFS\t%s\n' "$IMG" "$MNT"
  printf '====\nimage-path : unrelated\nimage-encrypted : FALSE\n'
} > "$D/images"
calendar_image_section "$IMG" < "$D/images" > "$D/section"
check pass 'exact image section (no unrelated image)' same "$(grep -c '^image-path' "$D/section")" 1
check pass 'exact image device/mount association fixture' calendar_image_matches_device disk7s1 "$MNT" < "$D/section"
check fail 'wrong device refused' calendar_image_matches_device disk9s1 "$MNT" < "$D/section"
check fail 'wrong mount refused' calendar_image_matches_device disk7s1 "$MNT-other" < "$D/section"
check pass 'image metadata layer TRUE' calendar_image_is_encrypted < "$D/section"
printf 'image-encrypted : FALSE\n' > "$D/plain"
check fail 'image metadata layer FALSE refused' calendar_image_is_encrypted < "$D/plain"
printf 'image-encrypted : TRUE\nimage-encrypted : FALSE\n' > "$D/conflicting"
check fail 'duplicate contradictory image metadata refused' calendar_image_is_encrypted < "$D/conflicting"
printf '   Device Identifier: disk7s1\n   APFS Container: disk7\n   Mount Point: %s\n   Encrypted: No\n   FileVault: No\n' "$MNT" > "$D/apfs-no"
printf '   Encrypted: Yes\n   FileVault: Yes (Unlocked)\n' > "$D/apfs-yes"
check pass 'exact diskutil device field' same "$(calendar_diskutil_field 'Device Identifier' < "$D/apfs-no")" disk7s1
check pass 'exact diskutil mount field' same "$(calendar_diskutil_field 'Mount Point' < "$D/apfs-no")" "$MNT"
check fail 'missing diskutil field fails closed' calendar_diskutil_field 'Protocol' < "$D/apfs-no"
check fail 'APFS metadata No refuses positive volume check' calendar_volume_is_encrypted < "$D/apfs-no"
check pass 'actual-style APFS metadata No for image-only negative fixture' calendar_volume_is_unencrypted < "$D/apfs-no"
check pass 'APFS metadata Yes fixture' calendar_volume_is_encrypted < "$D/apfs-yes"
check fail 'APFS encrypted volume cannot satisfy unencrypted negative setup' calendar_volume_is_unencrypted < "$D/apfs-yes"
check fail 'no APFS metadata cannot prove unencrypted' calendar_volume_is_unencrypted < "$D/plain"
# Evidence/cleanup control-flow fixtures ONLY. No real pg_ctl, hdiutil, or mount.
evidence_case() (
  local mode="$1" e="$D/ev-$1" status=0
  mkdir "$e"
  E="$e" bash -eu -o pipefail -c '
    source "$1/scripts/calendar-rehearsal-evidence.sh"
    trap '"'"'calendar_evidence_finish "$?"'"'"' EXIT
    calendar_evidence_init
    calendar_run_suite environment environment.log bash -c "echo fictional"
    if [ "$2" = fail ]; then
      calendar_run_suite pg-version pg-version.log bash -c "echo partial; exit 7"
    elif [ "$2" = tee-fail ]; then
      calendar_run_suite pg-version missing-parent/log bash -c "echo partial"
    elif [ "$2" = interrupted ]; then
      printf "pg-version\tRUNNING\t-\t-\n" > "$E/status/pg-version.tsv"; exit 130
    else
      for suite in pg-version compatibility tls core catalog vault; do
        if [ "$2" = no-cleanup ]; then
          calendar_run_suite "$suite" "$suite.log" bash -c "echo fixture-only"
        else
          calendar_run_suite "$suite" "$suite.log" bash -c "echo fixture-only; echo CLEANUP result=0 suite_exit=0"
        fi
      done
    fi
  ' _ "$ROOT" "$mode" > "$e-driver.log" 2>&1 || status=$?
  (cd "$e" && shasum -a 256 -c LOG_SHA256SUMS.txt >/dev/null) || return 1
  case "$mode" in
    fail) [ "$status" = 7 ] && grep -q $'pg-version\tFAILED\t7\t0' "$e/SUITE_STATUS.tsv" && grep -q $'tls\tNOT_EXECUTED' "$e/SUITE_STATUS.tsv" && grep -q partial "$e/pg-version.log";;
    tee-fail) [ "$status" != 0 ] && grep -q $'pg-version\tFAILED' "$e/SUITE_STATUS.tsv";;
    interrupted) [ "$status" = 130 ] && grep -q $'pg-version\tINTERRUPTED_OR_UNKNOWN' "$e/SUITE_STATUS.tsv";;
    success) [ "$status" = 0 ] && [ "$(grep -c COMPLETED "$e/SUITE_STATUS.tsv")"  = 7 ];;
    no-cleanup) [ "$status" != 0 ] && grep -q 'cleanup NOT ESTABLISHED' "$e/CLEANUP_STATUS.txt";;
  esac
)
check pass 'failed suite preserves partial log, status, downstream not executed and checksum' evidence_case fail
check pass 'tee failure retains nonzero driver exit and checksum' evidence_case tee-fail
check pass 'interrupt leaves explicit UNKNOWN status and checksum' evidence_case interrupted
check pass 'all successful fixture stages have status and checksum' evidence_case success
check pass 'nominal exit zero without required cleanup proof cannot complete' evidence_case no-cleanup
# Pure fixture pg_ctl with synthetic PID marker; no live PostgreSQL action.
cluster_fixture() (
  local kind="$1" p="$D/cluster-$1"
  mkdir "$p"
  : > "$p/postmaster.pid"
  pg_ctl() {
    case "$*" in
      *' stop') if [ "$kind" = fail ]; then return 1; fi; rm -f "$p/postmaster.pid";;
      *' status') if [ "$kind" = unknown ]; then return 4; fi; return 3;;
      *) return 99;;
    esac
  }
  calendar_stop_test_cluster "$p"
)
check pass 'cleanup fixture confirmed stopped cluster' cluster_fixture ok
check fail 'cleanup fixture failed stop preserved' cluster_fixture fail
check fail 'cleanup fixture unknown status not called successful' cluster_fixture unknown
detach_fixture() (
  local kind="$1" state="$D/attach-$1"
  : > "$state"
  hdiutil() {
    case "$1" in
      info) if [ "$kind" = info-fail ]; then return 1; fi
        if [ -f "$state" ]; then
          if [ "$kind" = wrong-mount ]; then printf 'image-path : %s\n/dev/disk7s1\tAPFS\t%s-other\n' "$IMG" "$MNT"
          else cat "$D/section"; fi
        fi;;
      detach) [ "$kind" != detach-fail ] || return 1; rm -f "$state";;
      *) return 99;;
    esac
  }
  mount() { if [ "$kind" = foreign ]; then printf '/dev/disk99 on %s (apfs)\n' "$MNT"; fi; }
  calendar_detach_test_image "$IMG" "$MNT"
)
check pass 'detach fixture verifies absent image and mount' detach_fixture ok
check fail 'detach fixture refuses unrelated mount' detach_fixture wrong-mount
check fail 'detach fixture records detach failure' detach_fixture detach-fail
check fail 'detach fixture records unreadable attachment state' detach_fixture info-fail
check fail 'detach fixture refuses foreign filesystem mount' detach_fixture foreign
check fail 'cleanup removal refuses non-rehearsal directory' calendar_remove_test_directory "$D/quarantine"
echo "Mac compatibility fixture regressions: $pass passed, $fail failed (no simulated vault acceptance)."
[ "$fail" = 0 ]
