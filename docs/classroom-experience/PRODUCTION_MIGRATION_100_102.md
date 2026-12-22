# Production migration procedure · launch migrations 100, 101, 102

**Status: prepared and rehearsed on local, fictional PostgreSQL 17 only. Nothing here has been run against the hosted database.** Each hosted step is run by the teacher, on their own Mac, after explicit authorization. Agents do not connect to, back up, migrate or deploy the hosted system.

## 1. What changes

| File | SHA-256 (first 12) | Creates | Changes to existing objects |
|---|---|---|---|
| `100_student_registration.sql` (unchanged since `4794779`) | `9f6c7ae7ddf6` | `classroom_registration`, `student_registrations` (+2 partial indexes) | `enrollment_history_reason_check` replaced by a **wider** check: the same six reasons plus `registration`. Every existing row stays valid; the new check is validated against them. |
| `101_academic_calendar.sql` (unchanged since `eb74457`) | `b9e8b8bd27cb` | `academic_calendar_exceptions`, `academic_semesters` (+3 indexes) | none |
| `102_cookbook.sql` (unchanged since `39f77b3`) | `14ae44f0e40f` | `cookbook_notes`, `cookbook_note_versions`, `cookbook_reflections`, `cookbook_quarter_lessons`, `cookbook_sequence_changes` (+2 indexes) | none |

- All 9 new tables have row-level security on, no policies and no Data API grants, like every other table.
- Nothing is dropped, renamed, backfilled or rewritten.
- Migrations 001–091 are unchanged since `ab6e745`.
- `scripts/hosted-upgrade.sh` is unchanged.

**Older app code** (the version deployed today) works on the upgraded schema: it never reads the new tables, and the only changed constraint is wider. So the migration may run before the new app is deployed, and the old app can be redeployed afterwards (forward recovery).

## 2. Why there are two steps
Read-only facts from 21 Dec 2026:
- The hosted database had **17** migrations recorded.
- The release-candidate upgrade (`scripts/hosted-upgrade.sh`: 015, 016, 080, 090, 091) is pinned to exactly 22 files and refuses any extra file. It therefore **refuses to run from this branch**, by design.

The procedure keeps that reviewed script unchanged and adds a second, equally guarded script for 100–102:

| Hosted state (shown by either script's `prepare`) | Do |
|---|---|
| 17 files (no RC upgrade yet) | Step 1, then step 2 |
| 22 files (RC upgrade done) | Step 2 only |
| anything else | Stop. Both scripts refuse and change nothing. Send the message to Claude. |

## 3. Procedure (teacher's Mac, quiet window, no class using the site)
Prerequisites: PostgreSQL 17 client tools, Node 22, the verified encrypted backup from `docs/release-candidate/HOSTED_RELEASE_INSTRUCTIONS.md` §A.

**Step 1 (only if the hosted database has 17 files): the release-candidate upgrade from its approved commit**
```
cd ~/dungeon-404 && git fetch origin
git worktree add ../d404-rc ab6e745 && cd ../d404-rc && npm ci
bash scripts/hosted-upgrade.sh prepare      # read-only on hosted: checks, backup, restore match, rehearsal
bash scripts/hosted-upgrade.sh migrate      # applies exactly 015, 016, 080, 090, 091 → 22 migrations
cd ../dungeon-404 && git worktree remove ../d404-rc
```

**Step 2: the launch upgrade from the approved launch commit**
```
cd ~/dungeon-404 && git checkout <approved launch commit> && npm ci
bash scripts/hosted-upgrade-launch.sh prepare
bash scripts/hosted-upgrade-launch.sh migrate
```

What step 2 does:

- **`prepare`** is read-only on hosted. It:
  1. checks the 25 file hashes and refuses extra files;
  2. refuses the OASIS project and any other project;
  3. requires exactly the 22-file history, only demo accounts (East Time portal accounts follow the same acknowledgement rule as step 1) and none of the 9 tables;
  4. checks RLS everywhere and that there are 0 Data API grants;
  5. takes a row-by-row fingerprint of every table;
  6. makes a backup with `pg_dump` into `~/dungeon404-backups`, restores it into an isolated local PostgreSQL and proves the copy is identical;
  7. rehearses the upgrade and a repeat run on that copy.
- **`migrate`** (asks you to type `MIGRATE jlcadmjgqupqjjjfajma`). It:
  1. refuses if the data changed since the backup, or if `prepare` is older than 24 hours or already used;
  2. applies exactly 100–102 with the app's own runner in one transaction;
  3. verifies:
     - 25 migrations;
     - 50 old and 9 new tables;
     - RLS, 0 grants and 0 policies;
     - the widened, validated check;
     - **every existing table identical row by row** (credentials included);
  4. checks that a repeat run applies nothing.
- `AUTO_MIGRATE` and Vercel variables are not touched.

Then deploy the approved launch commit (`docs/classroom-experience/DEPLOYMENT.md`).

## 4. Rehearsal (local, fictional, repeatable)
`bash scripts/rehearse-hosted-upgrade-launch.sh` (non-root user, PostgreSQL 17 on PATH) builds a **production-shaped** stand-in:
1. the 13 Phase 1 files, seeded with the fictional seed by the code of that time (`b38c650`);
2. fictional classroom history written by that code (Bell Work, grades, attendance, XP and a classroom transfer, so `enrollment_history` has rows for the widened check);
3. 011–014;
4. the five RC files → exactly 22.

Result on 22 Dec 2026, local PostgreSQL 17: **33 passed, 0 failed.**

| Area | What it checks |
|---|---|
| Checkout refusals | edited 102, edited 091, an extra `103_*.sql` file, a missing 101, a non-local test URL |
| History refusals | the 17-file history (with the step-1 instruction), a hand-made `cookbook_notes` table, a non-demo account; each refusal changes nothing |
| Upgrade | prepare (incl. restore match and rehearsal), a content edit refused before migrate, migrate, every existing table identical, the 22 earlier `schema_migrations` rows untouched |
| Repeat execution | the runner applies nothing more; running 101 and 102 SQL again directly is harmless (`if not exists`); a used prepare is refused; prepare is refused once upgraded |
| Rollback | refused while a new table holds data; succeeds on empty tables; afterwards 22 migrations, no new tables, every original row identical |
| Forward recovery | the runner re-applies exactly 100–102 after a rollback; originals still identical |

Step 1's own rehearsal (`scripts/rehearse-hosted-upgrade.sh`, run from `ab6e745`) also still passes: **47 passed, 0 failed** (22 Dec 2026).

Migration 100 is not written with `if not exists`, so running its SQL by hand twice fails instead of duplicating anything. The runner records each file and never runs it twice.

## 5. If something goes wrong
| Situation | Recovery |
|---|---|
| `prepare` or `migrate` stops with ✘ | Nothing further was done. A failed `migrate` ran in one transaction, so nothing was applied. Do not retry; send the message to Claude. |
| The new app misbehaves after deployment | **Forward recovery (preferred):** in Vercel, promote the previous production deployment (instant). The schema can stay: older code ignores the new tables. Fix forward, then redeploy. |
| The 22-file schema must be restored | `psql "<connection string>" -X -v ON_ERROR_STOP=1 -f db/ops/rollback-100-102.sql`. It is one transaction. It refuses (changing nothing) if any of the 9 tables holds data or an enrollment row uses the `registration` reason, so classroom data is never silently deleted. Otherwise it drops the 9 tables, restores the original check and removes the three `schema_migrations` rows. To upgrade again later, run step 2 again. |
| Data must be restored | Restore the verified encrypted backup (`docs/BACKUP_AND_RECOVERY.md`, `scripts/d404-backup.sh restore`), or the `pg_dump` taken by `prepare` in `~/dungeon404-backups/run-*/backup.dump`. Both were restore-verified when taken. |
