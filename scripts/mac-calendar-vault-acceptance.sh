#!/usr/bin/env bash
# Physical Mac acceptance ONLY. No production data or credentials. Run from delivered package root.
set -euo pipefail
umask 077
ROOT=$(cd "$(dirname "$0")/.." && pwd -P)
cd "$ROOT"
[ "$(uname -s)" = Darwin ] || { echo 'STOP: requires a physical Mac with native hdiutil/diskutil.'; exit 1; }
[ "$(id -u)" != 0 ] || { echo 'STOP: do not use sudo.'; exit 1; }
[ -z "${DATABASE_URL:-}${D404_TEST_DATABASE_URL:-}${TEST_DATABASE_URL:-}${D404_VAULT:-}${D404_VAULT_IMAGE:-}" ] || { echo 'STOP: open a clean Terminal without any production DB or vault variables.'; exit 1; }
for x in pg_ctl initdb postgres psql pg_dump pg_restore openssl node npm hdiutil diskutil shasum; do command -v "$x" >/dev/null || { echo "STOP: missing $x"; exit 1; }; done
[ "$(postgres --version | awk '{print $NF}' | cut -d. -f1)" = 17 ] && [ "$(pg_dump --version | awk '{print $NF}' | cut -d. -f1)" = 17 ] || { echo 'STOP: native PostgreSQL 17 server and client tools required.'; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" = 22 ] || { echo 'STOP: Node 22 required.'; exit 1; }
[ -f MAC_MANIFEST.sha256 ] && shasum -a 256 -c MAC_MANIFEST.sha256 || { echo 'STOP: package integrity not verified.'; exit 1; }
[ -d node_modules ] || { echo 'STOP: run npm ci first (see START_HERE.md).'; exit 1; }
for k in $(env | sed -n 's/^\(PG[A-Z0-9_]*\)=.*/\1/p'); do unset "$k"; done
unset ACK_ACCOUNTS ACK_MAINTENANCE ACK_EAST_TIME_PORTAL_ACCOUNTS D404_TLS_ROOT_CERT D404_STANDIN_PORT D404_CORE_PORT D404_TLS_PORT VERCEL
export NEXT_TELEMETRY_DISABLED=1 D404_REHEARSAL_HISTORICAL_DIR="$ROOT/historical" D404_ORIGINAL_UPGRADE_SCRIPT="$ROOT/historical/original-hosted-upgrade-calendar.sh"
E="$ROOT/mac-evidence-$(date +%Y%m%d-%H%M%S)"; mkdir "$E"
echo "Evidence directory: $E"
{ date -u; sw_vers; postgres --version; pg_dump --version; node --version; openssl version; cat CHECKPOINT.txt; } | tee "$E/environment.log"
echo 'STEP 1: Native TLS (fictional certificates; loopback only)'
bash scripts/rehearse-calendar-tls.sh 2>&1 | tee "$E/tls.log"
echo 'STEP 2: Native real PostgreSQL transaction, encryption/archive and lock regressions'
bash scripts/rehearse-calendar-operational-core.sh 2>&1 | tee "$E/core.log"
echo 'STEP 3: Genuine disposable encrypted disk-image operational rehearsal'
export D404_MAC_EVIDENCE_DIR="$E/vault-artifacts"
bash scripts/rehearse-hosted-upgrade-calendar.sh 2>&1 | tee "$E/vault.log"
(cd "$E"; find . -type f ! -name LOG_SHA256SUMS.txt -print | LC_ALL=C sort | while IFS= read -r f; do shasum -a 256 "$f"; done > LOG_SHA256SUMS.txt)
echo "MAC REHEARSAL SCRIPT COMPLETED. Evidence: $E"
echo 'STOP here. Send the evidence to the independent reviewer. This does not authorize production.'
