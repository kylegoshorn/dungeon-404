#!/usr/bin/env bash
# Native TLS tests, only loopback and entirely fictional certificates/data.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
for k in $(env | sed -n 's/^\(PG[A-Z0-9_]*\)=.*/\1/p'); do unset "$k"; done
unset DATABASE_URL D404_TEST_DATABASE_URL D404_TLS_ROOT_CERT
source scripts/calendar-pg-version.sh
calendar_require_pg17 pg_ctl initdb postgres psql pg_dump pg_restore || exit 1
T=$(mktemp -d /tmp/d404-tls.XXXXXX); PORT=${D404_TLS_PORT:-55827}
source scripts/calendar-rehearsal-cleanup.sh
trap 'calendar_cluster_exit "$?" "$T" "$T/pg"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
[[ "$PORT" =~ ^[0-9]+$ ]] || exit 1

initdb -D "$T/pg" -U postgres -A trust --no-locale -E UTF8 >/dev/null
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=d404-fictional-ca -keyout "$T/ca.key" -out "$T/ca.crt" >/dev/null 2>&1
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=untrusted-ca -keyout "$T/other.key" -out "$T/other.crt" >/dev/null 2>&1
openssl req -new -newkey rsa:2048 -nodes -subj /CN=localhost -keyout "$T/pg/server.key" -out "$T/server.csr" >/dev/null 2>&1
printf 'subjectAltName=DNS:localhost\n' > "$T/ext"
openssl x509 -req -in "$T/server.csr" -CA "$T/ca.crt" -CAkey "$T/ca.key" -CAcreateserial -days 1 -extfile "$T/ext" -out "$T/pg/server.crt" >/dev/null 2>&1
chmod 600 "$T/pg/server.key"
start(){ pg_ctl -D "$T/pg" -l "$T/server.log" -o "-h 127.0.0.1 -p $PORT -c unix_socket_directories= -c ssl=on" -w start >/dev/null; }
start
pass=0; fail=0
check(){ local title=$1 want=$2 needle=$3; shift 3; local rc=0 out; out=$("$@" 2>&1)||rc=$?; if { { [ "$want" = pass ] && [ "$rc" = 0 ]; } || { [ "$want" = fail ] && [ "$rc" != 0 ]; }; } && [[ "$out" == *"$needle"* ]]; then echo "PASS $title"; pass=$((pass+1)); else echo "FAIL $title ($rc): $out"; fail=$((fail+1)); fi; }
route(){ printf '%s' "$2" | D404_TLS_ROOT_CERT="$3" node scripts/calendar-operation.mjs url "$1"; }
# Only parse these fictional endpoint strings, NEVER connect to hosted.
H='postgresql://postgres:fictional@db.jlcadmjgqupqjjjfajma.supabase.co:5432/postgres'
check 'hosted route forces verify-full' pass 'sslmode=verify-full' route hosted "$H" "$T/ca.crt"
for m in disable allow prefer require verify-ca; do check "hosted rejects weak mode $m" fail 'TLS requires sslmode=verify-full' route hosted "$H?sslmode=$m" "$T/ca.crt"; done
for q in 'hostaddr=127.0.0.1' 'service=alternate' 'host=localhost' 'options=-cfoo' 'sslmode=verify-full&sslmode=disable'; do check "hosted rejects alternate or duplicate routing $q" fail 'ambiguous connection parameters' route hosted "$H?$q" "$T/ca.crt"; done
check 'hosted rejects missing CA' fail 'trusted CA bundle' route hosted "$H" ""
check 'hosted rejects wrong host/project' fail 'unapproved project' route hosted 'postgresql://postgres:fictional@db.wrong.invalid:5432/postgres' "$T/ca.crt"
check 'local rejects remote URL containing localhost in password' fail 'must point at localhost' route local 'postgresql://postgres:atlocalhost@wrong.invalid:5432/postgres' "$T/ca.crt"
GOOD=$(route local "postgresql://postgres@localhost:$PORT/postgres?sslmode=verify-full" "$T/ca.crt")
check 'native psql verified chain and hostname' pass 't|' psql "$GOOD" -XAtqc "select ssl,version from pg_stat_ssl where pid=pg_backend_pid()"
psql "$GOOD" -Xq -v ON_ERROR_STOP=1 -c 'create table fictional_tls(id int primary key); insert into fictional_tls values(7)' -c 'create database restored'
check 'native pg_dump verified TLS' pass '' pg_dump "$GOOD" -Fc -f "$T/test.dump"
REST=$(route local "postgresql://postgres@localhost:$PORT/restored?sslmode=verify-full" "$T/ca.crt")
check 'native pg_restore verified TLS' pass '' pg_restore --exit-on-error -d "$REST" "$T/test.dump"
check 'restored fictional row' pass 7 psql "$REST" -XAtqc 'select id from fictional_tls'
BADHOST=$(route local "postgresql://postgres@127.0.0.1:$PORT/postgres?sslmode=verify-full" "$T/ca.crt")
BADCA=$(route local "postgresql://postgres@localhost:$PORT/postgres?sslmode=verify-full" "$T/other.crt")
for c in psql pg_dump pg_restore; do
 case "$c" in psql) args=(-XAtqc 'select 1');; pg_dump) args=(-Fc -f "$T/refused.dump");; pg_restore) args=(--exit-on-error "$T/test.dump");; esac
 if [ "$c" = pg_restore ]; then check "$c wrong hostname" fail 'does not match' "$c" -d "$BADHOST" "${args[@]}"; check "$c untrusted CA" fail 'certificate verify failed' "$c" -d "$BADCA" "${args[@]}"; else
 check "$c wrong hostname" fail 'does not match' "$c" "$BADHOST" "${args[@]}"
 check "$c untrusted CA" fail 'certificate verify failed' "$c" "$BADCA" "${args[@]}"; fi
done
pg_ctl -D "$T/pg" -m fast -w stop >/dev/null
# A zero-day certificate expires at its issue second: wait beyond it.
openssl x509 -req -in "$T/server.csr" -CA "$T/ca.crt" -CAkey "$T/ca.key" -CAcreateserial -days 0 -extfile "$T/ext" -out "$T/pg/server.crt" >/dev/null 2>&1
sleep 2; start
check 'expired server certificate refused' fail 'certificate verify failed' psql "$GOOD" -XAtqc 'select 1'
echo "Native TLS: $pass passed, $fail failed; no hosted connection."
[ "$fail" = 0 ]
