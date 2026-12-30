#!/usr/bin/env bash
# Physical Mac acceptance ONLY. No production data or credentials. Run from delivered package root.
set -euo pipefail
umask 077
ROOT=$(cd "$(dirname "$0")/.." && pwd -P)
cd "$ROOT"
[ "$(uname -s)" = Darwin ] || { echo 'STOP: requires a physical Mac with native hdiutil/diskutil.'; exit 1; }
[ "$(id -u)" != 0 ] || { echo 'STOP: do not use sudo.'; exit 1; }
export PATH="/bin:$PATH" # native Bash and system /bin utilities; Homebrew PG/Node/OpenSSL remain on PATH
[ -z "${DATABASE_URL:-}${D404_TEST_DATABASE_URL:-}${TEST_DATABASE_URL:-}${D404_VAULT:-}${D404_VAULT_IMAGE:-}" ] || { echo 'STOP: open a clean Terminal without any production DB or vault variables.'; exit 1; }
for x in pg_ctl initdb postgres psql pg_dump pg_restore openssl node npm hdiutil diskutil shasum; do command -v "$x" >/dev/null || { echo "STOP: missing $x"; exit 1; }; done
source "$ROOT/scripts/calendar-pg-version.sh"
calendar_require_pg17 pg_ctl initdb postgres psql pg_dump pg_restore || { echo 'STOP: native PostgreSQL 17 server and client tools required.'; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" = 22 ] || { echo 'STOP: Node 22 required.'; exit 1; }
[ -f MAC_MANIFEST.sha256 ] && shasum -a 256 -c MAC_MANIFEST.sha256 || { echo 'STOP: package integrity not verified.'; exit 1; }
[ -d node_modules ] || { echo 'STOP: run npm ci first (see START_HERE.md).'; exit 1; }
for k in $(env | sed -n 's/^\(PG[A-Z0-9_]*\)=.*/\1/p'); do unset "$k"; done
unset ACK_ACCOUNTS ACK_MAINTENANCE ACK_EAST_TIME_PORTAL_ACCOUNTS D404_TLS_ROOT_CERT D404_STANDIN_PORT D404_CORE_PORT D404_TLS_PORT D404_CATALOG_REHEARSAL_PORT VERCEL
export NEXT_TELEMETRY_DISABLED=1 D404_REHEARSAL_HISTORICAL_DIR="$ROOT/historical" D404_ORIGINAL_UPGRADE_SCRIPT="$ROOT/historical/original-hosted-upgrade-calendar.sh"
E="$ROOT/mac-evidence-$(date +%Y%m%d-%H%M%S)"; mkdir "$E"
echo "Evidence directory: $E"
source "$ROOT/scripts/calendar-rehearsal-evidence.sh"
source "$ROOT/scripts/calendar-vault-stage-ledger.sh"
export D404_REQUIRE_VAULT_LEDGER=1 D404_MAC_EVIDENCE_DIR="$E/vault-artifacts"
trap 'calendar_evidence_finish "$?"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
calendar_evidence_init
calendar_vault_ledger_init "$D404_MAC_EVIDENCE_DIR"
# External commands are grouped in a fresh Bash process so errexit is not
# suppressed by the driver's pipeline status collection.
calendar_run_suite environment environment.log /bin/bash -e -c '
  date -u; sw_vers; /bin/bash --version; for x in sed awk grep find stat date shasum hdiutil diskutil; do command -v "$x"; done; for x in pg_ctl initdb postgres psql pg_dump pg_restore; do "$x" --version; done
  node --version; openssl version; cat CHECKPOINT.txt
'
echo 'STEP 0: PostgreSQL version-parser regression tests (output fixtures only)'
calendar_run_suite pg-version pg-version.log /bin/bash scripts/test-calendar-pg-version.sh
echo 'STEP 0b: Portable rehearsal and evidence regressions (fixtures only)'
calendar_run_suite compatibility compatibility.log /bin/bash -e -c '
  /bin/bash scripts/test-calendar-mac-compat.sh
  /bin/bash scripts/test-calendar-vault-stage-ledger.sh
' 
echo 'STEP 1: Native TLS (fictional certificates; loopback only)'
calendar_run_suite tls tls.log /bin/bash scripts/rehearse-calendar-tls.sh
echo 'STEP 2: Native real PostgreSQL transaction, encryption/archive and lock regressions'
calendar_run_suite core core.log /bin/bash scripts/rehearse-calendar-operational-core.sh
echo 'STEP 2b: Native C and non-C catalog canonicalization and mutation regressions'
calendar_run_suite catalog catalog.log /bin/bash scripts/rehearse-calendar-catalog-locales.sh
echo 'STEP 3: Genuine disposable encrypted disk-image operational rehearsal'
calendar_run_suite vault vault.log /bin/bash scripts/rehearse-hosted-upgrade-calendar.sh
# EXIT finalizer, including the failure path, writes ledger and hashes.
