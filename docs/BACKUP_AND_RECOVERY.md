# Backup and recovery (free, on the teacher's Mac)

**Cost: $0.** This guide uses only tools that are already free on the Mac:
- PostgreSQL 17 client tools (`pg_dump`, `pg_restore`, `psql`);
- `openssl`, which comes with macOS;
- `shasum`;
- an encrypted disk image created with Disk Utility.

It needs no paid backup service and no extra account.

**Why this matters:** the Supabase Free plan **takes no backups at all**. Daily backups start at Pro. Supabase's own documentation tells free projects to "regularly export their data … and maintain off-site backups".

**Your `pg_dump` files are therefore the only backups.**

**The helper: `scripts/d404-backup.sh`** (final launch review). One command makes, encrypts and verifies a backup:

```bash
bash scripts/d404-backup.sh backup weekly
```

Its safeguards:

| Requirement | How the helper meets it |
|---|---|
| **Stop on any unexpected error** | It runs under `set -Eeuo pipefail` with an error trap. On any failure it prints `STOP: …`, deletes everything the run made and exits non-zero. `pg_restore` runs with `--exit-on-error`. There is no "warnings are expected" step any more. |
| **Verify contents, not row counts** | For every table it compares the row count **and** an MD5 checksum of every row's full text, sorted. It also compares the production marker. Settings are fixed (UTC, ISO dates, float digits) so both sides print rows identically. A table with the same row count but one changed value is detected and named (rehearsed). |
| **Consistent snapshot** | Production is fingerprinted, read-only, **before and after** the dump. If anything changed in between, it stops and asks you to run it again outside class time. |
| **Decrypted files stay encrypted at rest** | The work folder, the decrypted dump and the throwaway database are all created **inside the encrypted disk image**, never in `/tmp`. |
| **The vault really is the encrypted image** (final release corrections) | `/Volumes/D404-Backups` must be a mounted volume on a different device from its parent folder, not a symbolic link, reported by `diskutil` as encrypted and mounted at that path, and attached by `hdiutil` from `~/Documents/D404-Backups.dmg` (`D404_VAULT_IMAGE` to change it). A folder that merely has the expected name is refused. There is no non-Mac bypass. Check it any time with `bash scripts/d404-backup.sh vault-check`. |
| **The receipt vouches only for one database state** | `.verified.json` records the database, the number of migrations and the SHA-256 of the migration history, the production marker and the image name, and the history must not change during the backup. `bash scripts/d404-backup.sh fingerprint` prints a read-only hash of the live database's contents that equals the hash of the backup's `.fp` while nothing has changed. `scripts/hosted-upgrade-launch.sh` uses both before it will migrate. |
| **No accidental connection to production while verifying** | The throwaway PostgreSQL is a private cluster created inside the image. It has **no network port** (`listen_addresses=''`) and only a Unix socket in the image. Every local command runs with `DATABASE_URL` and all `PG*` variables removed, and checks that it is connected to the throwaway data directory. Production is only ever opened read-only. |
| **Secure cleanup** | On success or failure it stops the throwaway server and deletes the work folder. Only the four kept files remain: `.dump.enc`, `.sha256`, `.fp` (per-table fingerprint, no student data) and `.verified.json` (receipt). `cleanup` removes leftovers of an interrupted run. |
| **Refusals** | It refuses: no mounted, encrypted image from the expected file, a passphrase file that is not `chmod 600`, an unknown label, a missing `DATABASE_URL`, the OASIS database, a `pg_dump` older than the server, and an `openssl` without `-pbkdf2`. |

**Rehearsed with fictional data only:** `scripts/rehearse-backup.sh` on local PostgreSQL 17.
- It covers every refusal, a verified backup, a same-row-count content change, a damaged file, a wrong passphrase, a junk dump that fails to restore, hostile `PG*` variables pointing at the source, the no-network check, and the student-deletion flow, including refusal of demo administrator accounts (STUDENT_DATA_RETENTION.md).
- Since the final release corrections, the rehearsal also covers the vault being an ordinary folder, a symlink, unmounted, unencrypted, attached from another image, attached from no image and not a Mac, plus the receipt's migration and marker fields and the read-only `fingerprint` command. On Linux the vault is a real mounted volume and only macOS's encryption report is emulated; on a Mac it is a real AES-256 image.
- **Result: 53/53** (23 Dec 2026).
- The older Sprint 19 rehearsal (`scripts/rehearse-production.sh`, 35/35) still covers the activation and conversion backups.

## 0. One-time setup

1. **PostgreSQL 17 tools.** `brew install postgresql@17`, then `export PATH="/opt/homebrew/opt/postgresql@17/bin:$PATH"`.
   - Check with `pg_dump --version`. It must say **17**.
   - An older `pg_dump` refuses a newer server.
2. **Encrypted backup folder.**
   - In Disk Utility, choose ▸ *File ▸ New Image ▸ Blank Image*.
   - Save it as **`D404-Backups.dmg` in your Documents folder** (`~/Documents/D404-Backups.dmg`); the helper checks this exact file. Name the volume `D404-Backups`, size 2 GB, format APFS, encryption **256-bit AES**.
   - Choose a strong password and store it in your password manager.
   - Mount it before each backup. It appears at `/Volumes/D404-Backups`.
   - Unmount it afterwards.
3. **Backup passphrase file** (second layer, so a copied `.enc` file is useless on its own):
   ```bash
   openssl rand -base64 32 > /Volumes/D404-Backups/.passphrase && chmod 600 /Volumes/D404-Backups/.passphrase
   ```
   Keep a copy of this passphrase in your password manager. **Without it, the backups cannot be restored.**
   - The image's own password and this passphrase are two different secrets. Store both.
   - Turn on FileVault for the Mac as well (System Settings ▸ Privacy & Security ▸ FileVault). It is free.
4. **Connection string.**
   - In Supabase, open ▸ *Connect ▸ **Session pooler*** (port 5432) and copy the string. The direct connection is IPv6-only, and the IPv4 add-on is paid, so do not buy it.
   - Paste it only into the terminal: `read -rs DATABASE_URL && export DATABASE_URL`.
   - Never put it in a file, the repository or chat.
5. **The repository on the Mac** (the helper uses it to identify the database and to check deletions): `git clone https://github.com/kylegoshorn/dungeon-404 && cd dungeon-404 && npm ci`. Node 22 is required: `brew install node@22`.
6. **Off-site copy (optional, free).**
   - Copy the **encrypted** `.enc` and `.sha256` files to a district-approved storage location, such as your school Google Drive or OneDrive, if district policy permits student data there.
   - Never copy an unencrypted `.dump`.

## 1. Make a backup (≈ 3–5 minutes, outside class time)

1. Double-click `D404-Backups.dmg` and enter its password. It mounts at `/Volumes/D404-Backups`.
2. In Terminal:
   ```bash
   cd ~/dungeon-404 && git pull -q          # get the current helper
   read -rs DATABASE_URL && export DATABASE_URL   # paste the Session pooler string; nothing is shown
   bash scripts/d404-backup.sh backup weekly   # weekly | pre-release | quarter-end | holiday | manual
   unset DATABASE_URL
   ```
3. Success ends with **`BACKUP VERIFIED: d404_<date>_<label>.dump.enc`**, the number of tables and rows, and "every table's contents identical after a full restore".
   - **Any other ending is a failure.** A line starting with `STOP:` says what to fix. Nothing from a failed run is kept. Fix the problem and run it again.
   - Never use a backup that does not have a `.verified.json` receipt.
4. Eject the image (Finder ▸ ⏏). The decrypted copy has already been deleted inside the still-encrypted image.

Other commands:
- `bash scripts/d404-backup.sh list` shows verified backups.
- `bash scripts/d404-backup.sh verify <file>.dump.enc` re-verifies an old backup: it checks the checksum, decrypts, restores and compares with the fingerprint saved at backup time. Do this once a quarter, on the oldest backup you still rely on.
- `bash scripts/d404-backup.sh cleanup` removes leftovers after a crash or power loss.

## 2. Verification and secure cleanup

**What "verified" means.** The receipt `d404_<…>.verified.json` records:
- the encrypted file's SHA-256;
- the fingerprint's SHA-256;
- the database it came from (`supabase:<project ref>`, never the password);
- table and row totals;
- the time.

Deleting a student requires a receipt from the last 24 hours for the same database (STUDENT_DATA_RETENTION.md).

**`predates_deletions`.** If a backup still contains students who were later deleted at the district's request, the helper says so (`contains N student(s) deleted later`). Such a backup must never be restored without the reapply step in §5.

**Secure cleanup rules:**
- Plain-text data exists only inside the mounted encrypted image, and only while the helper runs. Ejecting the image locks everything.
- The Mac's SSD (APFS) cannot be reliably "securely erased" file by file; Apple removed Secure Empty Trash for that reason. Protection therefore comes from **encryption**: the image, plus FileVault. Deleting an expired backup means deleting the files inside the image and emptying the Trash. The ciphertext left behind is unreadable without both secrets.
- To destroy **all** backups at once (end of use), delete the whole `D404-Backups.dmg` and remove its password and the passphrase from your password manager. Without them, any remnants are unreadable.
- Never decrypt a backup by hand into `~/Downloads`, `/tmp` or the Desktop. If you ever must inspect one, use `verify`. It never leaves a decrypted copy.

## 3. Schedule

| When | Label | Also |
|---|---|---|
| Every Friday after grading | `weekly` | Download the week's Canvas CSV and Gemini/Excel grading exports into the same encrypted image (`exports/YYYY-WW/`). |
| Before every release, migration or conversion | `pre-release` | Record the file name in HANDOFF.md next to the release. |
| Last school day of each quarter, after final grades | `quarter-end` | Also export the quarter's grade reports (PDF). |
| Last school day before any break of **7+ days** (Thanksgiving week, winter, spring) | `holiday` | See §4: the project may pause during the break. |

## 4. Paused Supabase project (free plan, 7 days of low activity)

**Facts** (Supabase docs, "Project Pausing"):
- Free projects with too few database requests over 7 days are paused.
- Supabase emails the owner about a week **before** pausing and again when it pauses.
- A paused project can be restored from the dashboard for **90 days**. It returns with its data and settings.
- After 90 days it can no longer be resumed in the dashboard. Only downloading the backup and migrating it remains.

**Before a long break:**
1. Take the `holiday` backup (§1–§2).
2. Optional: sign in to Dungeon 404 or open the Supabase dashboard once mid-break. "Typically a few user requests to the database each day" prevents pausing.

There is no automatic keep-alive: the external scheduler stays off.

**If it is paused** (you get an email, or the app shows an error and `/api/health` reports the database unavailable):
1. Supabase Dashboard ▸ the paused project ▸ **Resume project** ▸ confirm. This takes a few minutes and is free.
2. Open `https://<production address>/api/health`. It should report `"database":"connected"` and 15 migrations.
3. Sign in as the teacher and open Today's Classroom.
4. Do not change any environment variables. The connection string is unchanged.

**If it cannot be resumed** (over 90 days, or a failed restore):
1. Restore the newest verified backup into a **new** free project. This needs approval, and the account's 2-active-project limit applies. Never delete another project to make room.
2. Repoint `DATABASE_URL` on Production only.
3. Run the post-checks in `docs/PRODUCTION_DATABASE_PLAN.md` §9.

## 5. Restore after a mistake (approval-only)

**Before any restore, run the restore gate** (read-only; it never moves, changes or deletes anything):
```bash
bash scripts/d404-restore-gate.sh /Volumes/D404-Backups/<backup>.dump.enc
```
It must print `RESTORE GATE PASSED`. It refuses:
- anything inside `pre-conversion-quarantine/` (the pre-conversion backups are **never** restored; they wait for the January 12 disposal procedure);
- a backup without its `.fp` fingerprint or `.verified.json` receipt;
- a backup taken before conversion (no production marker);
- a backup older than any recorded student deletion (so deleted student data cannot come back).


The app never deletes students in normal use. It deactivates them, and corrections are recorded as new ledger rows. Prefer an in-app correction.

A database restore replaces everything since the backup, so it is a last resort:
1. Make a fresh verified backup of the current state first (`bash scripts/d404-backup.sh backup manual`), even though it contains the mistake.
2. Re-verify the chosen backup: `bash scripts/d404-backup.sh verify <chosen>.dump.enc`.
3. With approval, decrypt it **inside the image** and restore it onto the production project:
   ```bash
   cd /Volumes/D404-Backups && mkdir -p .work-restore
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in <chosen>.dump.enc -out .work-restore/r.dump -pass file:.passphrase
   pg_restore --exit-on-error --clean --if-exists --no-owner --no-privileges -d "$DATABASE_URL" .work-restore/r.dump
   rm -rf .work-restore
   ```
   - If `pg_restore` stops with an error, **stop**. Do not retry with other flags. Restore the backup from step 1 the same way, then ask for help.
4. **Re-apply district deletions** (required whenever the restored backup predates any deletion):
   ```bash
   bash scripts/d404-backup.sh backup manual                  # a fresh receipt for the restored state
   ADMIN_USERNAME=<admin> BACKUP_RECEIPT=/Volumes/D404-Backups/<new>.verified.json npm run students:retention -- reapply
   npm run students:retention -- ledger-check                 # must say: no deleted student is present
   ```
5. Run the post-checks in PRODUCTION_DATABASE_PLAN.md §9.

## 6. Retention and deletion (district rules apply; defaults below need district confirmation)

- **Keep:**
  - the last 8 `weekly` backups;
  - every `quarter-end` backup until the end of the school year after it, then delete it;
  - `pre-release` and `holiday` backups for 30 days.
- **Delete** expired files from the encrypted image *and* from any off-site copy. Empty the Trash. Note the deletion date in your own log.
- **When a student's records must be deleted** (district request):
  - Follow **STUDENT_DATA_RETENTION.md**: verified backup, preview, typed confirmation, deletion, then the ledger.
  - Backups taken before the deletion still contain that student. They expire on the schedule above and are never restored without the §5 step 4 reapply.
  - The deletion ledger (`/Volumes/D404-Backups/deletions/`) contains no names and no student IDs, only one-way hashes. Keep it **longer than any backup**; it is what makes reapply possible.
- **End of use:**
  - Take a final `quarter-end` backup.
  - Export grades as the district requires.
  - Delete the Supabase project (the teacher's decision).
  - Delete backups when the retention period ends.
- **Never:**
  - Commit a backup or export to GitHub.
  - Email one.
  - Store an unencrypted dump anywhere outside the encrypted image.
