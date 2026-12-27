#!/usr/bin/env bash
# Rehearses the integration plan in a throwaway clone: every group as a commit of its own, the artwork tests after each, then every commit taken back again.
# The project itself is not changed, nothing is pushed. Usage: PY=<python with Pillow and numpy> bash scripts/premium/integration-rehearsal.sh <new folder outside the project>
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd); TO=${1:?a new folder outside the project}; PY=${PY:-python3}; [ -e "$TO" ] && { echo "That folder exists already."; exit 1; }
case "$(realpath -m "$TO")/" in "$ROOT"/*) echo "The folder has to be outside the project."; exit 1;; esac; [ -z "${DATABASE_URL:-}${VERCEL:-}" ] || { echo "A hosted database is configured in this shell."; exit 1; }
git clone -q --no-hardlinks "$ROOT" "$TO"; cd "$TO"; git remote remove origin; git checkout -q -b rehearsal; git config user.name Rehearsal; git config user.email rehearsal@example.invalid; cp -al "$ROOT/node_modules" . 2>/dev/null || cp -a "$ROOT/node_modules" .
base=$(git rev-parse HEAD^{tree}); start=$(git rev-parse HEAD); echo "start $(git rev-parse --short HEAD)"
apply(){ case $1 in A|C) $PY scripts/premium/integrate-collectibles.py "$1" --write | tail -1;; B) $PY scripts/premium/equip-import.py integrate $($PY -c "import json,re;print(*[n for n,e in json.load(open('art-production/status.json')).items() if e['status']=='approved' and re.match(r'race-[a-z]+-(boy|girl)__item-',n)])") | tail -1;; esac; git add -A public src art-production; git commit -qm "Artwork step $1"; }
check(){ # nothing but pictures, the two picture lists and the notes of the importer; ids, rarities, prices, loot, ownership and the database files stay as they are
 other=$(git diff --name-only "$start" HEAD | grep -vE '^(public/art/(crawl|equipped)/.*\.webp|src/lib/art/thumbs\.ts|src/lib/art/stage/equipped-list\.ts|art-production/status\.json)$' || true); [ -z "$other" ] || { echo "UNEXPECTED: $other"; exit 1; }
 $PY - <<'P'
import hashlib,json,subprocess
P={p['path']:p for p in json.load(open('art-production/integration-plan.json'))['files']}; ch=[f for f in subprocess.run(['git','diff','--name-only','HEAD~1','HEAD'],capture_output=True,text=True).stdout.split('\n') if f.startswith('public/')]
bad=[f for f in ch if f not in P or hashlib.sha256(open(f,'rb').read()).hexdigest()!=P[f]['after']]; print(f'  {len(ch)} pictures changed, all exactly as in the plan' if not bad else f'  NOT AS PLANNED: {bad[:5]}'); raise SystemExit(bool(bad))
P
 git worktree add -q --detach "$TO-after-$1" HEAD; ln -s "$TO/node_modules" "$TO-after-$1/node_modules"; }   # the tests of every step run side by side in their own folder
tests(){ cd "$TO-after-$1"; node --experimental-strip-types --no-warnings --test tests/art-importer.test.ts tests/art-production.test.ts tests/premium-collections.test.ts > "$TO-after-$1.log" 2>&1 || true; }
for g in ${ORDER:-C A B}; do echo "step $g: $(apply $g)"; check $g; done; all=$(git rev-parse HEAD^{tree}); for g in A B C; do tests $g & done; npx tsc --noEmit -p . && echo "TypeScript with all steps: 0 errors"; wait
bad=0; for g in ${ORDER:-C A B}; do echo "artwork tests after step $g: $(grep -E '^(# |ℹ )(tests|pass|fail|skipped)' "$TO-after-$g.log" | tr -d '#ℹ' | tr '\n' ' ')"; grep -E '^(not ok|✖)' "$TO-after-$g.log" && bad=1 || true; done
# each step alone can be taken back while the others stay
for g in A B C; do c=$(git log --format=%H --grep="^Artwork step $g$" -1); git revert --no-edit "$c" >/dev/null; echo "step $g taken back alone: $(git diff --name-only HEAD~1 HEAD | wc -l) files"; git reset -q --hard HEAD~1; done
for c in $(git log --format=%H "$start"..HEAD); do git revert --no-edit "$c" >/dev/null; done; [ "$(git rev-parse HEAD^{tree})" = "$base" ] && echo "all steps taken back: the project is exactly as before ($base)" || { echo "NOT the same as before"; exit 1; }
echo "tree with all steps: $all"
exit $bad
