# Production migration procedure · launch migrations 100, 101, 102

**Status: prepared and rehearsed on local, fictional PostgreSQL 17 only (post-conversion production mode). Nothing here has been run against the hosted database.** Each hosted step is run by the teacher, on their own Mac, after explicit authorization. Agents do not connect to, back up, migrate or deploy the hosted system.

**Classroom acceptance polish (23 Dec 2026):** no migration was added or changed. The procedure, hashes and rollback are the same; the preparation (steps 1–4 of the runbook) must be repeated from the newly approved commit.

## 1. What changes

| File | SHA-256 (first 12) | Creates | Changes to existing objects |
|---|---|---|---|
| `100_student_registration.sql` (unchanged since `4794779`) | `9f6c7ae7ddf6` (full: `9f6c7ae7ddf6e47dabb31bbe1be7a110f4993b4877771707ada639932b3c80ac`) | `classroom_registration`, `student_registrations` (+2 partial indexes) | `enrollment_history_reason_check` replaced by a **wider** check: the same six reasons plus `registration`. Every existing row stays valid; the new check is validated against them. |
| `101_academic_calendar.sql` (unchanged since `eb74457`) | `b9e8b8bd27cb` (full: `b9e8b8bd27cbd28c10ba6e42a2af7740e115a035317c098ea02c5c3c9338a3ed`) | `academic_calendar_exceptions`, `academic_semesters` (+3 indexes) | none |
| `102_cookbook.sql` (unchanged since `39f77b3`) | `14ae44f0e40f` (full: `14ae44f0e40f4bea669b9f9ac1aabb61e3c5385defbd0563ab5788e496c45db5`) | `cookbook_notes`, `cookbook_note_versions`, `cookbook_reflections`, `cookbook_quarter_lessons`, `cookbook_sequence_changes` (+2 indexes) | none |

- All 9 new tables have row-level security on, no policies and no Data API grants, like every other table.
- Nothing is dropped, renamed, backfilled or rewritten.
- Migrations 001–091 are unchanged since `ab6e745`.
- `scripts/hosted-upgrade.sh` (the release-candidate upgrade, already done on production) is unchanged and is not used again.

**Older app code** (the version deployed today) works on the upgraded schema: it never reads the new tables, and the only changed constraint is wider. So the migration may run before the new app is deployed, and the old app can be redeployed afterwards (forward recovery).

## 2. Production state this procedure expects (post-conversion)
Updated for the final release corrections (23 Dec 2026). The earlier text assumed an unconverted demo database at 17 or 22 files. That is no longer true, and the script no longer assumes it.

| Fact | Value |
|---|---|
| Release-candidate upgrade (015, 016, 080, 090, 091) | **done**: 22 migrations recorded, exactly the files of `ab6e745` (001–016, 050, 060, 070, 080, 090, 091) |
| Production conversion (`prod:convert`) | **done**: `dungeon404:production` marker on the settings table; legitimate teacher/administrator accounts; demo accounts removed. **Never repeated** |
| Migrations 100–102 | **not applied**; this procedure applies them, and only them |
| Pre-conversion quarantine | `/Volumes/D404-Backups/pre-conversion-quarantine/`: never read, restored, moved or deleted here (January 12 disposal procedure) |

`scripts/hosted-upgrade-launch.sh` now has an explicit **production (post-conversion) mode**. The original fictional-mode guard is kept unchanged for demo databases and rehearsal.

| Command | Writes? | What it does |
|---|---|---|
| `production-preflight` | no (READ ONLY transactions) | exact project identity (from the host or pooler user, not a substring); the 25 files at their approved full SHA-256 and no others; exactly the 22 recorded names; the marker; aggregate account counts by role; 0 demo accounts; 0 unknown roles; at least 1 active admin and teacher; none of the 9 tables; RLS everywhere; 0 Data API grants. Prints the `ACK_ACCOUNTS` value to confirm |
| `production-prepare` | production: no. Vault: yes | everything above, with `ACK_ACCOUNTS` required; then a verified encrypted backup through `scripts/d404-backup.sh` into the mounted encrypted vault; the receipt bound to the database, migration-history hash, marker, encrypted file and current contents; then a full rehearsal on a restored private copy inside the vault |
| `production-migrate` | yes, after typing `MIGRATE jlcadmjgqupqjjjfajma` | refuses unless the prepare and receipt still match the live database; applies 100–102 in one transaction; verifies every earlier table row by row |
| `production-verify` | no | the post-migration integrity and security checks |
| `rollback-check` | no | SAFE (the 9 tables are empty) or UNSAFE (exit 3) |

**Fail-closed states** (each refusal changes nothing):

| Situation | Refusal |
|---|---|
| a 17-file, partial, unknown-extra or already-25 history | refused, with a specific message |
| a missing marker | refused |
| demo accounts present | refused |
| no administrator | refused |
| an `ACK_ACCOUNTS` mismatch | refused |
| a table from 100–102 that exists without a recorded migration | refused |
| the OASIS project, or any other project | refused |
| a vault that is a plain folder, a symlink, unmounted, unencrypted or attached from the wrong image | refused |
| a stale or tampered receipt | refused |
| data changed after the backup | refused |
| a wrong confirmation | refused |

**Interrupted or partial upgrades:** the runner applies all three files in one transaction under the migration lock, so an interruption leaves either 22 files or 25, never a mix. `production-migrate` leaves a `MIGRATING` marker in the vault run folder. A re-run either continues safely (still 22 files, nothing committed) or verifies without re-applying (25 files committed). Any other state stops.

## 3. Procedure
The authoritative, ordered Mac Terminal runbook is **`docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`**:
1. read-only verification;
2. vault mount and check;
3. encrypted backup;
4. restore verification;
5. authorization;
6. migrate;
7. integrity and security checks;
8. safe acceptance;
9. controlled deployment;
10. rollback and forward recovery.

An independent read-only SQL cross-check is `db/ops/launch-preflight-readonly.sql`.

The old step 1 (running `scripts/hosted-upgrade.sh` from `ab6e745`) is **no longer part of the procedure**: production is already at 22 files. Do not run it, and do not run `prod:convert` again.

## 4. Rehearsal (local, fictional, repeatable)
`scripts/rehearse-hosted-upgrade-launch.sh` must run as a non-root user with PostgreSQL 17 on PATH.
- On macOS it creates and attaches a real AES-256 encrypted image as the vault.
- On Linux it needs `D404_REHEARSAL_VAULT_MOUNT`, a mounted empty volume such as tmpfs. Only macOS's encryption report (`uname`/`diskutil`/`hdiutil`) is emulated.

It builds a **post-conversion production stand-in**:
1. The 13 Phase 1 files are seeded with fictional data by the code of that time (`b38c650`), and fictional classroom history is added.
2. Then 011–014, then the five RC files, giving exactly 22.
3. Then **conversion by the `ab6e745` `prod:convert`** with fictional staff, followed by fictional post-conversion classes, students and a team teacher.

It then runs every production-mode command against that stand-in, plus every refusal listed in §2:
- an interrupted migrate (the process is killed while it waits on the migration lock);
- a committed-then-interrupted migrate;
- tampered receipts;
- an unsafe rollback;
- the restore gate;
- the quarantine left byte-for-byte untouched.

Latest result: **104 passed, 0 failed** (23 Dec 2026, PostgreSQL 17.12). Details and the full list are in `docs/premium-experience/FINAL_CORRECTIONS.md`.

Migration 100 is not written with `if not exists`, so running its SQL by hand twice fails instead of duplicating anything. The runner records each file and never runs it twice.

## 5. If something goes wrong
See `LAUNCH_RUNBOOK_MAC.md` §10.
- **App problems:** Vercel Instant Rollback to `ab6e745`. The old app works on the upgraded schema.
- **Schema rollback:** only after `rollback-check` says SAFE.
- **Data restore:** a last resort, using the verified encrypted backup in the vault, after `scripts/d404-restore-gate.sh` passes.

Backups are never kept in `~/dungeon404-backups`, and nothing in this procedure touches the pre-conversion quarantine.
