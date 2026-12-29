# Test results, Stage A and Stage B together

**Historical: branch `35d7549`.** Results of the release candidate are in [CANDIDATE.md](CANDIDATE.md).

Fictional data only: the built-in database (PGlite) and a disposable PostgreSQL 17.12. No hosted database.

**Tested app code:** `581f0dca9ea4a15b53e93e9ee78a7c5a03ebc7ae`. After it, one style rule changed (labels in the Academic Calendar wrap) and one test was corrected. The site was then rebuilt; rows marked ● ran on that build.

## Automatic tests

| Run | Result |
|---|---|
| Full suite, 143 files, PGlite | 1,218 tests: 1,113 passed, 0 failed, 97 skipped, 8 todo |
| Preparation order, PostgreSQL 17 | 295 of 295 |
| Preparation race matrix (`opening-matrix`), PostgreSQL 17 | 257 of 257 |
| Approved deadlines 12, opening boundary 12, delay after confirm 3, schedule concurrency 1 | all passed |
| Timing override probe, 5 times | the approved time stays in force each time |
| Academic calendar 5, scopes 9, calendar races 5, school years 5, quarter calendar 4, school dates 9 | all passed |
| Pacing rules 20 (no database), Curriculum Pacing Calendar 18 | all passed |
| Pacing races 4, ten repetitions per pair, whole file run 3 times | all passed |
| A move against a Cookbook reorder, 36 further runs under load | 36 of 36, no deadlock |
| Morning Setup 4 and 2, Cookbook 9, pacing 3, displays 16, grade tracking 3, weekly export 3, East Time 12, migrations 10 | all passed |
| Accounts: registration 13, name races 8, hardening 11, network recovery 14, Ascension 10 and 5 | all passed |
| Sign-in concurrency 39 | one speed limit missed once (279 ms instead of 250 ms) while browsers and rehearsals ran beside it; alone, 39 of 39 three times |
| TypeScript, lint (no new findings), production build with telemetry off | passed ● |

**Skipped everywhere:** 22 speed measurements that only run when asked for. The other skipped tests need PostgreSQL 17 and ran there. 8 tests are marked "todo" since before this branch (`classroom-acceptance-upcoming`).

## In the browser (Chromium 159 and WebKit 26, emulated sizes)

| Check | Result |
|---|---|
| Academic Calendar, 14 steps, desktop and iPad portrait and landscape | 14 of 14 in all six ● |
| Curriculum Pacing Calendar, 20 steps, the same six | 20 of 20 in all six |
| Both calendars in WebKit 18.4, iPad portrait and landscape | passed, before the Cookbook lock correction |
| Morning Setup, Morning Setup scopes, both engines, desktop and portrait | passed ●; landscape before the correction |
| Cookbook, 12 steps, both engines, three sizes | passed |
| Three full fictional classes with 26 students, a delay, a snow day, weekly export | 116 of 116 ● |
| One approved time through a delay and back | 14 of 14 ● |
| A school day with teacher screen and student iPad | 23 of 23 ● |

## What the order asked to verify

| Case | Where |
|---|---|
| Two calendar saves at once; preparing while the calendar changes | `calendar-race`, `prepare-order`, `opening-matrix` |
| Two moves at once, quick double clicks, a move against a day off, against Morning Setup, against the Cookbook, against undo | `pacing-calendar-race` |
| Old browser windows | `pacing-calendar`, `calendar-scopes`, browser step 16 |
| Undo after something changed since | `pacing-calendar` (two tests) |
| Classes sharing one plan; one class behind | `pacing-calendar` |
| Student answers, punctuality, approved times, XP, snapshots and the weekly export unchanged by every kind of move | `pacing-calendar` ("student answers, punctuality…"), `approved-times` |
| Ownership: students and other teachers refused | `pacing-calendar`, `calendar-scopes` |

## Found and corrected on the way

- **Deadlock between a Cookbook reorder and a pacing move.** See STAGE_B.md. The new test fails with the old code.
- One rehearsal check compared students in random database order. The order is now fixed; the values were always equal.

## Seen, not changed

- One in 100 random starting Crawler names ends in 69 and is refused by the name rules (P3, reported December 26). It made `student-registration` fail once; five repeats passed.

## Not done

- **Physical Mac and iPad.** Use [MAC_AND_IPAD.md](MAC_AND_IPAD.md).
- The original timing probe of the independent reviewer never reached this workspace. The probe here was rebuilt from its written steps.
