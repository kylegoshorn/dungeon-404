# Test results

Run on December 28, 2026, on Linux, with fictional data only. PostgreSQL 17.12 ran as a throwaway server in this container. The logs are in `evidence/` of the review ZIP.

## Summary

| Check | Result |
|---|---|
| Prepared tests, PostgreSQL 17 | **84 of 84 passed** |
| Prepared tests, in memory | 83 passed, 1 skipped (it needs a second connection) |
| Prepared tests on the newest January code `b0844a8`, PostgreSQL 17 | 84 of 84 passed |
| Complete existing regression suite, PostgreSQL 17 | **711 tests: 681 passed, 0 failed,** 22 skipped, 8 open |
| Complete existing regression suite, in memory | 711 tests: 633 passed, **0 failed,** 70 skipped, 8 open |
| Deliberate errors | **43 of 43 caught** |
| TypeScript | Clean |
| Lint | No new findings, 217 known ones unchanged |
| Production build | Passed |

- **Skipped:** 22 speed benchmarks that only run on request. In memory, 48 more need a real PostgreSQL server and ran there.
- **The 8 open entries are reminders for checks on real devices or hosted previews,** such as a physical iPad. They were open before.

These results cover the rules, not finished pages, because the application was not changed.

## Interrupted runs

- **An earlier full run stopped because the disk of this container was full** of leftover test databases. It is not counted. I cleared the test server and ran everything after that point again.
- **One speed test failed in an even earlier run,** while the deliberate-error check used the computer at the same time. It passed in the final run.

## Known older finding

A new student gets a random crawler name such as "SilverPixel" plus two digits. One in 100 ends in 69, and the name rules refuse that when a student types it. This can make one test fail by chance.

- The code is unchanged since the approved commit. The January branch lists it as P3 in `docs/timing-correction/REPORT.md`.
- **It needs your decision there:** with about 130 new students, at least one such name is likely. A teacher can change a name today. I did not touch it.

## What the prepared tests prove

| Your point | Proven by |
|---|---|
| Confirmed XP rules | Every rule from your list, one by one. Your statements about the three grades hold in all assumed sets |
| Grade 6 without Bell Work | Weekly typing earns the routine badges. Lesson checks alone never do |
| No assumed number of lesson checks | Quarters with two checks, or none, still give fair goals |
| Automatic awards | All 13 and all 12, each from real records in the database |
| No duplicates | Eight award runs, ten week runs, eight gradebook uploads and ten boss victories at the same moment. Each counts once |
| Monday weeks | Breaks, holidays, snow days, corrections, daylight saving time and a server that slept for three weeks |
| Safe override | Ends by itself, loses nothing, and refuses what could repeat a week |
| Available XP | Ungraded work is open, excused work leaves the calculation, a corrected grade books only the difference |
| Fair bosses | The same effort hits equally hard in every grade. Class size and one missing student do not decide |
| Teacher corrections and undo | Undone XP never counts. A badge you take back stays away |
| Absences, closures, late enrollment | Goals only get smaller, never larger |

## Do the tests notice mistakes?

I put 43 deliberate errors into copies of the rules, for example "ungraded counts as zero" or "a break uses up a week". **All 43 are caught.** Five slipped through at first, so I made the tests stronger.

One more error, "events already recorded are sent again", is not counted. The test never ended with it and I had to stop it.

## Not tested

- Finished pages, switches, the daily run and the weekly rollover inside the application, because they are not built.
- A physical iPad.
- Real classes, real point values and a hosted database.
