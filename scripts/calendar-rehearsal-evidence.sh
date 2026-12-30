#!/usr/bin/env bash
# Driver-only status ledger and fail-safe evidence finalization.
calendar_evidence_init() {
  mkdir "$E/status" || return 1
  local suite
  for suite in environment pg-version compatibility tls core catalog vault; do
    printf '%s\tNOT_EXECUTED\t-\t-\n' "$suite" > "$E/status/$suite.tsv" || return 1
  done
}
calendar_run_suite() {
  local name="$1" log="$2"; shift 2
  local results rc tee_rc state
  printf '%s\tRUNNING\t-\t-\n' "$name" > "$E/status/$name.tsv" || return 1
  if "$@" 2>&1 | tee "$E/$log"; then
    results=("${PIPESTATUS[@]}")
  else
    results=("${PIPESTATUS[@]}")
  fi
  rc=${results[0]}; tee_rc=${results[1]}
  state=FAILED
  if [ "$rc" = 0 ] && [ "$tee_rc" = 0 ]; then state=COMPLETED; fi
  printf '%s\t%s\t%s\t%s\n' "$name" "$state" "$rc" "$tee_rc" > "$E/status/$name.tsv" || return 1
  if [ "$rc" != 0 ]; then return "$rc"; fi
  return "$tee_rc"
}
calendar_evidence_finish() {
  local rc="$1" checksum_rc=0 suite state
  trap - EXIT INT TERM
  set +e
  for suite in environment pg-version compatibility tls core catalog vault; do
    # An interrupted RUNNING stage has no trustworthy numeric exit status.
    if [ -f "$E/status/$suite.tsv" ] && grep -q 'RUNNING' "$E/status/$suite.tsv"; then
      printf '%s\tINTERRUPTED_OR_UNKNOWN\t-\t-\n' "$suite" > "$E/status/$suite.tsv"
      [ "$rc" != 0 ] || rc=1
    fi
  done
  (
    printf 'suite\tstate\tsuite_exit\ttee_exit\n'
    for suite in environment pg-version compatibility tls core catalog vault; do cat "$E/status/$suite.tsv" || exit 1; done
  ) > "$E/SUITE_STATUS.tsv" || rc=1
  (
    for suite in tls core catalog vault; do
      printf '=== %s ===\n' "$suite"
      if [ -f "$E/$suite.log" ] && grep '^CLEANUP ' "$E/$suite.log"; then :; else
        echo 'No cleanup marker available; cleanup NOT ESTABLISHED (suite may not have started).'
      fi
    done
  ) > "$E/CLEANUP_STATUS.txt" || rc=1
  # On nominal success require explicit verified-cleanup terminal markers in
  # every operational suite; never infer a successful cleanup from exit 0 alone.
  if [ "$rc" = 0 ]; then
    for suite in tls core catalog vault; do
      if ! grep -Eq '^CLEANUP result=0 suite_exit=0([[:space:]]|$)' "$E/$suite.log"; then
        echo "STOP: verified cleanup marker absent for $suite" >&2; rc=1
      fi
    done
  fi
  # Physical-driver-only stage ledger: a 0 suite exit is insufficient.
  if [ "${D404_REQUIRE_VAULT_LEDGER:-0}" = 1 ]; then
    if [ ! -f "$E/vault-artifacts/VAULT_STAGE_STATUS.tsv" ] || [ ! -f "$E/vault-artifacts/ORIGINAL_127_CASE_STATUS.tsv" ]; then
      echo 'STOP: native stage ledger absent' >&2; rc=1
    elif [ "$rc" = 0 ]; then
      if [ "$(grep -c "$(printf '\t')COMPLETED$(printf '\t')" "$E/vault-artifacts/VAULT_STAGE_STATUS.tsv")" != 9 ] ||
        ! calendar_vault_cases_completed "$E/vault-artifacts" "$ROOT/docs/academic-calendar/CALENDAR_VAULT_58_CASE_IDS.txt" ||
        ! calendar_mac_original_cases_completed "$E/vault-artifacts"; then
        echo 'STOP: native stage or original-58 case completion unproven' >&2; rc=1
      fi
    fi
  fi
  # Check that "success" cannot be emitted if a required suite did not execute.
  if [ "$rc" = 0 ] && grep -Eq 'NOT_EXECUTED|FAILED|INTERRUPTED_OR_UNKNOWN|RUNNING' "$E/SUITE_STATUS.tsv"; then rc=1; fi
  printf 'driver_exit=%s\ncleanup outcomes: see individual suite logs (not inferred from directory contents).\n' "$rc" > "$E/RUN_STATUS.txt" || rc=1
  (
    set -o pipefail
    cd "$E" || exit 1
    find . -type f ! -name LOG_SHA256SUMS.txt ! -name LOG_SHA256SUMS.tmp -print | LC_ALL=C sort |
      while IFS= read -r f; do shasum -a 256 "$f" || exit 1; done > LOG_SHA256SUMS.tmp &&
      mv LOG_SHA256SUMS.tmp LOG_SHA256SUMS.txt &&
      shasum -a 256 -c LOG_SHA256SUMS.txt
  ) || checksum_rc=$?
  if [ "$checksum_rc" != 0 ]; then
    echo 'STOP: evidence checksum generation or verification failed; preserve evidence' >&2
    rm -f "$E/LOG_SHA256SUMS.tmp" "$E/LOG_SHA256SUMS.txt"
    printf 'checksum_exit=%s\n' "$checksum_rc" > "$E/CHECKSUM_FAILED.txt"
    [ "$rc" != 0 ] || rc=1
    printf 'driver_exit=%s\nchecksum_exit=%s\n' "$rc" "$checksum_rc" > "$E/RUN_STATUS.txt"
  fi
  if [ "$rc" = 0 ]; then
    echo "MAC REHEARSAL SCRIPT COMPLETED. Evidence: $E"
  else
    echo "MAC REHEARSAL STOPPED (exit $rc). Partial evidence: $E" >&2
  fi
  echo 'STOP here. Send the evidence to the independent reviewer. This does not authorize production.'
  exit "$rc"
}
