#!/usr/bin/env bash
# Rehearsal evidence only. No vault operations or simulated encryption.
# Stage status is deliberately FAILED ("started; completion unproven") until
# proven complete. Catchable interruptions cannot be mistaken for success.
calendar_vault_ledger_init() {
  local dest=$1 i stage
  [ ! -L "$dest" ] || return 1
  mkdir -p "$dest" || return 1
  [ ! -e "$dest/VAULT_STAGE_STATUS.tsv" ] && [ ! -e "$dest/ORIGINAL_127_CASE_STATUS.tsv" ] && [ ! -e "$dest/CASE_EVENTS.tsv" ] || return 1
  {
    printf 'stage\tstate\tdetail\n'
    for stage in initial-image image-only-refusal inner-apfs-encryption dual-layer-metadata apfs-passphrase frozen-helper-positive operational-backup-restore-recovery original-58-cases disposable-cleanup; do
      printf '%s\tNOT_REACHED\tno execution evidence\n' "$stage"
    done
  } > "$dest/VAULT_STAGE_STATUS.tsv" || return 1
  {
    printf 'case_id\tstatus\tdetail\n'
    for i in $(seq 1 127); do printf '%s\tNOT_REACHED\tno execution evidence\n' "$i"; done
  } > "$dest/ORIGINAL_127_CASE_STATUS.tsv" || return 1
  printf 'case_id\tstatus\tcommand_exit\n' > "$dest/CASE_EVENTS.tsv"
}
calendar_ledger_set() {
  local f=$1 key=$2 state=$3 detail=$4 tmp
  tmp=$(mktemp "${f}.tmp.XXXXXX") || return 1
  if awk -F '\t' -v k="$key" -v s="$state" -v d="$detail" 'BEGIN {OFS="\t"} $1==k {print $1,s,d;found++;next} {print} END {if(found!=1)exit 1}' "$f" > "$tmp" && mv "$tmp" "$f"; then return 0; fi
  rm -f "$tmp"; return 1
}
calendar_stage_begin() {
  grep -q "^$2$(printf '\t')NOT_REACHED$(printf '\t')" "$1/VAULT_STAGE_STATUS.tsv" || return 1
  calendar_ledger_set "$1/VAULT_STAGE_STATUS.tsv" "$2" FAILED 'started; completion not established'
}
calendar_stage_complete() {
  grep -q "^$2$(printf '\t')FAILED$(printf '\t')started; completion not established$" "$1/VAULT_STAGE_STATUS.tsv" || return 1
  calendar_ledger_set "$1/VAULT_STAGE_STATUS.tsv" "$2" COMPLETED "$3"
}
calendar_stage_fail() {
  grep -q "^$2$(printf '\t')FAILED$(printf '\t')" "$1/VAULT_STAGE_STATUS.tsv" || return 1
  calendar_ledger_set "$1/VAULT_STAGE_STATUS.tsv" "$2" FAILED "$3"
}
calendar_case_record() {
  local dest=$1 id=$2 state=$3 rc=$4
  printf '%s\t%s\t%s\n' "$id" "$state" "$rc" >> "$dest/CASE_EVENTS.tsv" || return 1
  case "$id" in
    X*) return 0;; # new checks recorded separately; not counted as original cases
    91a|91b|91c|91d)
      if awk -F '\t' '$1~/^91[a-d]$/ && $2=="FAIL" {bad=1} END{exit bad?0:1}' "$dest/CASE_EVENTS.tsv"; then
        calendar_ledger_set "$dest/ORIGINAL_127_CASE_STATUS.tsv" 91 FAIL 'one or more recovery assertions failed'
      elif awk -F '\t' '$1~/^91[a-d]$/ && $2=="PASS" {seen[$1]=1} END{for(k in seen)n++;exit n==4?0:1}' "$dest/CASE_EVENTS.tsv"; then
        calendar_ledger_set "$dest/ORIGINAL_127_CASE_STATUS.tsv" 91 PASS 'all four strengthened recovery assertions recorded'
      else
        calendar_ledger_set "$dest/ORIGINAL_127_CASE_STATUS.tsv" 91 NOT_REACHED 'recovery sub-assertions incomplete; see CASE_EVENTS.tsv'
      fi;;
    *) calendar_ledger_set "$dest/ORIGINAL_127_CASE_STATUS.tsv" "$id" "$state" "command exit=$rc; see vault.log and CASE_EVENTS.tsv";;
  esac
}
calendar_vault_cases_completed() {
  local dest=$1 ids=$2
  awk -F '\t' 'NR==FNR {if($1~/^[0-9]+$/)want[$1]=1;next} $1 in want && $2=="PASS" {pass[$1]=1} END{for(k in want){n++;if(k in pass)p++} exit n==58&&p==58?0:1}' "$ids" "$dest/ORIGINAL_127_CASE_STATUS.tsv"
}
# Case 51 is explicitly a Linux-only rejection assertion. On the Mac all
# other original cases must have individually recorded PASS.
calendar_mac_original_cases_completed() {
  awk -F '\t' 'NR>1 {n++; if($1==51 && $2=="NOT_REACHED")l=1; else if($1!=51 && $2=="PASS")p++} END {exit n==127&&p==126&&l==1?0:1}' "$1/ORIGINAL_127_CASE_STATUS.tsv"
}
