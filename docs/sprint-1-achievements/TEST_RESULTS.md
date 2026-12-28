# Test results

Run on December 28, 2026, on Linux, with fictional data only. PostgreSQL 17.12 ran as a throwaway server in this container. All logs are in `evidence/` of the review ZIP.

## Summary

| Check | Approved classroom version | With Sprint 1 |
|---|---|---|
| Complete regression suite, PostgreSQL 17 | 1,295 tests: 1,265 passed, 0 failed, 22 skipped, 8 open | **1,423 tests: 1,393 passed, 0 failed, 22 skipped, 8 open** |
| Complete regression suite, in memory | 1,157 tests: 1,054 passed, 0 failed, 95 skipped, 8 open | **1,285 tests: 1,181 passed, 0 failed, 96 skipped, 8 open** |
| TypeScript | 0 errors | 0 errors |
| Lint | 216 known findings | No new finding, the same 216 |
| Production build | not repeated | Passed |
| Browser checks | new in this sprint | **400 of 400 passed** in 8 runs |
| Deliberate errors | new in this sprint | **109 of 109 caught** |

- **Skipped:** 22 speed benchmarks that only run on request. In memory, the tests that need a real PostgreSQL server are skipped too. They ran on PostgreSQL 17.
- **The 8 open entries are reminders** for checks on real devices or hosted previews, such as a physical iPad. They were open before.

## New tests in the regular suite: 128

| File | Tests | What it proves |
|---|---|---|
| `achievement-rules` | 40 | Every requirement, all three grades, short quarters, absences, late enrollment, texts and goals agree |
| `achievement-awards` | 21 | All badges from real records, corrections, undo, titles, quarters, typing without XP |
| `achievement-concurrency` | 8 | Eight runs at once, awards and corrections in the same moment |
| `achievement-catch-up` | 10 | Normal visits do the work, never during Bell Work or the class |
| `achievement-pages` | 9 | Own records only, own classes only, off means off |
| `progression-*`, four files | 40 | Prepared rules for later sprints |

## Your verification list

| Your point | Result |
|---|---|
| All achievement requirements | Every one of the 23 active badges is awarded from real records in the database. Students just below a goal do not get it |
| Exactly once under concurrency | Eight runs at once, awards by hand and corrections in the same moment: one badge, one title, one message |
| Duplicate imports and retries | A repeated run, a broken run and a repeated weekly import change nothing |
| Undo and taking back | Undone XP does not count. A badge you took back stays away, with its title |
| Absences, excused work, late enrollment | Never a miss. Goals only get smaller |
| Grade 6 typing | Replaces Bell Work in every routine badge. The confirmation and the weekly file, both sent twice, give 25 XP once |
| Shortened weeks and quarter boundaries | Three minutes for each class day, smaller goals, and XP of an old quarter does not count in the new one |
| Everything off has no effect | No award, no message, no menu change, no run |
| XP, loot and classroom behavior unchanged | All existing tests pass. Awards add no XP and no box |
| Bell Work timing and preparation protection | The existing tests for the opening moment, approved times and preparation order all pass |
| Student and teacher pages | Chromium and WebKit, landscape and portrait |

## Browser checks

Chromium and WebKit, each at 1080 × 810 and 810 × 1080, each with two situations: from "everything off" to "running" (58 checks) and a running quarter (42 checks). **An emulated iPad, not a physical one.**

They cover the whole way of a teacher: choose, preview, switch on, check, take back, award by hand, confirm typing, approve a quarter, switch off. They also measure touch size, contrast, text size, sideways scrolling and privacy.

## Do the tests notice mistakes?

I put 109 deliberate errors into copies of the code, one at a time. **All 109 were caught.**

| Group | Errors | Examples |
|---|---|---|
| Requirements and settings | 34 | Grade 6 needs eight weeks, an absence counts as a miss, one Bell Work answer is a full week |
| Awards and catch-up on PostgreSQL 17 | 45 | Blank answers count, a badge comes back after it was taken back, a check runs during Bell Work |
| Prepared rules of later sprints | 30 | Ungraded work counts as zero, a break uses up a week |

## Not tested

- A physical iPad, VoiceOver and a real classroom Wi-Fi.
- Real classes and a hosted database. Both were excluded by your order.
- **The speed on the hosted server.** In this container the first check of one class took about 0.6 seconds (30 students, a whole quarter of records, 390 badges), a later one about 0.03 seconds. A check stops by itself after six seconds and goes on with the next visit.
