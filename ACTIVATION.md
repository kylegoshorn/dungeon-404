# Activating the hosted demo database: two phases

**Update (21 Dec 2026): Phases 1, 2 and 3 are all complete.** The teacher confirmed from the conversation records that Phase 2 (`011`+`012`, 16 Dec 00:18 UTC, 15 recorded) and Phase 3 (`013`+`014`, 16 Dec 00:20 UTC, 17 recorded) were applied. An authorized read-only check on 21 Dec found exactly those 17 migrations, with files, hashes and schema matching. The next (and only) hosted step is the January release candidate upgrade in `docs/release-candidate/HOSTED_RELEASE_INSTRUCTIONS.md`. Do not run `scripts/activate.sh` phases again. The text below is the historical record.

**Status (15 Dec 2026): Phase 1 is complete.** The teacher ran `phase1 prepare` and `phase1 migrate`. A read-only check by Claude confirms the hosted demo database (Supabase project `jlcadmjgqupqjjjfajma`) holds exactly the 13 Sprint 17 migrations: 68 tables, RLS everywhere, no Data API grants, 75/75 enrollment history.

**Phase 2 is ready and waiting for its own approval.** The Sprint 18 features (curriculum engine, Mission Timer) show "Unavailable · migration … requires approval" until then. In the rehearsal, Phase 2 runs over real-looking classroom history:
- a published lesson and Bell Work;
- on-time, late and revised answers;
- attendance;
- approved daily and weekly grades;
- XP and enrollment history.

That history is fingerprinted row by row and stays identical: **26/26 on PostgreSQL 17, from a fresh clone of `b2e5763`.**

To run Phase 2 on your Mac, update the activation folder first. Do this even though it already exists: `git fetch` alone does not change the files.

```
cd ~/dungeon404-activate && git pull --ff-only
bash scripts/activate.sh status
bash scripts/activate.sh phase2 prepare
```

Run `phase2 migrate` only after `prepare` reports success and you approve.

**Phase 3 (013 + 014)** is a separate, later activation with its own approval, pinned to `b38c650`: see `docs/ACTIVATION_PHASE3.md`. Phase 2 below is unchanged and still applies only 011 and 012.

Activation happens in **two separate phases**. Each phase has its own approval, backup, restore check and rehearsal.

| Phase | What it applies | Runs from | Approval |
|---|---|---|---|
| **1 · Sprint 17** | 005, 006, 007, 008, 009, 010, 050, 060, 070 | commit **`181190b`**, with its unchanged `scripts/hosted-upgrade.sh` | Approved, on condition of a verified backup and restore |
| **2 · Sprint 18** | 011 (curriculum engine) and 012 (Mission Timer) | commit **`576a381`**, the release now on staging | **Needs its own approval** |

## Get the activation tools (Mac Terminal)

`scripts/activate.sh` is on the `feature/classroom-readiness` branch, not on `main`, which GitHub hands out by default. **Use a fresh clone of that branch.** In an older checkout, `git fetch origin` downloads the new commits but does not change the files you have open, so you would still be running the old scripts.

```bash
cd ~
git clone --branch feature/classroom-readiness https://github.com/kylegoshorn/dungeon-404.git dungeon404-activate
cd ~/dungeon404-activate
git log --oneline -1                       # shows the commit you are running
bash scripts/activate.sh status            # read-only: tells you which phase is next
```

- If `~/dungeon404-activate` already exists from an earlier try, update it: `cd ~/dungeon404-activate && git pull --ff-only`.
- Or delete it and clone again.
- You do not need to run `npm ci` in this folder. The script installs dependencies only inside the pinned copies it makes.

You never need to switch branches after that. For each phase, the script checks out the pinned commit into its own folder, `~/dungeon404-activation/`, installs that commit's dependencies there on the first run, and runs the migration from it. The branch you have open does not affect what reaches the database.

The scripts use only features of the bash 3.2 and BSD tools that ship with macOS. Nothing else needs installing besides what is listed below.

## Before you start

- PostgreSQL 17 tools (`pg_dump`, `pg_restore`, `psql`, `initdb`, `pg_ctl`). On macOS: `brew install postgresql@17`, then add it to your PATH.
- git and Node 22.
- The Supabase **Session pooler** connection string for the project, with the database password filled in.
  - You paste it at a hidden prompt.
  - It is never shown, saved or written into a report.
- A quiet window, with no class using the demo.

## Phase 1 · Sprint 17

```bash
bash scripts/activate.sh phase1 prepare    # read-only on hosted
bash scripts/activate.sh phase1 migrate    # writes; asks you to type  MIGRATE jlcadmjgqupqjjjfajma
```

`prepare` does five things without writing to the hosted database:
1. Checks that the hosted database is in the expected state: 001–004, fictional demo accounts only, and no partial upgrade.
2. Takes a backup.
3. Restores the backup on your computer and proves the copy matches hosted exactly.
4. Rehearses the upgrade on that copy.
5. Checks every result.

`migrate` refuses to run unless the following all hold:
- `prepare` passed within the last 24 hours.
- The hosted data has not changed since the backup.

Details: [docs/HOSTED_UPGRADE_RUNBOOK.md](docs/HOSTED_UPGRADE_RUNBOOK.md).

## Phase 2 · Sprint 18 (after its own approval)

```bash
bash scripts/activate.sh phase2 prepare    # read-only on hosted
bash scripts/activate.sh phase2 migrate    # writes; asks you to type  ACTIVATE jlcadmjgqupqjjjfajma
```

`phase2 prepare` refuses to start unless the hosted database holds exactly the 13 Sprint 17 migrations. It then:
1. Confirms the migration files: 011 and 012 must match their full SHA-256 and the 9 Sprint 17 files must be unchanged. It accepts no other file.
2. Takes a backup and restores it locally. It proves the copy matches hosted, including:
   - students, XP, accounts and sign-in credentials;
   - Bell Work responses;
   - published lessons;
   - enrollments.
3. Rehearses 011 and 012 on the copy and expects exactly those two files. It then checks:
   - the 8 new tables exist and are empty;
   - RLS is on everywhere;
   - there are 0 Data API grants;
   - existing records are identical.
4. Rehearses the rollback on the copy and proves the copy returns to the exact Sprint 17 state.

`phase2 migrate` repeats the checks, applies 011 and 012 in one transaction and verifies the hosted result. It works only once per `prepare`.

**What "unchanged" means in Phase 2.** The script fingerprints the **contents** of every existing table, not just its row count. Every row of every table is hashed; at the last run that was 67 tables locally. The fingerprint is compared:
- between hosted and the restored backup;
- before and after the rehearsal;
- after the rollback rehearsal;
- before and after the real migration.

A single edited character in one Bell Work answer is enough to stop it. The fingerprint is taken with a fixed time zone and date format and sorted by row hash, so a copy restored on your Mac compares exactly with the hosted server.

**Rollback, if needed:**
- While the 8 new tables are still empty, run `psql <connection> -f db/ops/rollback-curriculum-011-012.sql`. It refuses to run if any new table holds a row.
- Otherwise, restore the Phase 2 backup in `~/dungeon404-backups/phase2-…/backup.dump`.

## What stays the same

- `AUTO_MIGRATE` stays `false`.
- No content sync, scheduler, environment variable or Vercel setting changes.
- Production and `main` are not touched.
- Every report is saved in `~/dungeon404-backups/`, outside the repository, readable only by you. Reports contain no secrets. Paste one to Claude when a phase finishes or stops.

## How it was tested

`bash scripts/rehearse-activation.sh` builds a throwaway local PostgreSQL 17 database. It is a stand-in for hosted, with 001–004 and the fictional demo seed. It then runs both phases end to end through the real `activate.sh`. Result: **26 / 26 checks passed** (Sprint 19).

Between the two phases, `scripts/activation-fixture.ts` gives one 8th-grade class a realistic fictional history using the app's own functions:
- a published lesson with a Bell Work question;
- an on-time, a late and a revised response (4 revisions);
- attendance: present, absent and late arrival (5 records);
- 3 approved daily grades and 1 approved weekly grade;
- XP history (an award and a correction);
- a classroom transfer (enrollment history).

The rehearsal confirms that the contents of those 13 history tables are identical after Phase 2 and again after the rollback. It also checks the refusals:
- Phase 2 refused before Phase 1.
- `migrate` refused without a `prepare`.
- `migrate` refused after the data changed. That includes a one-character edit to a Bell Work answer that leaves the row count the same.
- A used `prepare` refused.
- Each phase refused once it is complete.
- Rollback refused when a new table holds rows.
- Rollback restored the Sprint 17 state when the new tables were empty.
- A non-local test address refused.

The rehearsal was also run from a fresh `git clone --branch feature/classroom-readiness` of GitHub, exactly as in the Mac instructions above. It never touches the hosted database.

**Not verified here:** an actual Mac. The scripts were checked for bash-3.2 and BSD-tool compatibility by review only. The rehearsal ran on Linux with PostgreSQL 17.12.
