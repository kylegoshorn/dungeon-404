#!/usr/bin/env bash
# Read-only follow-up for exactly the path recorded in the uploaded V1.2 logs.
# No detach, stop, delete, mount, unlock, or production access.
set -euo pipefail
[ "$(uname -s)" = Darwin ] || { echo 'STOP: check must run on the physical Mac'; exit 1; }
[ "$(command -v hdiutil)" = /usr/bin/hdiutil ] || exit 1
T=/private/tmp/d404-calendar-upgrade.kPAhCz
IMG="$T/disposable-calendar-vault.dmg"
MNT="$T/mount"
PLAIN="$T/plain-mount"
printf 'Read-only verification of V1.2 path: %s\n' "$T"
residue=0
if [ -e "$T" ] || [ -L "$T" ]; then echo 'DIRECTORY PRESENT — preserve for review'; residue=1; else echo 'DIRECTORY ABSENT'; fi
INFO=$(hdiutil info) || { echo 'UNKNOWN: hdiutil info failed'; exit 1; }
# Print only matching image sections (including the disposable plain image).
if printf '%s\n' "$INFO" | awk -v img="$IMG" -v plain="$T/unencrypted.dmg" '
  /^=+[[:space:]]*$/ {active=0; next}
  /^image-path[[:space:]]*:/ {v=$0; sub(/^image-path[[:space:]]*:[[:space:]]*/, "", v); active=(v==img || v==plain); if(active) found=1}
  active {print}
  END {if(!found) print "NO MATCHING DISPOSABLE IMAGE ATTACHMENT"; exit found?3:0}
' ; then :; else residue=1; fi
MOUNTS=$(mount) || { echo 'UNKNOWN: mount query failed'; exit 1; }
if printf '%s\n' "$MOUNTS" | awk -v a="$MNT" -v b="$PLAIN" '
  index($0," on " a " (") || index($0," on " b " (") {found=1;print}
  END {if(!found) print "NO MATCHING DISPOSABLE FILESYSTEM MOUNT"; exit found?3:0}
' ; then :; else residue=1; fi
pg="$T/cluster"
if [ -d "$pg" ] && [ ! -L "$T" ] && [ ! -L "$pg" ]; then
  status=0; pg_ctl -D "$pg" status || status=$?
  printf 'Read-only pg_ctl status for %s: exit %s (3 means stopped; other failures unknown)\n' "$pg" "$status"
fi
echo 'Current residue only; does not prove what happened at the historical cleanup.'
if [ "$residue" != 0 ]; then echo 'STOP: residue or state not established; send output to reviewer.' >&2; exit 1; fi
echo 'No matching current directory/image/mount residue observed.' 
