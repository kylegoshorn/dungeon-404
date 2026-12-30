#!/usr/bin/env bash
# Only handles rehearsal-owned paths. Does not change frozen production helpers.
calendar_stop_test_cluster() {
  local pg="$1" status=0
  if [ ! -f "$pg/postmaster.pid" ]; then
    printf 'CLEANUP cluster=%s NO_PID_FILE\n' "$pg"; return 0
  fi
  if ! pg_ctl -D "$pg" -m fast -w stop; then
    printf 'CLEANUP cluster=%s STOP_FAILED\n' "$pg" >&2; return 1
  fi
  pg_ctl -D "$pg" status >/dev/null 2>&1 || status=$?
  if [ "$status" != 3 ] || [ -e "$pg/postmaster.pid" ]; then
    printf 'CLEANUP cluster=%s STOP_UNVERIFIED status=%s\n' "$pg" "$status" >&2; return 1
  fi
  printf 'CLEANUP cluster=%s STOPPED_VERIFIED\n' "$pg"
}
calendar_remove_test_directory() {
  local path="$1"
  case "$(dirname "$path")" in /tmp|/private/tmp) ;; *) echo 'CLEANUP refused unexpected parent' >&2; return 1;; esac
  case "$(basename "$path")" in d404-tls.*|d404-core.*|d404-calendar-upgrade.*|d404-compat.*) ;; *) echo 'CLEANUP refused unexpected path' >&2; return 1;; esac
  # Caller supplies the canonical unique directory from mktemp; refuse symlinks.
  [ -d "$path" ] && [ ! -L "$path" ] || { echo "CLEANUP invalid directory: $path" >&2; return 1; }
  if rm -rf "$path" && [ ! -e "$path" ]; then
    printf 'CLEANUP directory=%s REMOVED_VERIFIED\n' "$path"
  else
    printf 'CLEANUP directory=%s REMOVAL_FAILED\n' "$path" >&2; return 1
  fi
}
calendar_cluster_exit() {
  local rc="$1" temp="$2" pg="$3" clean=0
  trap - EXIT INT TERM
  set +e
  if calendar_stop_test_cluster "$pg"; then
    calendar_remove_test_directory "$temp" || clean=1
  else
    clean=1
  fi
  if [ "$clean" != 0 ]; then echo "STOP: cleanup unresolved; preserve $temp" >&2; fi
  printf 'CLEANUP result=%s suite_exit=%s\n' "$clean" "$rc"
  [ "$rc" = 0 ] && rc=$clean
  exit "$rc"
}
# Read actual hdiutil state; matching uses exact image path and mount field.
# If a partial attach cannot be classified, preserve the entire temp directory.
calendar_detach_test_image() {
  local img="$1" mnt="$2" info section after
  info=$(hdiutil info) || { echo "CLEANUP hdiutil info failed for $img" >&2; return 1; }
  section=$(printf '%s\n' "$info" | calendar_image_section "$img") || return 1
  if [ -n "$section" ]; then
    if ! printf '%s\n' "$section" | calendar_mount_field "$mnt"; then
      echo "CLEANUP attachment unresolved: $img (not at expected mount $mnt)" >&2; return 1
    fi
    if ! hdiutil detach "$mnt"; then
      echo "CLEANUP detach failed: $mnt" >&2; return 1
    fi
  fi
  after=$(hdiutil info) || { echo "CLEANUP unable to verify detach: $img" >&2; return 1; }
  section=$(printf '%s\n' "$after" | calendar_image_section "$img") || return 1
  if [ -n "$section" ] || printf '%s\n' "$after" | calendar_mount_field "$mnt"; then
    echo "CLEANUP mount/image still attached: $img / $mnt" >&2; return 1
  fi
  # Also detect a mounted filesystem not listed by hdiutil (e.g. unexpected mount).
  local mounts
  mounts=$(mount) || return 1
  if printf '%s\n' "$mounts" | awk -v m="$mnt" 'index($0," on " m " (") {found=1} END {exit found?0:1}'; then
    echo "CLEANUP unexpected filesystem still mounted: $mnt" >&2; return 1
  fi
  printf 'CLEANUP image=%s DETACHED_VERIFIED mount=%s\n' "$img" "$mnt"
}
