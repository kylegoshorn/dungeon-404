#!/usr/bin/env bash
# Dungeon 404 · restore gate (READ ONLY: reads files in the vault, touches no database).
# Run it BEFORE any restore onto a hosted database (docs/BACKUP_AND_RECOVERY.md §5). It never moves, changes or
# deletes anything: the pre-conversion quarantine stays as it is until its separately approved disposal.
# It refuses any backup taken before the production conversion, which still holds the mistaken entry.
#   bash scripts/d404-restore-gate.sh /Volumes/D404-Backups/<chosen>.dump.enc
set -euo pipefail
F=${1:-}; VAULT=${D404_VAULT:-/Volumes/D404-Backups}
no() { echo "REFUSED: $1" >&2; echo "Do not restore this backup onto any hosted database." >&2; exit 1; }
[ -n "$F" ] && [ -f "$F" ] || no "name an existing .dump.enc file."
case "$F" in *.dump.enc) ;; *) no "not a .dump.enc backup.";; esac
case "$F" in *pre-conversion-quarantine*) no "it is in pre-conversion-quarantine/ (taken before the production conversion).";; esac
FP="${F%.dump.enc}.fp"; RC="${F%.dump.enc}.verified.json"
[ -f "$FP" ] && [ -f "$RC" ] || no "its .fp or .verified.json file is missing."
grep -q '^marker:settings ' "$FP" || no "its fingerprint has no production-marker line."
grep -q '^marker:settings none' "$FP" && no "it was taken before the production conversion (no production marker)."
V=$(sed -n 's/.*"verified_at": "\(.*\)".*/\1/p' "$RC")
[ -n "$V" ] || no "its receipt has no verified_at time."
for r in "$VAULT"/deletions/*.json; do
  [ -e "$r" ] || continue
  D=$(sed -n 's/.*"deletedAt": "\(.*\)".*/\1/p' "$r")
  if [ -n "$D" ] && [[ "$V" < "$D" ]]; then no "it was made at $V, before the deletion recorded at $D ($(basename "$r"))."; fi
done
echo "RESTORE GATE PASSED: $(basename "$F") was taken after the production conversion and after every recorded deletion."
echo "A restore still needs approval. Afterwards run: npm run -s students:retention -- ledger-check   (must report 0)"
