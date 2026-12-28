# Test results

Run on December 28, 2026, on Linux, with fictional data only. PostgreSQL 17.12 ran as a throwaway server in this container. The logs are in `evidence/` of the review ZIP.

## Summary

| Check | Result |
|---|---|
| Prepared achievement tests, PostgreSQL 17 | **42 of 42 passed** |
| Prepared achievement tests, in memory | 41 passed, 1 skipped (it needs a second connection) |
| Prepared tests on the newer January version `099d292`, PostgreSQL 17 | 42 of 42 passed |
| Complete existing regression suite, PostgreSQL 17 | **711 tests: 681 passed, 0 failed,** 22 skipped, 8 open |
| Complete existing regression suite, in memory | 711 tests: 632 passed, **1 failed,** 70 skipped, 8 open. The failure is a known older finding, see below |
| TypeScript | Clean |
| Lint | No new findings, 217 known ones unchanged |
| Production build | Passed |

- **Skipped:** 22 speed benchmarks that only run on request. In memory, 48 more need a real PostgreSQL server and ran there.
- **The 8 open entries are reminders for checks on real devices or hosted previews,** such as a physical iPad. They were open before.

These results cover the rules, not finished pages, because the application was not changed.

### The one failure

A new student gets a random crawler name such as "SilverPixel" plus two digits. One in 100 ends in 69, and the name rules refuse that when a student types it. The test drew `SilverPixel69`.

- **It is not caused by this sprint.** The code is unchanged since the approved commit, and the January branch lists the same finding as P3 in `docs/timing-correction/REPORT.md`.
- The same test passed on PostgreSQL 17 and in three repeats.
- **It needs your decision there:** with about 130 new students, at least one such name is likely. A teacher can change a name today. I did not touch it.

## What the prepared tests prove

| Your point | Proven by |
|---|---|
| Automatic awards | All 13 and all 12, each from real records in the database |
| Concurrent attempts | Eight runs at the same moment award every badge once and pay every reward once |
| Duplicate prevention | A manual award at the same moment gives one badge and one message. Repeated runs change nothing |
| Interrupted run | One failing student does not affect the others. The next run finishes the rest |
| Teacher corrections | A correction between planning and writing wins. A correction still being saved is waited for |
| Undo | Undone XP never counts. A badge you take back stays away |
| Quarter transitions | Old badges and titles stay, new goals start at zero, nothing starts without approval |
| Excused absences | Two weeks away lose no badge and nothing has to be caught up |
| Grade-specific activity | Grade 6 earns the six Bell Work badges without Bell Work |
| Existing progression | Awards by hand, automatic badges, XP and levels work as before |
| Closures, shortened quarter, late enrollment | Goals follow the class days that exist |

## Do the tests notice mistakes?

I put 33 deliberate errors into copies of the rules, for example "excused days count" or "no lock per student".

- **Every wrong result is caught now.** Five errors slipped through at first, and I added tests for them.
- The main switch is checked in two separate places. Removing one check changes nothing, and removing both is caught.

## Not tested

- The finished pages, the switches and the daily run inside the application, because they are not built.
- A physical iPad.
- Real classes and a hosted database.
