# Preparing Bell Work during a schedule change: December 28, 2026

**Corrected and covered by permanent tests. Not reviewed independently yet; the release stays on hold until it is.**
Starting point `cb5e17469e42b662781fb89f28d645cb5b56c028`. Correction in `b0844a8cc0b90cf0fb7dd6665163bf3a22ca5ac0`; later commits change documents only.
No migration, no new feature, no artwork, nothing merged or deployed, no hosted database. Fictional data only.

**The earlier report was too mild.** It called this a P3 that could only give old bell times. The full check shows that Bell Work could also be created on a day that was just being closed. That is a **P2**.

## 1. Every way to prepare Bell Work
Bell Work is created in one place, `openBell` in `src/lib/bell-work/server.ts`. Six routes lead to it. Every schedule save holds one lock per class (`pacing:`) until it is finished.

| Route | Took that lock before reading the schedule? | Now |
|---|---|---|
| Bell Work page, Open (`openBell`) | **No** | Yes |
| Lesson page, Publish Display + Bell Work (`publishLesson`) | **No** | Yes |
| Customize Display, save and open Bell Work (`publishQuickBell`) | **No** | Yes |
| Pacing page (`publishEntry`) | Yes | Yes |
| Grade display, publish to students (`publishGradeLesson`) | Yes, but in the order the page sent | Yes, always in ID order |
| Morning Setup (`lockGradeDay`) | Yes | Yes |

Unlocking and locking a grade again (`relockGradeDay`) never creates Bell Work and already took the lock.

## 2. What was wrong
| Gap | Effect |
|---|---|
| `openBell` read the schedule, the holidays and the quarter's days off, and only then waited | Three routes used a schedule that was being replaced |
| The academic calendar looked for existing Bell Work **before** it held the lock | It could close a day whose Bell Work was being prepared at that moment. For classes without a pacing plan this happened on **all six** routes |

## 3. Correction
1. `openBell` takes the class lock and the roster lock first. Class, season, schedule, holidays and days off are read only after that, so they are the saved ones.
2. The publishing routes take the class lock before the display lock, as Morning Setup and the pacing page already did. Without this, item 1 would have allowed a deadlock.
3. Routes for several classes take all class locks first, in ID order.
4. The academic calendar looks for Bell Work on a closed day **again** once it holds all locks. If there is any, nothing is saved and the teacher reads the existing message.

The steps of "save and open Bell Work" moved unchanged from the page action into `publishQuickBell`, so the tests can run them.

## 4. Both orders, every schedule type
`tests/prepare-order.test.ts`: 6 routes, 22 schedule changes, both orders. One combination cannot exist (pacing page without a pacing plan), so 262 pairs. The first one is held unsaved; the test confirms that the second one is really waiting; then the first is saved.

**The 22 changes:** two-hour delay, Wednesday late start, normal, automatic (also on a Wednesday), no school, missed school day, reopened as automatic or with a delay; schedule editor: other bell times, holiday added and removed; academic calendar: delay, own bell schedule, snow day with and without a pacing plan, snow day removed or turned into a delay; season calendar: holiday added and removed; quarter calendar: day off added and removed.

| Order | The day becomes | Result now, on every route |
|---|---|---|
| Schedule first | Another schedule, or reopened | Bell Work gets the saved new times |
| Schedule first | Closed | Refused. No Bell Work, no published display, nothing marked as published |
| Bell Work first | Another schedule | The unopened Bell Work moves to it, as already accepted |
| Bell Work first | Closed by the academic, season or quarter calendar | The closure is refused as a whole |
| Bell Work first | "No school", missed day, or schedule editor | Saved. Bell Work that was already prepared stays, as before (section 6) |
| Bell Work first, day still closed | Reopened | Refused while closed; works after reopening |

Also tested: a schedule change that is undone (12 cases); no route holds anything another save needs while it waits (6); publishing, schedule and calendar saves all at once (12 rounds).

## 5. Results
PostgreSQL 17.12, Node 22.23.5, telemetry off.

| Wrong result among the 262 pairs | `cb5e174` | Now |
|---|---|---|
| Bell Work active on a closed day | **31** | 0 |
| Old bell times | **24** | 0 |
| Refused although the day was just reopened (press again) | **21** | 0 |

| Check | Result |
|---|---|
| New test file, PostgreSQL 17 | `cb5e174`: 202 passed, **93 failed**. Now: **295 of 295** (280 scenarios, 15 parent results) |
| New tests with all accepted timing tests, **5 repeats** | 576 of 576, five times. No deadlock |
| Accepted timing tests in those repeats | Timestamp matrix 257, opening moment 12, approved times 12 |
| Opening-boundary probe | 9 of 9 |
| Full suite, PostgreSQL 17 | 1,265 passed, 0 failed on the first run. 22 skipped, 8 future work |
| Full suite, PGlite | 1,054 passed, 0 failed on the first run. 95 skipped, 8 future work |
| TypeScript, lint, production build | Clean; no new lint findings |
| Browser rehearsal of approved times | 14 of 14 in Chromium and in WebKit |
| GitHub's own checks on `b0844a8` | All 79 jobs passed on the first try |

93 failures on the old code are 83 scenarios and 10 parent results. The old code also had a deadlock when several classes were published in two orders at once; the tests show it. In the old copy only the "save and open" steps were wrapped in a function so the same test could call them.

**Is every safeguard needed?** Each was removed once in a scratch copy, and the tests noticed every time: the second look by the calendar, the lock before the display, the fixed class order, the lock for "save and open". See `evidence/safeguard-removal.txt`.

**One set of repeats was discarded.** The disk of the test computer filled up during repeat 4 because every test creates its own database. Old test databases were removed and all five repeats started again. The output is in `evidence/repeats-disk-full.txt`.

## 6. Unchanged on purpose
- **"No school" after Bell Work was prepared** keeps that Bell Work with its times. The teacher excuses it. This is the documented behaviour, not a race: it is the same when the two are an hour apart.
- **The schedule editor** never moves Bell Work that was already prepared.
- **"Closure / snow day" on the pacing page** shifts the lessons of one class. It does not close Bell Work for that class; the missed-day tool, School day and the calendars do. Found while reading the code; unrelated to timing.
- **P3, older:** random starting names ending in 69; an approval cannot be withdrawn; the export label for a changed closing time only. See `docs/timing-correction/REPORT.md` and `docs/launch-readiness/REPORT.md`.
- The instant between the last check and the finished save, see `docs/opening-boundary/REPORT.md`, section 5.
- Not tested: a physical iPad, the projector, school Wi-Fi, anything hosted.
- Without `TEST_DATABASE_URL` the pairs run one after the other, which does not test waiting.

## 7. Files
| File | Change |
|---|---|
| `src/lib/bell-work/server.ts` | Locks first, then read; `publishQuickBell` |
| `src/lib/bell-work/roster.ts` | `lockClassSchedule`: the existing class lock, for several classes in ID order |
| `src/lib/curriculum/grade-display.ts` | All class locks first |
| `src/lib/calendar/academic.ts` | Second look for Bell Work on a closed day |
| `src/app/actions/lessons.ts` | Calls `publishQuickBell` |
| `tests/prepare-order.test.ts` | New |

No existing test was changed or removed. `school-day.ts`, with the accepted opening-time protections, is untouched.
