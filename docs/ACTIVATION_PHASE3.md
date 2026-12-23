# Phase 3 activation on your Mac: migrations 013 and 014

> **Completed and superseded (23 Dec 2026):** the release-candidate upgrade and production conversion described here are done. Do not run these steps again. The January launch now needs only migrations 100–102 and the deployment: see `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`. Backups now live only in the encrypted vault, never in `~/dungeon404-backups`.

**Status (21 Dec 2026): APPLIED on 16 Dec 2026, 00:20 UTC** (teacher-confirmed; the read-only check on 21 Dec found `013` and `014` recorded with matching hashes and schema). Do not run it again. The next hosted step is `docs/release-candidate/HOSTED_RELEASE_INSTRUCTIONS.md`. The text below is the historical record.

| Phase | Applies | Runs from | Approval |
|---|---|---|---|
| 1 · Sprint 17 | 005–010, 050, 060, 070 | `181190b` | ✅ applied 15 Dec 2026 |
| 2 · Sprint 18 | **011 and 012 only** | `576a381` | ✅ applied 16 Dec 2026 (00:18 UTC) |
| **3 · identity + East Time** | **013** (structured names: `students.first_name`, `students.last_initial`, `identity_policy`) and **014** (8 `east_time_*` tables; the `team_teacher` role) | commit **`b38c650`** (pinned; checked out in its own temporary worktree) | ✅ applied 16 Dec 2026 (00:20 UTC) |

Phase 2 is unchanged and still pinned to `576a381`. That commit holds exactly 15 migration files, so **Phase 2 cannot apply 013 or 014**. Phase 3 refuses to start until the hosted database holds exactly those 15.

Both migrations are additive. Nothing is dropped, renamed or rewritten. Every existing row stays identical; the script proves this row by row.

## What changes for users after Phase 3

- **013:** new databases are *minimized*. The hosted demo has no `identity_policy` row after 013, so it runs in **minimized mode**. The roster template becomes `first_name,last_initial,grade,period,dungeon_id`, and prohibited columns (full last name, email, phone, birth date, …) are refused before anything is stored. Existing demo rows are not changed. Their new name columns stay empty.
- **014:** the East Time pages leave "Unavailable · migration requires approval". The 8 tables start empty, and **email sending stays OFF**: no mail settings row exists, and no HMAC key exists until you rotate one. No team teacher accounts exist until you create them.

## 1. Before you start (once)

- Phase 2 must be complete: `bash scripts/activate.sh status` says **"NEXT: Phase 3"**.
- PostgreSQL 17 tools (`brew install postgresql@17`, added to your PATH) and Node 22. These are the same as for Phases 1 and 2.
- Use the same activation folder and the same connection setting as Phase 2. **No environment variable or Vercel setting changes.**

Update the activation folder. `git fetch` alone is not enough:

```
cd ~/dungeon404-activate
git fetch origin feature/east-time
git checkout feature/east-time && git pull --ff-only
bash scripts/activate.sh status
```

Running the script from this branch is safe. Each phase checks out its own **pinned** commit into a temporary worktree and verifies every migration file by full SHA-256 before using it.

## 2. Verified backup and local rehearsal (read-only on hosted)

```
bash scripts/activate.sh phase3 prepare
```

`phase3 prepare` refuses to start unless all of the following are true:
- hosted holds **exactly** the 15 Phase 1 + Phase 2 migrations;
- no Phase 3 table or column exists;
- every account is a fictional demo account;
- RLS is on everywhere, with 0 Data API grants;
- the pinned checkout holds exactly 17 files, with 011–014 matching their hashes.

It then:
1. **Backs up** hosted with `pg_dump` into `~/dungeon404-backups/phase3-<date>/backup.dump`, readable only by you.
2. **Restores** the backup into an isolated local PostgreSQL and proves the copy matches hosted row by row, including migration history (a fingerprint of the contents of every table, not just counts).
3. **Rehearses** 013 + 014 on that copy with the pinned runner and checks:
   - all 17 migrations are recorded;
   - the 9 new tables exist and are empty;
   - the name columns exist and are empty;
   - the role check allows `team_teacher`, and no such account exists;
   - RLS is on everywhere, with 0 grants and 0 policies;
   - every existing table is identical;
   - a repeat run applies nothing.
4. **Rehearses rollback** (`db/ops/rollback-013-014.sql`) and proves the copy returns to the exact Phase 2 state.

Paste the report to Claude if anything is unclear. Hosted is not written to.

## 3. Apply (writes, after you approve)

```
bash scripts/activate.sh phase3 migrate
```

`phase3 migrate` only runs if all of the following hold:
- the `prepare` succeeded less than 24 hours ago;
- that `prepare` has not been used yet;
- hosted data is unchanged since its backup.

It repeats every pre-check and asks you to type:

```
ACTIVATE 013 014 jlcadmjgqupqjjjfajma
```

It then applies 013 and 014 in one transaction. `AUTO_MIGRATE` is not changed.

## 4. Post-migration checks (automatic, then by hand)

The script verifies hosted the same way as the rehearsal:
- 17 migrations;
- the 9 new tables are empty;
- the name columns are empty;
- `team_teacher` is allowed, and no such accounts exist;
- RLS is on everywhere, with 0 grants and 0 policies;
- every existing table is identical;
- a repeat run applies nothing.

It ends with **"PHASE 3 APPLIED AND VERIFIED … East Time email sending is OFF."**

Then check by hand on the staging address with demo accounts:
- **Teacher → East Time Teams** opens: it no longer says "Unavailable". Create a fictional team, simulate a notification, then delete the team.
- **Teacher → Students → Roster import** shows the minimized template.
- Bell Work, grading, the Gemini CSV and Today's Classroom work as before.

The staging deployment itself only changes if you separately approve fast-forwarding `staging`.

## 5. If something goes wrong

- `prepare` or `migrate` stopping **before** applying changes nothing on hosted. Fix the reported item and run `prepare` again.
- **Rollback while unused:** `psql <connection> -f db/ops/rollback-013-014.sql`. It refuses if any of these exist:
  - an East Time row;
  - a `team_teacher` account;
  - the mail HMAC key;
  - a student with a structured name.
- **Otherwise:** restore `~/dungeon404-backups/phase3-…/backup.dump`, as for Phase 2.

## Rehearsal evidence (15 Dec 2026)

`scripts/rehearse-phase3.sh` (local throwaway cluster only; non-local URLs are refused) builds a stand-in for hosted *after Phase 2* in three steps:
1. the 13 Sprint 17 migrations plus the demo seed;
2. fictional classroom history: Bell Work, grades, attendance, XP and a transfer;
3. 011 + 012.

It then runs the real script end to end: **23 passed, 0 failed** (75 tables, 9,038 rows, digest identical before, during and after). The run covered:
- Phase 2 refused as already complete;
- `migrate` without a `prepare` refused;
- a data change after `prepare` refused;
- a used `prepare` refused;
- `status` reporting all three phases complete;
- rollback refused once East Time or structured names are in use;
- an unused rollback returning to "NEXT: Phase 3" with identical history.

This rehearsal ran on PostgreSQL 16 because version 17 cannot be installed in the build container. The local-only override `D404_REHEARSAL_PG16=1` requires a local test URL. On your Mac the script requires PostgreSQL 17, the same as Phases 1 and 2.
