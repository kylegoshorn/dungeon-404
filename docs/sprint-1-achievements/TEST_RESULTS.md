# Test results

Run on December 28, 2026, on Linux with Node 22.23.5 and fictional data only. PostgreSQL 17.12 ran as a throwaway server in this container. All logs are in `evidence/` of the review ZIP.

**The application code was final at `06d25e2`.** The test corrections came with `2efd67d`, which all final runs below used. Later commits change documents, pictures and the package script only.

## Summary

| Check | Tests | Passed | Failed | Skipped | Cancelled | To do |
|---|---|---|---|---|---|---|
| Complete suite, PostgreSQL 17, first run | 1,458 | 1,427 | **1** | 22 | 0 | 8 |
| Complete suite, PostgreSQL 17, second run | 1,458 | 1,427 | **1** | 22 | 0 | 8 |
| **Complete suite, PostgreSQL 17, third run** | 1,458 | **1,428** | **0** | 22 | 0 | 8 |
| **Complete suite, in memory** | 1,320 | **1,211** | **0** | 101 | 0 | 8 |

| Check | Result |
|---|---|
| Four findings, diagnostics on the rejected version | 14 expectations not met: all four defects appear |
| The same diagnostics on the corrected version | **5 of 5 repeats without a defect** |
| Concurrency, catch-up and correction tests | 53 of 53, **5 repeats** |
| Deliberate errors | **138 of 138 caught** |
| Browser checks | **452 of 452 passed** in 8 runs |
| TypeScript, production build without telemetry | 0 errors, passed |
| Lint | No new finding, the same 216 as before |

- **Skipped:** 22 speed benchmarks that only run on request. In memory, tests that need a real PostgreSQL server are skipped too. They ran on PostgreSQL 17.
- **To do:** 8 reminders for real devices or hosted previews, open since before this sprint.

## The two first failures

Both are kept in `evidence/`.

1. **First run: a mistake in one of my new tests.** It counted Keyboard Gladiator in the whole fictional school, where 25 seeded students already have it, instead of in its own class. The application was right. Corrected in `2efd67d`. Because a test that always fails could also make the deliberate errors look better than they are, that script now proves the unchanged code first. All 138 errors were repeated after that.
2. **Second run: a speed limit for signing in.** The slowest of 30 simultaneous sign-ins was 288 ms over the computer's own hashing time; the limit is 250 ms. Three other test files were using the same processor.
   - Sign-in code and test are identical to the approved classroom version `afcb4cb`.
   - It ran 20 more times alone on each version, in turn. While I was converting pictures on the same computer, one of five runs of the corrected version was over the limit (278 ms). With nothing else running, all 15 pairs were within it: at most 184 ms on the corrected version, 163 ms on the approved one.
   - **This test depends on how busy the computer is. It may fail again on a slow machine.** I did not change it.

## Bell Work and evaluation at the same moment

| Measured | Rejected version | Corrected, 5 repeats |
|---|---|---|
| Wait of a Bell Work answer behind an evaluation | 6.72 s | 0.19 to 0.23 s |
| Evaluation while others hold locks (limit 6 s) | 6.84 s | 0.24 to 0.32 s |
| Evaluations started by ten visits at once | 10 | 1 |
| Students awarded after Bell Work opened | 3 | 0 |

**With a whole school year of records** (33,270 roster rows, 30 students, 390 badges) one student was locked for 35 ms on average and 46 ms at most. The whole class took 1.2 s.

## Protections from before

| Group on PostgreSQL 17 | Result |
|---|---|
| Achievements and progression | 163 of 163 (123 achievements, 40 progression) |
| Preparation order | 295 of 295 |
| Timestamp matrix | 257 of 257 |
| Opening moment | 12 of 12 |
| Approved times | 12 of 12 |
| Original timing diagnostics: opening moment, approved time, preparation race | 3 of 3 as required |

## New tests

`tests/achievement-corrections.test.ts` has 33 tests: 13 for Bell Work, 5 for the change of quarter, 9 for lesson checks and 6 for typing weeks. The tests for simultaneous requests and for catching up grew by one each. No older test was weakened. Tests that described the old one-third rule or the old quarter start now describe the ordered behavior.

## Do the tests notice mistakes?

| Group | Deliberate errors | Caught |
|---|---|---|
| Requirements and settings | 34 | 34 |
| Awards, Bell Work guard, quarter, lesson checks, typing on PostgreSQL 17 | 74 | 74 |
| Prepared rules of later sprints | 30 | 30 |

On the way there, seven errors were not caught at first. The tests were made stronger for them; the first results are in `evidence/6-deliberate-errors/first-attempts`.

## Browser checks

Chromium and WebKit, each at 1080 × 810 and 810 × 1080, each with two situations: from "everything off" to "running" (71 checks) and a running quarter (42 checks). New are the hint for few answers, cancelling a check, counting it again and the explanations. **An emulated iPad, not a physical one.**

## Limits of this verification

- **Your evidence archive did not reach me.** The diagnostics are rebuilt from the written findings. While I built them, one version of my own script waited for itself and was corrected before the runs above.
- Not tested: a physical iPad, VoiceOver, a real classroom network, real classes, anything hosted.
- Speeds are from this container, not from the hosted server.
