#!/usr/bin/env bash
# Rehearsal-only helpers; Bash 3.2 and POSIX awk/sed, no GNU replacements.
# Extract ONLY the exact immutable wrapper definitions used by the original
# independent fingerprint. Fail closed on missing/duplicate/unterminated blocks.
calendar_fp_extract() {
  LC_ALL=C awk '
    BEGIN {
      n=split("HISTORY_22 LAUNCH_MIGRATIONS CALENDAR_MIGRATIONS HISTORY_25 TABLES_22 LAUNCH_TABLES CALENDAR_TABLES FP_ROW", a, " ")
      for(i=1;i<=n;i++) expected[a[i]]=1
      expected["set_start"]=1; expected["ro"]=1; expected["die"]=1; expected["fingerprint"]=1
    }
    block != "" { print; if ($0 == "}") block=""; next }
    {
      key=$0; sub(/=.*/, "", key)
      if (key in expected && $0 ~ /^[A-Z_0-9]+="/) { seen[key]++; print; next }
      if ($0 ~ /^set_start\(\) \{/ || $0 ~ /^fingerprint\(\) \{/) {
        key=$0; sub(/\(.*/, "", key); seen[key]++; block=key; print; next
      }
      if ($0 ~ /^ro\(\) \{/ || $0 ~ /^die\(\) *\{/) {
        key=$0; sub(/\(.*/, "", key); seen[key]++; print; next
      }
    }
    END { if (block != "") exit 1; for(key in expected) if (seen[key]!=1) exit 1 }
  ' "$1"
}
calendar_rehearsal_fp() (
  local defs
  case "$2" in postgresql://postgres@127.0.0.1:*) ;; *) echo 'STOP: fingerprint requires disposable loopback URL' >&2; return 1;; esac
  defs=$(calendar_fp_extract "$1") || { echo 'STOP: fingerprint definitions missing, duplicated or incomplete' >&2; return 1; }
  eval "$defs" || return 1
  set_start "${3:-22}" || return 1
  fingerprint "$2"
)
calendar_readonly_probe_sql() {
  LC_ALL=C awk '/^commit;/ { print "insert into settings select * from settings limit 0; update settings set key = key where false; create table x_should_fail(i int);"; n++ } { print } END { if (n!=1) exit 1 }' "$1"
}
calendar_rehearsal_sha() { shasum -a 256 | cut -c1-64; }
calendar_rehearsal_quarantine_sha() (
  cd "$1" || return 1
  find . -type f -exec shasum -a 256 {} + | LC_ALL=C sort | calendar_rehearsal_sha
)
calendar_rewrite_receipt() {
  local file="$1" expression="$2" tmp
  tmp=$(mktemp "${file}.rewrite.XXXXXX") || return 1
  if ! sed "$expression" "$file" > "$tmp" || cmp -s "$file" "$tmp" || ! mv "$tmp" "$file"; then
    rm -f "$tmp"; echo 'STOP: receipt mutation did not succeed' >&2; return 1
  fi
}
# Exact path/component fields; never match a substring or stop reading hdiutil
# before its pipe finishes. Only used for disposal/evidence, not vault validation.
calendar_image_section() {
  awk -v img="$1" '
    /^=+[[:space:]]*$/ { active=0; next }
    /^image-path[[:space:]]*:/ { line=$0; sub(/^image-path[[:space:]]*:[[:space:]]*/, "", line); active=(line==img) }
    active {print}
  '
}
calendar_mount_field() {
  awk -v mnt="$1" '{ n=split($0,f,"\t"); last=f[n]; sub(/^[[:space:]]+/, "", last); sub(/[[:space:]]+$/, "", last); if(last==mnt) found=1 } END { exit found?0:1 }'
}
# Read exactly one label from diskutil info, preserving spaces in values.
calendar_diskutil_field() {
  LC_ALL=C awk -v wanted="$1" '
    { line=$0; sub(/^[[:space:]]+/, "", line); sep=index(line,":"); if(sep && substr(line,1,sep-1)==wanted) {
      value=substr(line,sep+1); sub(/^[[:space:]]+/, "", value); sub(/[[:space:]]+$/, "", value); n++; print value
    } }
    END { if(n!=1) exit 1 }
  '
}
calendar_image_is_encrypted() {
  LC_ALL=C awk '
    /^image-encrypted[[:space:]]*:/ { value=$0; sub(/^[^:]*:[[:space:]]*/, "", value); sub(/[[:space:]]+$/, "", value); n++; if(value=="TRUE") yes++ }
    END { exit (n==1 && yes==1)?0:1 }
  '
}
calendar_volume_is_encrypted() {
  LC_ALL=C awk '
    /^[[:space:]]*(Encrypted|FileVault):[[:space:]]+Yes([[:space:]]|$)/ { yes=1 }
    END { exit yes?0:1 }
  '
}
# Only select the exact disk image, exact APFS volume mount and device.
calendar_image_matches_device() {
  LC_ALL=C awk -v dev="/dev/$1" -v mnt="$2" '
    { n=split($0,f,"\t"); first=f[1]; last=f[n]; sub(/^[[:space:]]+/, "", last); sub(/[[:space:]]+$/, "", last); if(first==dev && last==mnt) found=1 }
    END { exit found?0:1 }
  '
}
calendar_volume_is_unencrypted() {
  LC_ALL=C awk '
    /^[[:space:]]*(Encrypted|FileVault):[[:space:]]+Yes([[:space:]]|$)/ { yes=1 }
    /^[[:space:]]*(Encrypted|FileVault):[[:space:]]+No([[:space:]]|$)/ { no=1 }
    END { exit (no && !yes)?0:1 }
  '
}

# Consume all captured output (not grep -q, which can close a producer pipe
# early and turn a true match into SIGPIPE under set -o pipefail).
calendar_rehearsal_output_contains() {
  printf '%s' "$1" | grep -F -- "$2" >/dev/null
}
