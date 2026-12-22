#!/usr/bin/env bash
# Local rehearsal sandbox (Phase I). Runs a separate copy of Dungeon 404 on this computer with FICTIONAL data, its own
# embedded database under ./.rehearsal and a clock set to the instant you choose, so a teacher can practise CFU, Bell
# Work, onboarding and XP freely. It never touches the hosted site or database.
#   scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z      # 9:20 a.m. Indianapolis time on launch day
#   scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z reset # start again from fresh fictional data
# Open http://127.0.0.1:3098 and use the demo teacher / demo student cards. Ctrl-C stops it.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -n "${DATABASE_URL:-}" ] || [ -n "${VERCEL:-}" ]; then echo "Refusing: a hosted database is configured in this shell. Open a fresh terminal without DATABASE_URL." >&2; exit 1; fi
NOW="${1:-}"; [ -n "$NOW" ] || { echo "Usage: $0 <ISO instant, e.g. 2027-01-05T14:20:00Z> [reset]" >&2; exit 1; }
node -e 'if(!Number.isFinite(Date.parse(process.argv[1])))process.exit(1)' "$NOW" || { echo "Not an ISO instant: $NOW" >&2; exit 1; }
export LOCAL_PGLITE_DIR="$PWD/.rehearsal/pglite"
if [ "${2:-}" = "reset" ]; then rm -rf .rehearsal; fi
[ -d .next ] || NEXT_TELEMETRY_DISABLED=1 npm run build
if [ ! -d "$LOCAL_PGLITE_DIR" ]; then
  mkdir -p .rehearsal
  env -u DATABASE_URL -u VERCEL LOCAL_PGLITE_DIR="$LOCAL_PGLITE_DIR" FAKE_NOW="$NOW" DEMO_MODE=true node --import ./scripts/qa/clock-shift.mjs --experimental-strip-types scripts/rehearsal-seed.ts
fi
echo "Rehearsal sandbox at http://127.0.0.1:3098 — clock starts at $NOW (fictional data only)."
exec env -u DATABASE_URL -u VERCEL LOCAL_PGLITE_DIR="$LOCAL_PGLITE_DIR" FAKE_NOW="$NOW" NODE_ENV=production DEMO_MODE=true NEXT_TELEMETRY_DISABLED=1 \
  node --import ./scripts/qa/clock-shift.mjs node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3098
