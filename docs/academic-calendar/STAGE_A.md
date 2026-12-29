# Stage A: Academic Calendar, school years and quarters

**Historical record of Stage A.** The release candidate corrects parts of it: see [CANDIDATE.md](CANDIDATE.md).

Base: `afcb4cb5ff0452150713435bc4cc258a86dcef60` (the frozen January classroom release, unchanged).
Branch: `feature/academic-calendar-and-visual-pacing`. Code of this stage: `e9e927f`. The commit that adds this file is the
Stage A checkpoint. Not merged, not deployed, no hosted database used. Fictional data only.

## What changed for the teacher

- `/teacher/calendar` is a month. Monday, Tuesday, Thursday and Friday are normal, Wednesday is the existing late start, weekends are off.
- Selecting a day shows four large choices: **Off**, **Two-hour delay**, **Normal** (also on a Wednesday), **Automatic** (removes the change).
- The default is **All grades**. One grade is one more tap; one class is a separate small menu. The narrowest setting wins: class, then grade, then all grades.
- Several days: From and To, Shift with the mouse, or "Select several days" on an iPad.
- Every choice is previewed first: lessons that move, bell times, prepared Bell Work and classes that would still need a lesson. Nothing is saved before **Save this change**.
- Notes, the reason for a day off and custom bell schedules are behind "Note, reason and other schedules".
- The school year shows all four quarters. Dates may stay empty. Start, end, order and overlap are checked. Saving dates never starts a quarter, resets students or gives rewards; that stays in Quarterly Setup.

## How it works

The calendar writes to the same records Bell Work and pacing already read. There is no second schedule.

| Part | Where |
|---|---|
| Rules for scope and priority (no database) | `src/lib/calendar/academic-model.ts`, `day-settings.ts` |
| Preview and save | `src/lib/calendar/academic.ts` |
| School years | `src/lib/calendar/school-years.ts` |
| Page | `src/app/teacher/calendar/` |

A save repeats the preview inside one transaction, under the existing advisory locks and in the existing order, and compares it with the preview the teacher saw. If anything changed in between, it is refused with "Preview again".

Protected, with tests: opened Bell Work keeps its times; answers, submission times, punctuality, XP and individually approved deadlines never change; a repeated schedule change does not overwrite an approved time.

## Database

`db/migrations/103_school_day_scopes_and_school_years.sql` adds three tables (`academic_day_overrides`, `academic_school_years`, `academic_year_quarters`). It changes no existing table or row. **It has not been applied to the hosted database.** Without it the app still works: Off and Two-hour delay for everyone or one grade are available, and the page says what needs the migration.

Rollback: redeploy the earlier app; the tables can stay. `db/ops/rollback-103.sql` removes them, and refuses if they hold data.

## Tests executed on `e9e927f`

| Run | Result |
|---|---|
| Full suite, 140 files, PGlite | 1,176 tests: 1,072 passed, 0 failed, 96 skipped (need PostgreSQL 17), 8 marked todo (pre-existing, one file) |
| Preparation race matrix (`opening-matrix`), PostgreSQL 17 | 257 of 257 |
| Preparation order (`prepare-order`), PostgreSQL 17 | 295 of 295 |
| Approved deadlines (`approved-times`), PostgreSQL 17 | 12 of 12 |
| Opening boundary 12, delay after confirm 3, schedule concurrency 1, name-group race 8, PostgreSQL 17 | all passed |
| Accounts and network on PostgreSQL 17: auth concurrency 39, auth hardening 11, network recovery 14, student registration 13, ascension 10 and 5 | all passed |
| Academic calendar 5, scopes 9, calendar races 5 (ten repetitions per pair), school years 5, quarter calendar 4, school dates 9, PostgreSQL 17 | all passed |
| Browser check, 14 steps: Chromium and WebKit, desktop, iPad portrait, iPad landscape (emulated) | 14 of 14 in all six |
| TypeScript, lint (no new findings), production build with telemetry off | passed |

Skipped everywhere: 22 speed measurements (`auth-benchmark`, `auth-pool-benchmark`, `roster-import-benchmark`), which only run when asked for. Not done: checks on a physical Mac and iPad.

## Known limits

- ~~A day that already has Bell Work, even unopened, cannot be set to Off.~~ Corrected in the candidate: unopened, unanswered Bell Work is put away and comes back. Opened or answered Bell Work stays protected.
- Holidays entered for the game season stay in Season Control. The calendar warns when the two differ.
- `scripts/hosted-upgrade-launch.sh` expects migrations 100 to 102. Run the January launch from the frozen release, not from this branch.
