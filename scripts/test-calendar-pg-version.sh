#!/usr/bin/env bash
# Version output regression only. No database connections, mounts, or credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/calendar-pg-version.sh
pass=0; fail=0
check() {
  local want="$1" label="$2" rc=0; shift 2
  "$@" >/dev/null 2>&1 || rc=$?
  if { [ "$want" = pass ] && [ "$rc" = 0 ]; } || { [ "$want" = fail ] && [ "$rc" != 0 ]; }; then
    printf 'PASS %s\n' "$label"; pass=$((pass+1))
  else
    printf 'FAIL %s (exit %s)\n' "$label" "$rc"; fail=$((fail+1))
  fi
}
# Check real guard, with isolated shell-function fixtures that only support --version.
fixture() {
  [ "$#" = 2 ] && [ "$2" = --version ] || return 99
  local tool="$1"
  if [ "${fixture_bad_tool:-}" = "$tool" ]; then
    printf '%s (PostgreSQL) %s\n' "$tool" "$fixture_bad_version"
  else
    printf '%s (PostgreSQL) %s\n' "$tool" "$fixture_version"
  fi
  return "${fixture_status:-0}"
}
postgres() { fixture postgres "$@"; }
pg_dump() { fixture pg_dump "$@"; }
pg_restore() { fixture pg_restore "$@"; }
psql() { fixture psql "$@"; }
pg_ctl() { fixture pg_ctl "$@"; }
initdb() { fixture initdb "$@"; }
tools=(pg_ctl initdb postgres psql pg_dump pg_restore)
for tool in "${tools[@]}"; do
  for format in '17.12' '17.12 (Homebrew)' '17.12 (Debian 17.12-0+deb13u1)'; do
    fixture_version="$format" check pass "$tool accepts $format" calendar_require_pg17 "$tool"
  done
  for format in '16.12' '16.12 (Homebrew)' '18.1' '18.1 (Homebrew)' '117.12' '170.12 (Homebrew)' '16.12 (Vendor 17.12)' '17beta2'; do
    fixture_version="$format" check fail "$tool rejects $format" calendar_require_pg17 "$tool"
  done
  fixture_version='17.12 (Homebrew)' fixture_bad_tool="$tool" fixture_bad_version='18.1 (Homebrew)' check fail "mixed installation rejects $tool 18" calendar_require_pg17 "${tools[@]}"
done
fixture_version='17.12' check pass 'all six standard PostgreSQL 17 tools' calendar_require_pg17 "${tools[@]}"
fixture_version='17.12 (Homebrew)' check pass 'all six Homebrew PostgreSQL 17 tools' calendar_require_pg17 "${tools[@]}"
fixture_version='17.12 (Homebrew)' fixture_status=1 check fail 'nonzero --version exit rejected despite valid-looking banner' calendar_require_pg17 postgres
check fail 'missing executable rejected' calendar_require_pg17 /nonexistent/d404/postgres
check fail 'no executable arguments rejected' calendar_require_pg17
check fail 'empty banner rejected' calendar_pg_major postgres ''
check fail 'missing numeric version rejected' calendar_pg_major postgres 'postgres (PostgreSQL) (Homebrew)'
check fail 'incorrect executable banner rejected' calendar_pg_major postgres 'pg_dump (PostgreSQL) 17.12 (Homebrew)'
check fail 'misleading prefix rejected' calendar_pg_major postgres 'wrapper postgres (PostgreSQL) 17.12'
check fail 'malformed numeric token rejected' calendar_pg_major postgres 'postgres (PostgreSQL) 17.12b (Homebrew)'
check fail 'multiline banner rejected' calendar_pg_major postgres $'postgres (PostgreSQL) 17.12\nextra'
check fail 'missing PostgreSQL marker rejected' calendar_pg_major postgres 'postgres 17.12 (Homebrew)'
echo "Version parser fixture regressions: $pass passed, $fail failed."
[ "$fail" = 0 ]
