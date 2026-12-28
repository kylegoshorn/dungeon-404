#!/usr/bin/env bash
# Builds a sanitized independent-review ZIP. Defaults reproduce the classroom experience sprint package;
# the premium art branch uses: SPRINT=premium-art-collections BASE=96b1a1a DOCS=docs/premium-collections BRANCH=feature/premium-art-and-collections
# the artwork pipeline branch uses: SPRINT=art-production BASE=7319cb1 DOCS=docs/art-production BRANCH=feature/art-production-and-launch-polish \
#   EXTRA="tools art-production docs/launch docs/premium-collections docs/premium-experience/LAUNCH_RUNBOOK_MAC.md docs/classroom-experience/FIRST_DAY_ENROLLMENT.md"
# the final classroom and RPG branch uses: SPRINT=final-classroom-rpg BASE=b6bdb15 DOCS=docs/final-classroom-rpg BRANCH=feature/final-classroom-rpg-experience
# the classroom acceptance branch uses: SPRINT=classroom-acceptance BASE=b8ba79e DOCS=docs/classroom-acceptance BRANCH=feature/classroom-acceptance-polish
# the premium sprint uses: SPRINT=premium-experience BASE=2471c04 DOCS=docs/premium-experience BRANCH=feature/premium-unified-experience
# Contents come only from committed files at HEAD (git archive), so nothing untracked (.env*, .data, .rehearsal,
# qa-artifacts, local databases) can be included. Optional evidence (test logs, browser summaries) is copied from
# EVIDENCE_DIR and scanned like everything else. The script refuses to finish if a scan finds a credential pattern,
# a real email address, an env file or a database file.
#
#   bash scripts/build-review-package.sh [output-dir]      (default: ./review-package, git-ignored)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
BASE=${BASE:-ab6e745}
SPRINT=${SPRINT:-classroom-experience}
DOCS=${DOCS:-docs/classroom-experience}
BRANCH=${BRANCH:-feature/classroom-experience-launch}
OUT=${1:-review-package}
SHA=$(git rev-parse --short=12 HEAD)
NAME=dungeon-404-$SPRINT-review-$SHA
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
PKG=$WORK/$NAME
mkdir -p "$PKG/evidence" "$OUT"

if ! git diff --quiet HEAD -- src db tests scripts docs HANDOFF.md package.json; then
  echo "Refusing: uncommitted changes. The package must match a commit." >&2; exit 1
fi

# 1. Source at HEAD (tracked files only).
git archive --format=tar HEAD -- src db tests scripts docs/classroom-experience $([ "$DOCS" != docs/classroom-experience ] && echo "$DOCS docs/BACKUP_AND_RECOVERY.md docs/HOSTED_UPGRADE_RUNBOOK.md") ${EXTRA:-} HANDOFF.md package.json package-lock.json \
  tsconfig.json next.config.ts .github/workflows .gitignore | tar -x -C "$PKG"

# 2. The sprint's change set as one reviewable patch (binary art excluded), plus the commit list.
git log --format='%h %ad %s' --date=short "$BASE"..HEAD > "$PKG/COMMITS.txt"
git diff --stat "$BASE"..HEAD > "$PKG/CHANGES.stat.txt"
git diff "$BASE"..HEAD -- . ':(exclude)public' ':(exclude)package-lock.json' ':(exclude)*.png' ':(exclude)*.jpg' > "$PKG/CHANGES.patch"

# A second review: SINCE=<rejected checkpoint> adds only what changed after it.
if [ -n "${SINCE:-}" ]; then git diff "$SINCE"..HEAD -- . ':(exclude)*.png' ':(exclude)*.jpg' > "$PKG/CORRECTIONS.patch"; git diff --stat "$SINCE"..HEAD > "$PKG/CORRECTIONS.stat.txt"; fi

# 3. Optional evidence.
if [ -n "${EVIDENCE_DIR:-}" ] && [ -d "$EVIDENCE_DIR" ]; then cp -R "$EVIDENCE_DIR"/. "$PKG/evidence/"; fi

# 4. Review brief at the top level.
if [ -f "$DOCS/README_FOR_REVIEWER.md" ]; then sed -E "s|\]\(([A-Z_]+[.]md)|](${DOCS}/\1|g" "$DOCS/README_FOR_REVIEWER.md" > "$PKG/README_FOR_REVIEWER.md"
else cp "$DOCS/GEMINI_REVIEW_PACKAGE.md" "$PKG/README_FOR_REVIEWER.md"; fi
printf 'commit %s\nbranch '"$BRANCH"'\nbase %s\nbuilt %s\n' "$(git rev-parse HEAD)" \
  "$(git rev-parse "$BASE")" "$(date -u +%FT%TZ)" > "$PKG/PACKAGE_INFO.txt"

# 5. Sanitization scans (fail closed).
fail=0
if find "$PKG" \( -name '.env*' -o -name '*.sqlite' -o -name '*.db' -o -name '*.dump' -o -name '*.pgdata' -o -path '*/.data/*' \
     -o -path '*/.rehearsal/*' \) | grep -q .; then echo "Refusing: env or database file found" >&2; fail=1; fi
# Patterns are assembled from fragments so this script's own source never matches them.
PAT_DB='postgres(ql)?:''//[^\s'"'"'"<>]*:[^@\s'"'"'"<>$]{6,}@(?!127\.0\.0\.1|localhost|/)'
PAT_KEYS='sk''_live_|eyJhbG''ciOi[A-Za-z0-9_-]{20,}\.|SERVICE_ROLE''_KEY\s*=\s*\S{12,}|-----BEGIN [A-Z ]*PRIV''ATE KEY|gh''p_[A-Za-z0-9]{20,}|github''_pat_'
if grep -rIlP "$PAT_DB|$PAT_KEYS" "$PKG"; then echo "Refusing: credential pattern found" >&2; fail=1; fi
if grep -rIhoP "[A-Za-z0-9._%+-]+@(gmail|yahoo|outlook|hotmail|icloud)\.com" "$PKG" | grep -vE '^(teacher|someone|student|test|example)@' | grep -q .; then
  echo "Refusing: personal email address found" >&2; fail=1; fi
[ $fail = 0 ] || exit 1

# 6. A checksum for every file in the package.
( cd "$PKG" && find . -type f ! -name SHA256SUMS -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > SHA256SUMS )

( cd "$WORK" && zip -qr -X "$NAME.zip" "$NAME" )
mv "$WORK/$NAME.zip" "$OUT/"
( cd "$OUT" && sha256sum "$NAME.zip" | tee "$NAME.zip.sha256" )
echo "Files: $(cd "$WORK" && find "$NAME" -type f | wc -l)  Size: $(du -h "$OUT/$NAME.zip" | cut -f1)"
