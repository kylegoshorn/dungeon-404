# Independent review: preparing Bell Work during a schedule change

For ChatGPT Work or Gemini. Branch `feature/art-production-and-launch-polish`, compared with `cb5e17469e42b662781fb89f28d645cb5b56c028`. The opening-time corrections before that are in `docs/opening-boundary`. Fictional people only. Nothing was merged, deployed or run against the hosted database.

## Check the files first
```
shasum -a 256 -c <package>.zip.sha256
shasum -a 256 -c SHA256SUMS
```

## Start here
1. `docs/preparation-race/REPORT.md`
2. `CHANGES.patch`: everything since `cb5e174`
3. `evidence`: before, after, five repeats, safeguard removal

## Run it again (disposable local PostgreSQL 17 only; each test creates its own database)
```
npm ci
export TEST_DATABASE_URL=postgres://USER@localhost:PORT/postgres
export NEXT_TELEMETRY_DISABLED=1
node --experimental-strip-types --test tests/prepare-order.test.ts
node --experimental-strip-types --test tests/opening-matrix.test.ts tests/opening-boundary.test.ts tests/approved-times.test.ts
SRC=$PWD node --experimental-strip-types evidence/prepare-race.mts
SRC=$PWD node --experimental-strip-types evidence/opening-boundary.mts
```
Please also run your own reproduction.

## Please try to disprove these claims
| Claim | Where to look |
|---|---|
| Bell Work is created in one place only, and six routes lead to it | search `src` for `insert into bell_sessions`, `openBell(`, `publishLesson(` |
| Nothing about the school day is read before both locks are held | `openBell` in `src/lib/bell-work/server.ts` |
| Every schedule, holiday and day-off save holds the same class lock | search for `'pacing:'`; writers of `classroom_schedules`, `season_calendars`, `curriculum_quarters` |
| A closure can never pass Bell Work that is being prepared | `planAcademicCalendar`, `saveCalendarRecord`, `editQuarterCalendar` |
| No route waits for a class while holding a display or roster | `publishWithBell`, `publishQuickBell`, `publishGradeLesson` |
| The accepted opening-time protections are untouched | `src/lib/bell-work/school-day.ts` has no change |

## Please report
Each finding with severity, file, line and how to reproduce it, and then: **ACCEPTED** or **NOT ACCEPTED** for the exact commit in `PACKAGE_INFO.txt`.
