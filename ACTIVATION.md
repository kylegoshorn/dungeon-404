# Activating the hosted demo database: two phases

The hosted demo database (Supabase project `jlcadmjgqupqjjjfajma`) still has migrations 001–004 only. The features from Sprints 17 and 18 show "Unavailable · migration … requires approval" there until it is activated.

Activation happens in **two separate phases**. Each phase has its own approval, backup, restore check and rehearsal. One command runs both phases, from any up-to-date checkout of this repository, on your own computer:

```bash
git fetch origin
bash scripts/activate.sh status            # read-only: tells you which phase is next
```

| Phase | What it applies | Runs from | Approval |
|---|---|---|---|
| **1 · Sprint 17** | 005, 006, 007, 008, 009, 010, 050, 060, 070 | commit **`181190b`**, with its unchanged `scripts/hosted-upgrade.sh` | Approved, on condition of a verified backup and restore |
| **2 · Sprint 18** | 011 (curriculum engine) and 012 (Mission Timer) | commit **`576a381`**, the release now on staging | **Needs its own approval** |

You never need to switch branches. The script checks out each pinned commit into its own folder, `~/dungeon404-activation/`, installs that commit's dependencies there on the first run, and runs the migration from it. The branch you have open does not affect what reaches the database.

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

**Rollback, if needed:**
- While the 8 new tables are still empty, run `psql <connection> -f db/ops/rollback-curriculum-011-012.sql`. It refuses to run if any new table holds a row.
- Otherwise, restore the Phase 2 backup in `~/dungeon404-backups/phase2-…/backup.dump`.

## What stays the same

- `AUTO_MIGRATE` stays `false`.
- No content sync, scheduler, environment variable or Vercel setting changes.
- Production and `main` are not touched.
- Every report is saved in `~/dungeon404-backups/`, outside the repository, readable only by you. Reports contain no secrets. Paste one to Claude when a phase finishes or stops.

## How it was tested

`bash scripts/rehearse-activation.sh` builds a throwaway local PostgreSQL 17 database. It is a stand-in for hosted, with 001–004 and the fictional demo seed. The rehearsal then runs both phases end to end through the real `activate.sh`. Result: **22 / 22 checks passed**. They include:

- Phase 2 refused before Phase 1.
- `migrate` refused without a `prepare`.
- `migrate` refused after the data changed.
- A used `prepare` refused.
- Each phase refused once it is complete.
- Rollback refused when a new table holds rows.
- Rollback restored the Sprint 17 state when the new tables were empty.
- A non-local test address refused.

The rehearsal never touches the hosted database.
