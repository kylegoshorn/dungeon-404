#!/usr/bin/env bash
# Full-class rehearsal on this computer only: a throwaway PostgreSQL 17, two copies of the built website (as a host may
# run several), 26-student fictional classes, and a clock that can be moved through the school day.
#   npm run build && bash scripts/full-class/run.sh [results-folder]
# FULL_CLASS_STEP=day runs a teacher screen and a student iPad together (day.ts); approved checks one individually approved time through a delay and back (approved.ts); looks, session or outage runs one iPad-sized browser on the same setup instead of the classes (device.ts).
# Needs PostgreSQL 17 programs (D404_PG_BIN) and libfaketime (FAKETIME_LIB). It never contacts a hosted database.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd); cd "$ROOT"
OUT=$(realpath -m "${1:-qa-artifacts/full-class}"); mkdir -p "$OUT"
BIN=${D404_PG_BIN:-/opt/pg17/bin}; LIB=${FAKETIME_LIB:-/usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1}
PG=${FULL_CLASS_PG_PORT:-55717}; A=${FULL_CLASS_PORT:-3101}; B=$((A+1)); POOL=${DB_POOL_MAX:-5}
[ -f .next/BUILD_ID ] || { echo "STOP: run npm run build first." >&2; exit 1; }
[ -x "$BIN/postgres" ] && "$BIN/postgres" --version | grep -q ' 17\.' || { echo "STOP: PostgreSQL 17 programs not found; set D404_PG_BIN." >&2; exit 1; }
[ -f "$LIB" ] || { echo "STOP: libfaketime not found; set FAKETIME_LIB." >&2; exit 1; }
T=$(mktemp -d /tmp/d404-full-class.XXXXXX); chmod 755 "$T"; CLOCK="$T/clock"; echo "+0" > "$CLOCK"; chmod 644 "$CLOCK"
FAKE=(LD_PRELOAD="$LIB" FAKETIME_TIMESTAMP_FILE="$CLOCK" FAKETIME_NO_CACHE=1 FAKETIME_DONT_FAKE_MONOTONIC=1 FAKETIME_DISABLE_SHM=1)
as() { if [ "$(id -u)" = 0 ]; then runuser -u "${D404_PG_USER:-ubuntu}" -- "$@"; else "$@"; fi; }
[ "$(id -u)" != 0 ] || chown "${D404_PG_USER:-ubuntu}" "$T"
PIDS=(); stop() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; wait 2>/dev/null || true; as "$BIN/pg_ctl" -D "$T/data" -m fast -w stop >/dev/null 2>&1 || true; rm -rf "$T"; }; trap stop EXIT
as "$BIN/initdb" -D "$T/data" -U d404test -A trust --encoding=UTF8 --locale=C >/dev/null
as env "${FAKE[@]}" "$BIN/pg_ctl" -D "$T/data" -l "$T/log" -w start -o "-p $PG -k $T -c listen_addresses=127.0.0.1 -c max_connections=100" >/dev/null
"$BIN/psql" -h 127.0.0.1 -p "$PG" -U d404test postgres -qc "create role anon nologin" -c "create role authenticated nologin" -c "create database d404_full_class"
export DATABASE_URL="postgres://d404test@127.0.0.1:$PG/d404_full_class"
node --experimental-strip-types scripts/full-class/clock.ts "$CLOCK" 2027-01-05 08:20
sleep 1.5
env "${FAKE[@]}" FULL_CLASS_LOCAL=1 FULL_CLASS_OUT="$T/seed.json" node --experimental-strip-types scripts/full-class/seed.ts
for port in $A $B; do
  env "${FAKE[@]}" NODE_ENV=production DEMO_MODE=false DB_POOL_MAX="$POOL" NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$port" > "$OUT/server-$port.log" 2>&1 & PIDS+=($!)
done
for port in $A $B; do for _ in $(seq 60); do curl --noproxy '*' -fsS -o /dev/null "http://127.0.0.1:$port/" 2>/dev/null && break; sleep .5; done; done
if [ "${QA_ENGINE:-}" = webkit ]; then # WebKit keeps secure cookies only over HTTPS: a loopback-only certificate and relay
  [ "$A" = 3097 ] || { echo "STOP: WebKit needs FULL_CLASS_PORT=3097." >&2; exit 1; }
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=localhost' -keyout "$T/k.pem" -out "$T/c.pem" >/dev/null 2>&1
  QA_TLS_KEY="$T/k.pem" QA_TLS_CERT="$T/c.pem" node scripts/qa/local-https-proxy.mjs & PIDS+=($!); export QA_BASE=https://127.0.0.1:3443; sleep 1
fi
RC=0; FULL_CLASS_SEED="$T/seed.json" FULL_CLASS_CLOCK="$CLOCK" FULL_CLASS_BASES="http://127.0.0.1:$A,http://127.0.0.1:$B" FULL_CLASS_OUT="$OUT" DB_POOL_MAX="$POOL" \
  node --experimental-strip-types "scripts/full-class/$(case "${FULL_CLASS_STEP:-class}" in class) echo rehearsal;; day) echo day;; approved) echo approved;; *) echo device;; esac).ts" || RC=$?
grep -iE "error|unhandled" "$OUT"/server-*.log | head -20 || true
exit $RC
