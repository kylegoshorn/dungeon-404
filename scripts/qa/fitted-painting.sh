#!/usr/bin/env bash
# Puts one integrated painting on and takes it off again in a real browser. Local, fictional data, own temporary database.
#   npm run build && bash scripts/qa/fitted-painting.sh race-human-boy__item-viking-helmet-of-indoor-voice
# Another screen: QA_VIEWPORT=portrait|landscape|desktop. Pictures: qa-artifacts/fitted/<name>/ (not in Git).
set -euo pipefail
cd "$(dirname "$0")/../.."
JOB=${1:-}; [[ "$JOB" =~ ^race-[a-z]+-(boy|girl)__item-[a-z0-9-]+$ ]] || { echo "Usage: $0 <character>__<item>" >&2; exit 1; }
if [ -n "${DATABASE_URL:-}" ] || [ -n "${VERCEL:-}" ]; then echo "Refusing: a hosted database is configured in this shell." >&2; exit 1; fi
[ -d .next ] || { echo "Run npm run build first." >&2; exit 1; }
node -e 'const [p,i]=process.argv[1].split("__"),l=JSON.parse(require("fs").readFileSync("src/lib/art/stage/equipped-list.ts","utf8").split("EquippedArt = ")[1]);if(!l[p]?.items?.[i]){console.error(process.argv[1]+" is not in the game yet. Integrate it first: docs/art-production/FIRST_PAINTING.md");process.exit(1)}' "$JOB"
[ src/lib/art/stage/equipped-list.ts -ot .next/BUILD_ID ] || { echo "The build is older than the painting. Run npm run build first." >&2; exit 1; }
T=$(mktemp -d); P=; trap '[ -z "$P" ] || kill "$P" 2>/dev/null || true; wait 2>/dev/null || true; rm -rf "$T"' EXIT
# A folder of its own that points to this project, so local data (.data) is neither used nor changed.
ROOT=$PWD; mkdir "$T/run" "$T/run/qa-artifacts" "$ROOT/qa-artifacts" 2>/dev/null || true
for f in $(ls -A); do case $f in .data|.git|.rehearsal|qa-artifacts|review-package) ;; *) ln -s "$ROOT/$f" "$T/run/$f" ;; esac; done
cd "$T/run"; unset LOCAL_PGLITE_DIR; export NEXT_TELEMETRY_DISABLED=1 DEMO_MODE=true
RACE=${JOB%%__*}; LOOK=${RACE##*-}; RACE=${RACE%-*}
export QA_FIXTURE_LOCAL=1 QA_PREMIUM=default QA_RACE="$RACE" QA_LOOK="$LOOK" QA_JOB="$JOB"
echo "Preparing fictional students…"
for f in seed-morning-fixtures seed-teach-live seed-rpg seed-premium; do node --no-warnings --experimental-strip-types "scripts/qa/$f.ts" >"$T/seed.log" 2>&1 || { grep -m 3 -E "Error|error" "$T/seed.log" >&2; exit 1; }; done
if curl -fsS -m 2 --noproxy '*' http://127.0.0.1:3097/ >/dev/null 2>&1; then echo "Port 3097 is in use. Stop the other local copy first." >&2; exit 1; fi
NODE_ENV=production node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3097 >"$T/server.log" 2>&1 & P=$!
for _ in $(seq 60); do curl -fsS -m 20 --noproxy '*' http://127.0.0.1:3097/ >/dev/null 2>&1 && break; sleep 1; done
RC=0; QA_ENGINE=chromium node scripts/qa/fitted-painting-browser.mjs || RC=$?
if [ -d qa-artifacts/fitted ]; then cp -R qa-artifacts/fitted "$ROOT/qa-artifacts/"; fi
exit $RC
