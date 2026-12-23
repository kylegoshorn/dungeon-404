# Dungeon 404 · shared by the rehearsals: a REAL mounted volume as the backup vault, never an ordinary folder.
#   - macOS: creates and attaches a small AES-256 encrypted disk image; the real diskutil/hdiutil report on it.
#   - Linux (CI, containers): the caller mounts a volume (for example tmpfs) and passes it as D404_REHEARSAL_VAULT_MOUNT.
#     The mount and its device are real; only macOS's encryption report (uname/diskutil/hdiutil) is emulated, and
#     FAKE_ENCRYPTED / FAKE_ATTACHED change what the stand-ins report so refusals can be rehearsed.
# Expects T (a private temporary folder). Sets VAULT, MACIMG, D404_VAULT, D404_VAULT_IMAGE; provides vault_teardown.
MACIMG=""
if [ "$(uname -s)" = Darwin ]; then
  VAULT="/tmp/d404v.$$/D404-Backups"; mkdir -p "$(dirname "$VAULT")"
  export D404_VAULT_IMAGE="$T/D404-Backups.dmg"
  openssl rand -hex 24 > "$T/imgpass"
  tr -d '\n' < "$T/imgpass" | hdiutil create -quiet -size 64m -fs APFS -volname D404-Backups -encryption AES-256 -stdinpass "$D404_VAULT_IMAGE"
  tr -d '\n' < "$T/imgpass" | hdiutil attach -quiet -stdinpass -nobrowse -mountpoint "$VAULT" "$D404_VAULT_IMAGE"
  MACIMG=1
else
  VAULT=${D404_REHEARSAL_VAULT_MOUNT:?On Linux, mount a small volume (for example tmpfs) owned by this user and pass it as D404_REHEARSAL_VAULT_MOUNT}
  [ -d "$VAULT" ] && [ -w "$VAULT" ] || { echo "$VAULT must be a writable mounted volume."; exit 1; }
  [ -z "$(ls -A "$VAULT")" ] || { echo "$VAULT must be empty."; exit 1; }
  export D404_VAULT_IMAGE="$T/D404-Backups.dmg"; : > "$D404_VAULT_IMAGE"
  # Stand-ins for the macOS tools, reporting what the encrypted image reports on a Mac. FAKE_* change the report.
  mkdir "$T/shim"
  printf '#!/bin/sh\n[ "$1" = -s ] && { echo Darwin; exit 0; }\nfor u in /usr/bin/uname /bin/uname; do [ -x \"$u\" ] && exec \"$u\" \"$@\"; done; exit 1\n' > "$T/shim/uname"
  cat > "$T/shim/diskutil" <<SH
#!/bin/sh
[ "\$1" = info ] && [ "\$2" = "$VAULT" ] || exit 1
printf '   Volume Name:               D404-Backups\n   Mount Point:               %s\n   File System Personality:   APFS\n   FileVault:                 %s\n' "$VAULT" "\${FAKE_ENCRYPTED:-Yes}"
SH
  cat > "$T/shim/hdiutil" <<SH
#!/bin/sh
[ "\$1" = info ] || exit 1
[ "\${FAKE_ATTACHED:-1}" = 1 ] || exit 0
printf '================================================\nimage-path      : %s\nimage-alias     : %s\n/dev/disk5          \tGUID_partition_scheme          \t\n/dev/disk5s1        \t41504653-0000-11AA-AA11-0030654\t%s\n' "$D404_VAULT_IMAGE" "$D404_VAULT_IMAGE" "$VAULT"
SH
  chmod +x "$T/shim/"*
  export PATH="$T/shim:$PATH"
fi
export D404_VAULT="$VAULT"
vault_teardown() {
  for d in "$VAULT"/.work-*/pg; do [ -f "$d/postmaster.pid" ] && pg_ctl -D "$d" -m immediate -w stop >/dev/null 2>&1 || true; done
  if [ -n "$MACIMG" ]; then hdiutil detach -quiet -force "$VAULT" 2>/dev/null || true; rm -rf "$(dirname "$VAULT")"; else find "$VAULT" -mindepth 1 -delete 2>/dev/null || true; fi
}
