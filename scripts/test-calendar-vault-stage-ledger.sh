#!/usr/bin/env bash
# State/ledger fixtures only; NOT evidence of native encryption or vault acceptance.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
source scripts/calendar-vault-stage-ledger.sh
source scripts/calendar-rehearsal-portable.sh
source scripts/calendar-rehearsal-cleanup.sh
D=$(mktemp -d /tmp/d404-compat.XXXXXX); D=$(cd "$D" && pwd -P)
trap 'calendar_remove_test_directory "$D"' EXIT
pass=0; fail=0
check(){ local title=$1 want=$2 rc=0; shift 2; "$@" || rc=$?; if { [ "$want" = pass ] && [ "$rc" = 0 ]; } || { [ "$want" = fail ] && [ "$rc" != 0 ]; }; then echo "PASS $title"; pass=$((pass+1)); else echo "FAIL $title exit=$rc"; fail=$((fail+1)); fi; }
S="$D/evidence"; ids=docs/academic-calendar/CALENDAR_VAULT_58_CASE_IDS.txt
check 'new stage and case ledgers initialized' pass calendar_vault_ledger_init "$S"
check 'all initial stages NOT_REACHED' pass test "$(grep -c NOT_REACHED "$S/VAULT_STAGE_STATUS.tsv")" = 9
check 'all 127 cases initially NOT_REACHED' pass test "$(grep -c NOT_REACHED "$S/ORIGINAL_127_CASE_STATUS.tsv")" = 127
check 'refuse ledger reuse' fail calendar_vault_ledger_init "$S"
check 'unstarted stage cannot be completed' fail calendar_stage_complete "$S" initial-image fixture
check 'stage start records unproven status' pass calendar_stage_begin "$S" initial-image
check 'stage pending failure persisted' pass grep -q $'initial-image\tFAILED' "$S/VAULT_STAGE_STATUS.tsv"
check 'stage completion records proven status' pass calendar_stage_complete "$S" initial-image fixture
check 'completed state persisted' pass grep -q $'initial-image\tCOMPLETED' "$S/VAULT_STAGE_STATUS.tsv"
check 'negative-refusal stage still NOT_REACHED' pass grep -q $'image-only-refusal\tNOT_REACHED' "$S/VAULT_STAGE_STATUS.tsv"
check 'start inner stage for failure fixture' pass calendar_stage_begin "$S" inner-apfs-encryption
check 'explicit failure status persisted' pass calendar_stage_fail "$S" inner-apfs-encryption 'fixture failure'
check 'failure did not promote next stage' pass grep -q $'dual-layer-metadata\tNOT_REACHED' "$S/VAULT_STAGE_STATUS.tsv"
check '91 partial recovery not counted as pass' pass calendar_case_record "$S" 91a PASS 1
check '91 remains incomplete' pass grep -q $'^91\tNOT_REACHED' "$S/ORIGINAL_127_CASE_STATUS.tsv"
check '91 failure recorded' pass calendar_case_record "$S" 91b FAIL 1
check '91 aggregate failure persisted' pass grep -q $'^91\tFAIL' "$S/ORIGINAL_127_CASE_STATUS.tsv"
check '58-case incomplete ledger cannot pass' fail calendar_vault_cases_completed "$S" "$ids"
S2="$D/evidence2"; calendar_vault_ledger_init "$S2"
for id in $(cat "$ids"); do
  if [ "$id" = 91 ]; then
    for part in a b c d; do calendar_case_record "$S2" "91$part" PASS 0; done
  else calendar_case_record "$S2" "$id" PASS 0; fi
done
check '91 all four sub-assertions required' pass grep -q $'^91\tPASS' "$S2/ORIGINAL_127_CASE_STATUS.tsv"
check 'all 58 synthetic ledger statuses individually required' pass calendar_vault_cases_completed "$S2" "$ids"
check 'all original cases required, not only 58' fail calendar_mac_original_cases_completed "$S2"
for id in $(seq 1 127); do
  [ "$id" = 51 ] && continue
  if [ "$id" = 91 ]; then continue; fi
  calendar_case_record "$S2" "$id" PASS 0
done
check '126 Mac-applicable original cases and Linux-only case' pass calendar_mac_original_cases_completed "$S2"
check 'one failed original case invalidates completion' pass calendar_case_record "$S2" 42 FAIL 1
check '58-case validation fails when any fails' fail calendar_vault_cases_completed "$S2" "$ids"
check 'extra case cannot overwrite original case count' pass calendar_case_record "$S2" X01 PASS 0
check 'original 127 inventory retained' pass test "$(wc -l < "$S2/ORIGINAL_127_CASE_STATUS.tsv" | tr -d ' ')" = 128
# Long output with an early match: a -q consumer can SIGPIPE its producer.
big=$(awk 'BEGIN{print "needle";for(i=0;i<100000;i++)print "large output padding"}')
check 'long early output match under pipefail' pass calendar_rehearsal_output_contains "$big" needle
check 'long output without requested text rejected' fail calendar_rehearsal_output_contains "$big" 'missing marker'
check 'empty output is not an empty-pattern line' fail calendar_rehearsal_output_contains '' ''
# Exercise the physical-driver's fail-safe finalizer with purely synthetic
# suite-status records, never mock native diskutil/hdiutil or claimed encryption.
fixture_finalizer() {
  local e="$D/finalizer" rc=0
  mkdir "$e"
  (
    E="$e"; ROOT="$PWD"; D404_REQUIRE_VAULT_LEDGER=1
    source scripts/calendar-rehearsal-evidence.sh
    calendar_evidence_init
    calendar_vault_ledger_init "$E/vault-artifacts"
    local suite
    for suite in environment pg-version compatibility tls core catalog vault; do
      printf '%s\tCOMPLETED\t0\t0\n' "$suite" > "$E/status/$suite.tsv"
      printf 'CLEANUP result=0 suite_exit=0\n' > "$E/$suite.log"
    done
    calendar_evidence_finish 0
  ) > "$D/finalizer.log" 2>&1 || rc=$?
  [ "$rc" = 1 ] &&
    grep -q 'native stage or original-58 case completion unproven' "$D/finalizer.log" &&
    grep -q 'driver_exit=1' "$e/RUN_STATUS.txt" &&
    (cd "$e" && shasum -a 256 -c LOG_SHA256SUMS.txt >/dev/null)
}
check 'driver cannot report success with unexecuted native stages; checksums preserved' pass fixture_finalizer
echo "Stage ledger fixture regressions: $pass passed, $fail failed. NO native encryption evidence."
[ "$fail" = 0 ]
