#!/usr/bin/env bash
# Local rehearsal sandbox (Phase I). Runs a separate copy of Dungeon 404 on this computer with FICTIONAL data, its own
# embedded database under ./.rehearsal and a clock set to the instant you choose, so a teacher can practise CFU, Bell
# Work, onboarding and XP freely. It never touches the hosted site or database.
#   scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z      # 9:20 a.m. Indianapolis time on launch day
#   scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z reset # start again from fresh fictional data
#   scripts/rehearsal-sandbox.sh 2027-01-21T11:20:00Z reset calendar # the two calendars, with three weeks of teaching
# Open http://127.0.0.1:3098 and use the demo teacher / demo student cards. Ctrl-C stops it.
#   LAN=1 scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z  # also serve https://<this Mac's Wi-Fi address>:3443 to a
#     physical iPad on the same (home) network, with a throwaway self-signed certificate made in ./.rehearsal/tls.
#     The app still listens on 127.0.0.1 only; scripts/rehearsal-lan-https.mjs forwards to it. Fictional data only.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -n "${DATABASE_URL:-}" ] || [ -n "${VERCEL:-}" ]; then echo "Refusing: a hosted database is configured in this shell. Open a fresh terminal without DATABASE_URL." >&2; exit 1; fi
NOW="${1:-}"; [ -n "$NOW" ] || { echo "Usage: $0 <ISO instant, e.g. 2027-01-05T14:20:00Z> [reset]" >&2; exit 1; }
node -e 'if(!Number.isFinite(Date.parse(process.argv[1])))process.exit(1)' "$NOW" || { echo "Not an ISO instant: $NOW" >&2; exit 1; }
export LOCAL_PGLITE_DIR="$PWD/.rehearsal/pglite"
# "calendar": three weeks of invented teaching for the Academic Calendar and the Curriculum Pacing Calendar.
SEED_FILE=scripts/rehearsal-seed.ts
if [ "${3:-}" = "calendar" ]; then SEED_FILE=scripts/qa/seed-pacing-fixtures.ts; case "$NOW" in 2027-01-21T*) ;; *) echo "The calendar rehearsal needs a time on 2027-01-21, e.g. 2027-01-21T11:20:00Z" >&2; exit 1 ;; esac; fi
if [ "${2:-}" = "reset" ]; then rm -rf .rehearsal; fi
[ -d .next ] || NEXT_TELEMETRY_DISABLED=1 npm run build
if [ ! -d "$LOCAL_PGLITE_DIR" ]; then
  mkdir -p .rehearsal
  env -u DATABASE_URL -u VERCEL LOCAL_PGLITE_DIR="$LOCAL_PGLITE_DIR" FAKE_NOW="$NOW" DEMO_MODE=true QA_FIXTURE_LOCAL=1 node --import ./scripts/qa/clock-shift.mjs --experimental-strip-types "$SEED_FILE"
fi
echo "Rehearsal sandbox at http://127.0.0.1:3098 — clock starts at $NOW (fictional data only)."
if [ "${LAN:-}" = "1" ]; then
  IP="${LAN_IP:-$( (ipconfig getifaddr en0 || ipconfig getifaddr en1 || hostname -I | awk '{print $1}') 2>/dev/null | head -1)}"
  [ -n "$IP" ] || { echo "Could not find this computer's Wi-Fi address; set LAN_IP=…" >&2; exit 1; }
  mkdir -p .rehearsal/tls && chmod 700 .rehearsal/tls
  if [ ! -f .rehearsal/tls/cert.pem ] || ! grep -qx "$IP" .rehearsal/tls/ip 2>/dev/null; then
    openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=Dungeon 404 rehearsal sandbox" \
      -addext "subjectAltName=IP:$IP" -keyout .rehearsal/tls/key.pem -out .rehearsal/tls/cert.pem 2>/dev/null
    chmod 600 .rehearsal/tls/key.pem; echo "$IP" > .rehearsal/tls/ip
  fi
  env -u DATABASE_URL -u VERCEL SANDBOX_TLS_KEY=.rehearsal/tls/key.pem SANDBOX_TLS_CERT=.rehearsal/tls/cert.pem node scripts/rehearsal-lan-https.mjs &
  FRONT=$!; trap 'kill $FRONT 2>/dev/null || true' EXIT INT TERM
  sleep 1; kill -0 "$FRONT" 2>/dev/null || { echo "The HTTPS front door did not start (is port ${SANDBOX_HTTPS_PORT:-3443} in use?)." >&2; exit 1; }
  echo "iPad on the same Wi-Fi: open https://$IP:${SANDBOX_HTTPS_PORT:-3443} (Safari: Show Details → visit this website; the certificate is this sandbox's own)."
  env -u DATABASE_URL -u VERCEL LOCAL_PGLITE_DIR="$LOCAL_PGLITE_DIR" FAKE_NOW="$NOW" NODE_ENV=production DEMO_MODE=true NEXT_TELEMETRY_DISABLED=1 \
    node --import ./scripts/qa/clock-shift.mjs node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3098
  exit $?
fi
exec env -u DATABASE_URL -u VERCEL LOCAL_PGLITE_DIR="$LOCAL_PGLITE_DIR" FAKE_NOW="$NOW" NODE_ENV=production DEMO_MODE=true NEXT_TELEMETRY_DISABLED=1 \
  node --import ./scripts/qa/clock-shift.mjs node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3098
