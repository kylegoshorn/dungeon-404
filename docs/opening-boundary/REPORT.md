# Bell Work at the opening moment (P1) and the teacher message (P2): December 27, 2026

**Both findings are corrected and covered by permanent tests. Not reviewed independently yet; the release stays on hold until it is.**
Starting point `e9fe371df6287c3b75f75beb5ca44b6c7d361677`, which the retest did not approve. Correction in `4ee471e26911c9bf8c8e9aa5c8f87cf605a4713e`. The next commit changes only the browser rehearsal script; later ones only documents.
No migration, no new feature, no artwork, nothing merged or deployed, no hosted database. Fictional data only.

## 1. P1: Bell Work could move after it had opened
| A schedule change waited for | Before | Now |
|---|---|---|
| A student's submission, while Bell Work opened | The answer and XP were saved, then the session moved to the delay times. The student could not revise | Nothing moves. The student can revise |
| A student's row (a teacher saving attendance), while Bell Work opened | The session moved, and a classmate's valid answer was refused | Nothing moves. The classmate's answer is accepted, on time |

**Cause.** `moveUnopenedSession` checked "not opened, no answer" in the same statement that waited for the lock. PostgreSQL does not check again when the row it waited for was only locked, not changed. A second wait, for the student rows, came after the check.

**A related case found while correcting it.** When one change covers several classes, the first class was moved and then stayed locked while the change waited for the second class. It could pass its own opening that way: its students waited, then were refused. The correction above alone would not have stopped this.

**Correction**, in `src/lib/bell-work/school-day.ts`:
1. `moveUnopenedSession` takes both locks first. Only then, in a new statement, does it read the database clock and the answers.
2. `holdPreparedDays` takes every lock for all classes and days of a change before the first class moves.
3. `confirmUnopened` is the last step before saving. If a class that was moved has reached its old opening time meanwhile, the whole change is undone and the teacher reads: "Bell Work opened while saving. Nothing changed. Save the schedule again; Bell Work that is open keeps its times."

**No deadlocks.** Always the same order: class locks, session, then student rows by ID. Submissions, attendance and approvals use the same order for session and rows. Classes are now locked in ID order; before, the second class lock followed the order of the request.

| Path | Function |
|---|---|
| Today's schedule; School day control | `setSchoolDay` |
| Calendar: closures, delays, removing them | `planAcademicCalendar`, which calls `setSchoolDay` for each day |
| Calendar: custom bell times | `planAcademicCalendar`, which calls `moveUnopenedSession` directly |
| Missed day, "closure" | `setSchoolDay`; "No school" never moves prepared Bell Work |
| Full schedule editor (`saveSchedule`) | Never touches prepared Bell Work |

## 2. P2: the teacher message
| Approved time, delay opens 10:25 | What the student can do | The teacher now reads |
|---|---|---|
| 9:18 / 10:00 | Nothing: the window is over | "Approved student times that now end before Bell Work opens: 1 in 8.1. Approve a new time for them on the Bell Work page; until then they cannot submit." |
| 9:18 / 11:00 | Submit, marked late | "Approved on-time deadlines that now pass before Bell Work opens: 1 in 8.1. These students can still submit until their approved closing time, but not on time. Approve a new time if that is not what you want." |

If both apply, both appear with their own counts. No names are shown. Same text on all three screens.

## 3. Files
| File | Change |
|---|---|
| `src/lib/bell-work/school-day.ts` | The correction; two counts instead of one |
| `src/lib/calendar/academic.ts` | Holds all days first, checks last, passes both counts on |
| `src/lib/bell-work/school-day-model.ts` | The two messages |
| `home-schedule.tsx`, `bell-display/school-day.tsx` in `src/app/teacher` | Type of the result only |
| `tests/opening-boundary.test.ts` | 12 new permanent tests |
| `scripts/full-class/approved.ts` | Browser rehearsal: one new check, one stricter |

No existing test was changed or removed.

## 4. Results
PostgreSQL 17.12, Node 22.23.5, telemetry off, clean checkout.

| Check | `e9fe371` | Corrected |
|---|---|---|
| Opening-boundary probe | 3 passed, **6 failed** | **9 of 9** |
| New permanent tests | 2 passed, **10 failed** | **12 of 12**, and 10 repeats, all 12 of 12 |
| Approved-times tests | 12 of 12 | 12 of 12 |
| Approved-time probe | Pass | Pass |
| Full suite, PostgreSQL 17, first run | not run | 712 passed, **1 failed**, 22 skipped, 8 future work |
| Full suite, PostgreSQL 17, second run | not run | 713 passed, 0 failed, 22 skipped, 8 future work |
| Full suite, PGlite | not run | 652 passed, 0 failed, 83 skipped, 8 future work |
| TypeScript, production build | Clean | Clean |
| Lint | not run | No new findings |
| Browser rehearsal of approved times | not run | 14 of 14 in Chromium and in WebKit |
| GitHub's own checks, on `43638c8` | | All 79 jobs passed on the first try (74 browser, 5 verification) |

One of the 10 failures on the old code is the test of the new last check, which did not exist there.

**The one failure** is an older P3, not this correction: a random name, "PatientTurtle69", was refused by the name rules (`tests/crawler-progression.test.ts`). It appears by chance. It was left alone as instructed. Both outputs are in `evidence/after`.

**Is every safeguard needed?** Each was removed once in a scratch copy, and the new tests noticed every time: the check after the locks (9 tests fail), holding all classes first (3), the last check before saving (1). See `evidence/after/safeguard-removal.txt`.

**The tests cover:** both P1 cases, on `setSchoolDay` and on the calendar; one stored answer, one award, original submission time and punctuality, a revision afterwards; several classes in both orders; the undone change; moving before and staying after the opening without a wait; many changes, submissions and attendance marks at once without a deadlock; both messages, alone and together, compared with what the student can really do.

## 5. Known limits
| Level | Finding |
|---|---|
| P0, P1, P2 | None known |
| P3, older, not corrected as instructed | Random starting names ending in 69; an approval cannot be withdrawn; the export label for a changed closing time only; see `docs/timing-correction/REPORT.md`. Earlier ones: `docs/launch-readiness/REPORT.md` |

- Between the last check and the saved change lies the database's own save, normally milliseconds. If Bell Work opens in exactly that instant, the class moves as if the change came just before the opening. No answer can be lost or moved: a submission waits for the change, then sees the times in force.
- Everything for a change is held until it is saved, so a submission or attendance mark at that moment waits briefly.
- GitHub's PostgreSQL job runs the schedule-concurrency test, not this file. Without `TEST_DATABASE_URL`, the 8 tests that need two connections are skipped.
- Not tested: a physical iPad, the projector, school Wi-Fi, anything hosted.
