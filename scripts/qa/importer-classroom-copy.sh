#!/usr/bin/env bash
# Tries steps C and A on a throwaway copy of the frozen classroom release, never on the release itself. Nothing is pushed, no database is opened.
# The copy keeps both steps afterwards, so that the classroom tests can run in it. Usage: PY=<python with Pillow> bash scripts/qa/importer-classroom-copy.sh <new folder outside the project> [<release commit>]
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd); TO=${1:?a new folder outside the project}; PY=${PY:-python3}; REL=${2:-afcb4cb5ff0452150713435bc4cc258a86dcef60}; export PYTHONDONTWRITEBYTECODE=1
[ -e "$TO" ] && { echo "That folder exists already."; exit 1; }; case "$(realpath -m "$TO")/" in "$ROOT"/*) echo "The folder has to be outside the project."; exit 1;; esac; [ -z "${DATABASE_URL:-}${VERCEL:-}" ] || { echo "A hosted database is configured in this shell."; exit 1; }
git clone -q --no-hardlinks "$ROOT" "$TO"; HEAD_ART=$(git -C "$ROOT" rev-parse HEAD); cd "$TO"; git remote remove origin; git checkout -q -b classroom-copy "$REL"; git config user.name Rehearsal; git config user.email rehearsal@example.invalid; cp -al "$ROOT/node_modules" . 2>/dev/null || cp -a "$ROOT/node_modules" .
echo "classroom release $(git rev-parse HEAD), importer and records of $HEAD_ART"
git checkout -q "$HEAD_ART" -- scripts/premium/integrate-collectibles.py art-production/{integration-plan,audit,decisions,inventory}.json art-production/proposals; git commit -qm "Importer, plan and approved pictures (outside the website)"; start=$(git rev-parse HEAD)
echo "website files changed by bringing the importer here: $(git diff --name-only "$REL" HEAD -- src public db package.json package-lock.json next.config.ts | wc -l)"
for g in C A; do $PY scripts/premium/integrate-collectibles.py $g | tail -1; [ -z "$(git status --porcelain)" ] || { echo "The look alone changed something."; exit 1; }
 echo "step $g: $($PY scripts/premium/integrate-collectibles.py $g --write | tail -1)"; echo "  once more: $($PY scripts/premium/integrate-collectibles.py $g --write 2>&1 | tail -1)"; git add -A; git commit -qm "Artwork step $g"
 $PY - "$g" <<'P'
import hashlib,json,subprocess,sys
want={p['path']:p['after'] for p in json.load(open('art-production/integration-plan.json'))['files'] if p['group']==sys.argv[1]}; ch=set(subprocess.run(['git','diff','--name-only','HEAD~1','HEAD'],capture_output=True,text=True).stdout.split('\n')[:-1])
ok=ch==set(want) and all(hashlib.sha256(open(f,'rb').read()).hexdigest()==h for f,h in want.items()); print(f'  {len(ch)} files changed, '+('exactly the files and checksums of the plan' if ok else 'NOT AS PLANNED')); raise SystemExit(not ok)
P
done
echo "program files changed by both steps: $(git diff --name-only "$start" HEAD -- src db scripts tests package.json package-lock.json next.config.ts | tr '\n' ' ')"
git worktree add -q --detach "$TO-back" HEAD; cd "$TO-back"; git -c core.hooksPath=/dev/null revert --no-edit HEAD HEAD~1 >/dev/null; [ "$(git rev-parse HEAD^{tree})" = "$(git rev-parse "$start^{tree}")" ] && echo "both steps taken back: exactly as before" || { echo "NOT the same as before"; exit 1; }
cd "$TO"; git worktree remove --force "$TO-back"; for f in $(git diff --name-only "$REL" "$start"); do case $f in art-production/*|scripts/premium/*) ;; *) echo "UNEXPECTED: $f"; exit 1;; esac; done; echo "ready for the classroom tests: $TO"
