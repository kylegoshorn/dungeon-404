#!/usr/bin/env bash
# Generate reviewable references ONLY on a freshly initialized disposable native PG17.
# Never point this at an existing DB. Do not regenerate to make an observed drift pass.
set -euo pipefail; umask 077
cd "$(dirname "$0")/.."
for k in $(env | sed -n 's/^\(PG[A-Z0-9_]*\)=.*/\1/p'); do unset "$k"; done
unset DATABASE_URL D404_TEST_DATABASE_URL
[ "$(id -u)" != 0 ] || exit 1
source scripts/calendar-pg-version.sh
calendar_require_pg17 pg_ctl initdb postgres psql || exit 1
T=$(mktemp -d /tmp/d404-catalog.XXXXXX); PORT=${D404_CATALOG_PORT:-55828}
[[ "$PORT" =~ ^[0-9]+$ ]] || exit 1
trap 'pg_ctl -D "$T/pg" -m fast stop >/dev/null 2>&1 || true; rm -rf "$T"' EXIT
(cd db/migrations; shasum -a 256 -c ../ops/calendar-catalog/MIGRATION_SHA256SUMS)
initdb -D "$T/pg" -U postgres -A trust --no-locale -E UTF8 >/dev/null
pg_ctl -D "$T/pg" -l "$T/server.log" -o "-h 127.0.0.1 -p $PORT -c unix_socket_directories=" -w start >/dev/null
export DATABASE_URL="postgresql://postgres@127.0.0.1:$PORT/postgres"
psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -c 'create role anon nologin;create role authenticated nologin;create table schema_migrations(name text primary key,applied_at timestamptz not null default now());alter table schema_migrations enable row level security'
n=0
for f in db/migrations/*.sql; do
 psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$f" >/dev/null
 psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -c "insert into schema_migrations(name) values ('$(basename "$f")')"
 n=$((n+1))
 case "$n" in 22|25|28) node scripts/calendar-operation.mjs catalog-reference > "$T/$n.json";; esac
done
# Write to a clearly designated review directory (never live references by default).
OUT=${1:?supply a new review directory}; mkdir "$OUT"
cp "$T"/{22,25,28}.json "$OUT"/
echo "Reference catalogs generated from approved migration bytes on local PG17 only."
