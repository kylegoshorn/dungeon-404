#!/usr/bin/env bash
# Start or stop a THROWAWAY local PostgreSQL for tests/auth-concurrency.test.ts. Fictional data only.
# It never touches a hosted database. Data lives in D404_PG_DIR; delete that directory yourself when finished.
#   scripts/throwaway-postgres.sh start   # prints the TEST_DATABASE_URL to export
#   scripts/throwaway-postgres.sh stop
set -euo pipefail
DIR="${D404_PG_DIR:-${TMPDIR:-/tmp}/d404-throwaway-pg}"
PORT="${D404_PG_PORT:-55432}"
BIN="${D404_PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$BIN/pg_ctl" ] || { echo "PostgreSQL server binaries not found; set D404_PG_BIN" >&2; exit 1; }
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }

case "${1:-}" in
  start)
    mkdir -p "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"
    if [ ! -f "$DIR/data/PG_VERSION" ]; then
      run "'$BIN/initdb' -D '$DIR/data' -U d404test --auth=trust >/dev/null"
    fi
    run "'$BIN/pg_ctl' -D '$DIR/data' -l '$DIR/log' -w start -o \"-p $PORT -k '$DIR' -c listen_addresses=localhost -c max_connections=100 -c fsync=off\" >/dev/null"
    echo "export TEST_DATABASE_URL=postgres://d404test@localhost:$PORT/postgres"
    ;;
  stop) run "'$BIN/pg_ctl' -D '$DIR/data' -m fast stop" ;;
  *) echo "usage: $0 start|stop" >&2; exit 2 ;;
esac
