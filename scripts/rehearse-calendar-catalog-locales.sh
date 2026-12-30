#!/usr/bin/env bash
# Genuine isolated PG17, never regenerate pinned references; fictional metadata/records only.
set -euo pipefail
umask 077
ROOT=$(cd "$(dirname "$0")/.." && pwd -P); cd "$ROOT"
[ "$(id -u)" != 0 ] || { echo 'STOP: refuse root'; exit 1; }
source scripts/calendar-pg-version.sh
source scripts/calendar-rehearsal-cleanup.sh
calendar_require_pg17 pg_ctl initdb postgres psql || exit 1
for k in $(env | sed -n 's/^\(PG[A-Z0-9_]*\)=.*/\1/p'); do unset "$k"; done
unset DATABASE_URL D404_TEST_DATABASE_URL TEST_DATABASE_URL D404_VAULT D404_VAULT_IMAGE VERCEL
export NEXT_TELEMETRY_DISABLED=1
PORT=${D404_CATALOG_REHEARSAL_PORT:-55828}
[[ "$PORT" =~ ^[0-9]{4,5}$ ]] && [ "$PORT" -ge 1024 ] && [ "$PORT" -le 65535 ] || exit 1
if [ "${1:-}" != --single ]; then
  [ "$#" = 0 ] || exit 1
  nonc=$(locale -a | awk 'tolower($0) ~ /^en_us\.utf-?8$/ { print; exit }')
  [ -n "$nonc" ] || { echo 'STOP: install/enable genuine en_US UTF8 locale; no simulation'; exit 1; }
  # A genuine locale regression is required on both Linux and physical Mac.
  pair=$(mktemp -d /tmp/d404-compat.XXXXXX); pair=$(cd "$pair" && pwd -P)
  trap 'rc=$?; trap - EXIT; if ! calendar_remove_test_directory "$pair"; then [ "$rc" != 0 ] || rc=1; fi; exit "$rc"' EXIT
  trap 'exit 130' INT; trap 'exit 143' TERM
  bash "$0" --single C "$pair"
  bash "$0" --single "$nonc" "$pair"
  cmp "$pair/C-synthetic.json" "$pair/nonC-synthetic.json" || { echo 'FAIL synthetic mixed-ACL catalog differs across locales'; exit 1; }
  echo 'PASS mixed-ACL synthetic non-equivalent catalogs have byte-identical representation across locales (still rejected against pinned reference)'
  exit
fi
[ "$#" = 3 ] || exit 1
LOC=$2
PAIR=$(cd "$3" && pwd -P)
case "$PAIR" in /tmp/d404-compat.*|/private/tmp/d404-compat.*) ;; *) exit 1;; esac
case "$LOC" in C|en_US.utf8|en_US.UTF-8|en_US.UTF8) ;; *) echo 'STOP: unsupported locale'; exit 1;; esac
T=$(mktemp -d /tmp/d404-core.XXXXXX); T=$(cd "$T" && pwd -P)
trap 'calendar_cluster_exit "$?" "$T" "$T/pg"' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
mkdir "$T/home"; : > "$T/home/empty-pgpass"; : > "$T/home/empty-pgservice"
export HOME="$T/home" PGPASSFILE="$T/home/empty-pgpass" PGSERVICEFILE="$T/home/empty-pgservice" PGCONNECT_TIMEOUT=5
initdb -D "$T/pg" -U postgres -A trust --locale="$LOC" -E UTF8 >/dev/null
pg_ctl -D "$T/pg" -l "$T/server.log" -o "-h 127.0.0.1 -p $PORT -c unix_socket_directories=" -w start >/dev/null
BASE="postgresql://postgres@127.0.0.1:$PORT"
export DATABASE_URL="$BASE/postgres"
sql(){ psql "$DATABASE_URL" -XqAt -v ON_ERROR_STOP=1 -c "$1"; }
core(){ node scripts/calendar-operation.mjs "$@"; }
old(){ node "$T/old/scripts/calendar-operation.mjs" "$@"; }
pass=0; fail=0
check(){ local label=$1 want=$2 needle=$3 rc=0 out; shift 3; out=$("$@" 2>&1)||rc=$?; if { { [ "$want" = pass ] && [ "$rc" = 0 ]; } || { [ "$want" = fail ] && [ "$rc" != 0 ]; }; } && [[ "$out" == *"$needle"* ]]; then echo "PASS [$LOC] $label"; pass=$((pass+1)); else echo "FAIL [$LOC] $label (exit=$rc): $out"; fail=$((fail+1)); fi; }
echo "=== genuine PostgreSQL $(postgres --version) / Node $(node --version) | requested locale $LOC ==="
sql "select current_setting('server_version'),pg_encoding_to_char(encoding),datlocprovider,datcollate,datctype,coalesce(datcollversion,'none') from pg_database where datname=current_database()"
[ "$(sql "select pg_encoding_to_char(encoding) from pg_database where datname=current_database()")" = UTF8 ] || exit 1
actual_locale=$(sql "select datcollate from pg_database where datname=current_database()")
if [ "$LOC" = C ]; then [ "$actual_locale" = C ] || exit 1; else [ "$actual_locale" != C ] || exit 1; fi
mkdir -p "$T/old/scripts" "$T/old/db/ops/calendar-catalog"
cp scripts/calendar-operation.mjs "$T/old/scripts/"
cp db/ops/calendar-catalog/{22,25,28}.json db/ops/calendar-catalog/MIGRATION_SHA256SUMS "$T/old/db/ops/calendar-catalog/"
ln -s "$ROOT/db/migrations" "$T/old/db/migrations"
printf '%s  %s\n' eb620f05da2686b389810716de0bdc368e32405243662c301d531353eb1b31c2 tests/fixtures/calendar-catalog-before-v1-3.sql | shasum -a 256 -c
cp tests/fixtures/calendar-catalog-before-v1-3.sql "$T/old/db/ops/calendar-catalog/catalog.sql"
(cd db/migrations; shasum -a 256 -c ../ops/calendar-catalog/MIGRATION_SHA256SUMS) >/dev/null
sql 'create role anon nologin; create role authenticated nologin; create role rogue nologin; create role other_role nologin; create role "Zrole" nologin; create table schema_migrations(name text primary key, applied_at timestamptz not null default now()); alter table schema_migrations enable row level security'
files=(db/migrations/*.sql)
apply_raw(){ local from=$1 to=$2 i f; for ((i=from;i<to;i++)); do f=${files[i]}; psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>&1; sql "insert into schema_migrations(name) values ('$(basename "$f")')"; done; }
# The same verifier implementation is used before/after; only its catalog query differs.
compare_catalog(){ node -e 'const fs=require("fs"), crypto=require("crypto"); const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x; const a=canonical(JSON.parse(fs.readFileSync(process.argv[1]))), b=canonical(JSON.parse(fs.readFileSync(process.argv[2]))); const keys=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])); console.log("catalog keys differing="+JSON.stringify(keys)+" canonical SHA256="+crypto.createHash("sha256").update(JSON.stringify(a)).digest("hex")); if(keys.length)process.exit(1)' "$1" "$2"; }
capture_state(){ local n=$1
  for i in 1 2 3; do core catalog-reference > "$T/current-$n-$i.json"; done
  check "$n exact unchanged catalog reference" pass 'catalog keys differing=[]' compare_catalog "$T/current-$n-1.json" "db/ops/calendar-catalog/$n.json"
  compare_catalog "$T/current-$n-1.json" "db/ops/calendar-catalog/$n.json"
  check "$n repeated catalog JSON bytes (1=2)" pass '' cmp "$T/current-$n-1.json" "$T/current-$n-2.json"
  check "$n repeated catalog JSON bytes (1=3)" pass '' cmp "$T/current-$n-1.json" "$T/current-$n-3.json"
  check "$n actual corrected exact verifier" pass "$n files" core diagnostic production
  old catalog-reference > "$T/old-$n.json"
  node -e 'const fs=require("fs"); const a=JSON.parse(fs.readFileSync(process.argv[1])); console.log("OLD schema:public="+JSON.stringify(a["schema:public"]))' "$T/old-$n.json"
  if [ "$LOC" = C ]; then
    check "$n actual original verifier C control" pass "$n files" old diagnostic production
  else
    check "$n original defect reproduced under non-C (expected refusal)" fail 'exact catalog mismatch: schema:public' old diagnostic production
    check "$n original mismatch solely ACL ordering" fail 'catalog keys differing=["schema:public"]' compare_catalog "$T/old-$n.json" "db/ops/calendar-catalog/$n.json"
  fi
}
apply_raw 0 22
sql "comment on table settings is 'dungeon404:production-fictional'; insert into app_users(role,username,display_name,is_demo) values ('admin','fictional.admin','Fictional Admin',false),('teacher','fictional.teacher','Fictional Teacher',false)"
capture_state 22
apply_raw 22 25; capture_state 25
apply_raw 25 28; capture_state 28
# Each mutation is isolated in a fresh clone; the original reference-perfect DB is never edited.
mutation(){ local name=$1 ddl=$2 key=$3 probe=${4:-} ; local saved=$DATABASE_URL
  sql 'create database catmut template postgres'
  export DATABASE_URL="$BASE/catmut"
  sql "$ddl" >/dev/null
  check "$name exact rejection" fail "$key" core diagnostic production
  # Log exact differing key names and canonical content digest, not records.
  core catalog-reference > "$T/mut.json"
  check "$name actual catalog difference" fail "$key" compare_catalog "$T/mut.json" db/ops/calendar-catalog/28.json
  if [ -n "$probe" ]; then
    case "$name" in
      'changed grantee') check "$name verified actual grantee" pass 'rogue|USAGE|f' sql "$probe";;
      'changed grantor') check "$name verified actual grantor" pass 'rogue|USAGE' sql "$probe";;
      'explicit grant option') check "$name verified actual grantability" pass 'rogue|USAGE|t' sql "$probe";;
    esac
  fi
  export DATABASE_URL="$saved"; sql 'drop database catmut'
}
mutation 'added relation ACL' 'grant select on app_users to PUBLIC' 'relation:app_users'
mutation 'revoked schema ACL' 'revoke usage on schema public from public' 'schema:public'
mutation 'changed grantee' 'revoke usage on schema public from public; grant usage on schema public to rogue' 'schema:public' "select grantee::regrole::text,privilege_type,is_grantable from pg_namespace n cross join lateral aclexplode(nspacl) where nspname='public' and grantee='rogue'::regrole"
mutation 'changed grantor' 'revoke usage on schema public from public; grant usage on schema public to rogue with grant option; set role rogue; grant usage on schema public to public; reset role' 'schema:public' "select grantor::regrole::text,privilege_type from pg_namespace n cross join lateral aclexplode(nspacl) where nspname='public' and grantee=0"
mutation 'explicit grant option' 'grant usage on schema public to rogue with grant option' 'schema:public' "select grantee::regrole::text,privilege_type,is_grantable from pg_namespace n cross join lateral aclexplode(nspacl) where nspname='public' and grantee='rogue'::regrole"
mutation 'schema ownership' 'alter schema public owner to rogue' 'schema:public'
mutation 'object ownership' 'alter table app_users owner to rogue' 'relation:app_users'
mutation 'added column ACL' 'grant select (username) on app_users to public; grant update (username) on app_users to rogue' 'column:app_users:username'
mutation 'default ACL' 'alter default privileges in schema public grant select on tables to PUBLIC, rogue' 'default-acl:'
mutation 'RLS disabled' 'alter table app_users disable row level security' 'relation:app_users'
mutation 'RLS forced' 'alter table app_users force row level security' 'relation:app_users'
mutation 'policy roles and condition' 'create policy locale_probe on app_users to rogue, other_role using (false)' 'policy:app_users:locale_probe'
mutation 'function definition' "create function public.locale_probe() returns integer language sql as 'select 1'" 'function:locale_probe()'
mutation 'function changed definition' "create function public.locale_probe() returns integer language sql as 'select 1'; create or replace function public.locale_probe() returns integer language sql as 'select 2'" 'function:locale_probe()'
mutation 'function security and ACL' "create function public.locale_probe() returns integer language sql as 'select 1'; alter function public.locale_probe() security definer; grant execute on function public.locale_probe() to rogue with grant option" 'function:locale_probe()'
mutation 'structural extra column' 'alter table app_users add column locale_probe integer' 'column:app_users:locale_probe'
mutation 'structural default' 'alter table app_users alter column active set default false' 'column:app_users:active'
mutation 'structural missing index' 'drop index bell_day_closures_live' 'index:bell_day_closures_live'
sql 'create database catmut template postgres'
export DATABASE_URL="$BASE/catmut"
sql 'grant usage on schema public to "Zrole", rogue; grant select on app_users to public,"Zrole",rogue; grant select(username) on app_users to public,"Zrole",rogue; alter default privileges in schema public grant select on tables to public,"Zrole",rogue; create policy locale_probe on app_users to "Zrole", rogue using (false); alter table app_users alter column username set (n_distinct=0.1,n_distinct_inherited=0.2)'
sql "create function public.locale_probe() returns integer language sql as 'select 1'; grant execute on function public.locale_probe() to \"Zrole\",rogue with grant option"
check 'mixed-case metadata fixture still refused' fail 'exact catalog mismatch' core diagnostic production
if [ "$LOC" = C ]; then name=C; else name=nonC; fi
core catalog-reference > "$PAIR/$name-synthetic.json"
export DATABASE_URL="$BASE/postgres"; sql 'drop database catmut'
check 'original untouched after all negative clones' pass '28 files' core diagnostic production
echo "Locale regression [$LOC]: $pass passed, $fail failed."
[ "$fail" = 0 ]
