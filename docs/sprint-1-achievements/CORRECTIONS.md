# The four corrections after the first independent review

**Rejected checkpoint:** `eebb8277b741adb032b993a604a221bd4ac073aa`. The corrected checkpoint is named in `PACKAGE_INFO.txt`. No migration, no new package, nothing switched on.

| Finding | Correction commit | Regression tests | Diagnostics |
|---|---|---|---|
| 1 · P1 Bell Work | `4fac756` | `achievement-corrections` part 1, `achievement-catch-up`, `achievement-concurrency` | B1 to B8 |
| 2 · P1 Quarter | `4fac756` | `achievement-corrections` part 2, `achievement-concurrency` | Q1 to Q3 |
| 3 · P2 Lesson checks | `530970c` | `achievement-corrections` part 3, `achievement-rules` | C1, C2 |
| 4 · P2 Typing weeks | `530970c` | `achievement-corrections` part 4 | T1, T2 |

The tests came with `de0c577`, the browser checks and one clearer sentence with `06d25e2`. One mistake in a new test was corrected in `2efd67d`. Results of every run: [TEST_RESULTS.md](TEST_RESULTS.md).

**The evidence archive with the original scripts did not reach me.** I rebuilt the diagnostics from the written findings and ran them on the rejected version first. Please run the original scripts again as well.

## 1. Bell Work always comes first

| Reproduced on the rejected version | Rejected | Corrected |
|---|---|---|
| Evaluation starts, then Bell Work opens | 3 students awarded while it was open | 0 after the opening |
| A Bell Work answer behind an evaluation | Waited 6.72 s | Waited 0.19 to 0.23 s |
| Evaluation while other locks are held | 6.84 s, over its budget | 0.24 to 0.32 s |
| Late time, approved longer time, makeup session, revision | Evaluation ran in all four | Does not run |
| Ten visits at once | 10 evaluations | 1 evaluation |

**What changed**
- One guard (`bell-guard.ts`) knows every time in which any student can still hand in: late, longer times, makeup sessions, revisions.
- It uses the database clock and the same times as the student's own "Send" button. It looks again after the student's lock is held and once more before saving. If Bell Work opened meanwhile, that student's award is undone and comes later.
- A busy student is skipped, not waited for. Limits: 0.2 s for a lock, 0.5 s for one database step, 1.2 s for one student, 6 s for a visit.
- One evaluation at a time in the whole school. If it breaks off, its place is free again after 30 seconds.
- Whatever was left is finished by later normal visits. There is no scheduled service.

## 2. Quarterly badges start only with the approved change of quarter

| Reproduced on the rejected version | Rejected | Corrected |
|---|---|---|
| Dates of the running quarter edited after an approval | 10 badges and 3 titles started at once | Nothing starts |
| The approved next quarter begins | It got nothing, the approval was already used | It gets its ten badges |

**What changed**
- The approval remembers the quarter that was running. It is used only when the teacher or administrator confirms the change from exactly that quarter to the next.
- The code that starts the badges is called in one place, the change of quarter. A test makes sure no visit, page, script or deployment refers to it.
- An approval that does not fit ends unused, with a note in the history. Pressing twice changes nothing.
- First Boss Down, Clean Sweep and Boss Cleanup Crew stay inactive. Earlier badges and titles stay exactly as they were.

## 3. Only a teacher cancels a lesson check

| Reproduced on the rejected version | Rejected | Corrected |
|---|---|---|
| Three correct answers, three classmates absent | 0 of 3 counted | 3 of 3 counted |
| Badge "Systems Check" for that student | Not awarded | Awarded |

**What changed**
- The rule about one third of the class is gone. Few answers only show the teacher a hint with the numbers. Doing nothing is fine.
- "Cancel this check" and "Count it again" are explicit, kept in the history with name and numbers, and limited to the teacher's own classes.
- Absent and excused students do not owe the check. Answers and XP always stay.
- Requirement, progress bar and rule still read the same number. The student texts name the only two reasons a check does not count.

## 4. Typing weeks of all quarters

| Reproduced on the rejected version | Rejected | Corrected |
|---|---|---|
| Six finished weeks, then a new quarter | 4 weeks | 6 weeks |
| Keyboard Gladiator (six weeks) | Not awarded | Awarded |

**What changed**
- Every finished week has one identity: its quarter and its Monday. The same week in two records counts once, and week 1 of two quarters counts as two weeks.
- Your confirmation decides about its week. "Not finished" and "excused" do not count, also after the quarter.
- The confirmation still gives 0 XP. The 25 XP come only from the weekly gradebook import.
- Badges earned before the correction stay.

## Remaining findings

| Level | Finding |
|---|---|
| P0, P1, P2 | None known |
| P3, on purpose | A longer Bell Work time for one student that ends today postpones all badges until it ends. Nothing is lost |
| P3, on purpose | An approval ends unused if the main switch is off at the change of quarter. The page warns before |
| P3, on purpose | "Few answers" looks at one third of the students in class. It only controls the hint |
| Observation, older | One sign-in speed test depends on how busy the computer is and failed in one of three complete runs. Its code is unchanged since the approved version |
| P3, older, left alone as ordered | Random starting names that end in 69 are refused by the name rules, which can make one older test fail by chance |
| Your P3 and your observation | Not corrected, because only the four findings were authorized. Their text was in the archive that did not arrive |
