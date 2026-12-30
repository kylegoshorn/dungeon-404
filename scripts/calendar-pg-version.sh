#!/usr/bin/env bash
# Rehearsal-only version guard. Compatible with macOS Bash 3.2.
# Parse the version immediately after (PostgreSQL), never the vendor suffix.
calendar_pg_major() {
  [ "$#" -eq 2 ] || return 1
  local tool="$1" banner="$2"
  local pattern='^(postgres|pg_dump|pg_restore|psql|pg_ctl|initdb)[[:blank:]]+\(PostgreSQL\)[[:blank:]]+([0-9]+)(\.[0-9]+)*([[:blank:]]+[^[:blank:]].*)?$'
  [[ "$banner" != *$'\n'* && "$banner" != *$'\r'* ]] || return 1
  [[ "$banner" =~ $pattern ]] || return 1
  [ "${BASH_REMATCH[1]}" = "$tool" ] || return 1
  printf '%s\n' "${BASH_REMATCH[2]}"
}

calendar_require_pg17() {
  [ "$#" -gt 0 ] || return 1
  local tool banner major
  for tool in "$@"; do
    if ! banner=$(LC_ALL=C "$tool" --version) ||
       ! major=$(calendar_pg_major "${tool##*/}" "$banner") ||
       [ "$major" != 17 ]; then
      printf 'STOP: %s must report native PostgreSQL major version 17.\n' "$tool" >&2
      return 1
    fi
  done
}
