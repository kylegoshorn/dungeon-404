# Cookbook reorder and schedule changes at the same instant: December 29, 2026

**Corrected on `feature/january-cookbook-lock-correction`. Independently approved December 29, 2026, at `e614036bc4b8281ca91621ba7288e48c8c59d66d` (`docs/launch/acceptance/README.md`). Not merged, not deployed.**
Base: the frozen January release `afcb4cb5ff0452150713435bc4cc258a86dcef60`. Correction: `93d48b11f73b0fc5d82ba392546bbdd0898a31ad`.
No migration, no dependency, no hosted database. Fictional data only.

## 1. What was wrong (P1, already in the frozen release)
Every schedule change locks a grade's classes by class ID. The Cookbook locked them by period. Saving both in the same instant could leave each waiting for the other. PostgreSQL then cancels one, and the teacher sees an error. Nothing was half saved, and trying again worked.

There was a second, related order: Confirm All Lessons holds the **lesson** first and then the classes. A reorder for "both" (this quarter and the permanent curriculum) and its undo held the classes first and then the lessons. Sorting the classes alone would have left that deadlock.

## 2. Correction
One application file, `src/lib/cookbook/server.ts`. One order everywhere: this grade's sequence, the lessons, the classes by class ID.

| Where | Change |
|---|---|
| Reorder | The permanent lesson order is written before the class plans, not after. All classes are locked by ID with the existing `lockClassSchedule` |
| Undo | Takes the same sequence lock first. For "both", it holds the lessons before the classes |

What is written, the preview, the version checks, the messages and who may do it are unchanged. `vercel.json` only names this branch as "no automatic deployment".

## 3. The Stage B version was not copied
The correction on the calendar branch (`35d7549`) sorts the classes but misses the lesson order. In the wider test it still deadlocks Confirm All Lessons against "both" and against its undo. It also **adds** a deadlock with "permanent", which the frozen release does not have. The reviewer's probe only used "this quarter", so it could not show this. The calendar branch needs this correction before it is accepted.

## 4. Results
PostgreSQL 17.12, Node 22.24.0, telemetry off.

| Check | Frozen release | Corrected |
|---|---|---|
| Reviewer's original deadlock probe, 3 x 10 | 30 deadlocks | **0**, both sides saved 30 of 30 |
| Wider forced test: 4 Cookbook changes x 3 schedule changes, each side first, 10 times (240) | 180 deadlocks | **0** |
| Unforced: 8 teacher tabs at random for 40 seconds | 45 deadlocks | **0** in about 11,600 actions |
| Reviewer's original timing probe | (passed in the review) | passed, approved time kept |

After each of the 240 collisions the test compares the database: both classes have the same order, no lesson lost or doubled, Bell Work for both classes or neither, each student once with the class time. Student answers, XP, one approved time and every table outside the change stay identical. A refused reorder is then saved from a fresh preview.

30 of the 240 end with a refusal, as they must: today's lesson was confirmed for the students first, so it can no longer be moved. The teacher reads "Only upcoming lessons can be reordered…".

| Suite, PostgreSQL 17 | Result |
|---|---|
| Preparation order | 295 of 295 |
| Opening matrix | 257 of 257 |
| Approved times | 12 of 12 |
| Opening boundary | 12 of 12 |
| New `cookbook-lock-order` | 2 of 2 |
| Cookbook 9, pacing 3, quarter calendar 4, academic calendar 5, school dates 9, schedule concurrency 1, delay after confirm 3, Morning Setup 2 and 4, pacing display 16, weekly export 3, grade tracking 3, migrations 10 | all passed |
| Curriculum import 5, 2 and 2, quarter setup 5, lessons 1, season 6, Bell Work 3, attendance 4, East Time 12, Ascension 10 and 5, network recovery 14 | all passed |
| Sign-in 39 and 11, name races 8, registration 13 | all passed |
| **Total, 34 suites** | **790 of 790** |

| Other | Result |
|---|---|
| Whole suite, built-in database | 138 files, 1,159 tests: 1,055 passed, 0 failed, 96 skipped, 8 todo (older) |
| TypeScript, lint (no new findings), production build | passed |

**Failures and reruns.** The first draft of the correction refused every undo of "both". The new test caught it before anything was committed, and it now requires the exact result of every collision. While the new test was being written, it failed on its own mistakes (table names, sort order). No required suite failed or had to be repeated on the correction commit.

The five sign-in, registration and Ascension acceptance suites were started once while no database was running (the test computer had restarted) and stopped with "connection refused". With the database running, all 76 passed. The aborted logs are in the evidence.

**Skipped:** 22 speed measurements that only run on request. The other 74 skipped tests need PostgreSQL 17 and ran there.

**Not run again:** the full classroom rehearsal; nothing in the results called for it. **Not done:** physical Mac, iPad, projector and school Wi-Fi checks.

## 5. Findings
| | |
|---|---|
| P0 | None |
| P1 | The deadlock above: corrected here, waiting for independent acceptance |
| P2 | None found |
| P3, new, not changed | Applying a curriculum workbook in the same instant as a **permanent** reorder can also deadlock: both lock lessons, in different orders. Same in the frozen release. The import is refused, nothing is saved, and it can be repeated. No class or student is involved. Until corrected: do not reorder while importing |
| P3, known, not changed | 1 in 100 suggested Crawler names ends in 69 and is refused |
| P3, known, not changed | Sign-in speed test close to its limit on a busy computer |

## 6. January
The upgrade script checks migrations 100–102 by their checksums; none changed, so it stays valid. Only the approved commit in `docs/launch/9_PRODUCTION_PREPARATION.md` is new. Going back means checking out the frozen commit; there is no data to undo.

Permanent tests: `tests/cookbook-lock-order.test.ts`. The collisions need a disposable PostgreSQL 17; the order itself is checked without one.
