# Approved Bell Work times: P1 correction (December 26, 2026)

> **December 27:** the retest did not approve this version. Bell Work could still move at the opening moment (P1), and the teacher message in section 3 did not separate late from closed (P2). Both are corrected in `docs/opening-boundary/REPORT.md`.

**The defect is reproduced, corrected and covered by permanent tests. It has not been reviewed independently yet.**
Starting point `912717445dc37c57762bec125be385c0ddb4dcc4`. Fix commit `4407b278750f19f115ebda0adab63fbea4ecc0a5`; later commits change documents only.
No new migration, no game or artwork change, nothing merged or deployed, no hosted database touched. Fictional data only.

The evidence ZIP named in the request did not reach this workspace. The probe was rebuilt from the five written steps and shows the reported result. ChatGPT Work should still run its original `timing-override-probe.mts`.

## 1. The failure, before the correction
PostgreSQL 17.12, period 8.1, `evidence/probe/before.txt`:

| Step | Class | Approved student | Another student |
|---|---|---|---|
| Prepared, standard day | 9:18 / 10:00 | 9:18 / 10:00 | 9:18 / 10:00 |
| Individual time approved | 9:18 / 10:00 | **10:43 / 11:10** | 9:18 / 10:00 |
| Two-hour delay | 10:43 / 11:10 | 10:43 / 11:10 | 10:43 / 11:10 |
| Standard again | 9:18 / 10:00 | **9:18 / 10:00, wrong; the note stayed** | 9:18 / 10:00 |

## 2. Cause
`moveUnopenedSession` treated a student as "follows the class" when their times equalled the class times. During the delay the approved times were equal by coincidence, so going back to standard moved them. An approval equal to the standard times was lost even sooner, at the delay itself.

The defect came in with `34e75b8`, after the approved baseline `9f1722b`. It was never deployed, so no real approval was affected.

## 3. Correction
**The recorded approval decides, not the times.** Existing records are enough:
- Individual times are approved in one place, `attendanceAction`. Since that feature's first commit it writes an audit entry (`bell.timing` or `bell.makeup`) naming the session and the student, in the same transaction as the times. Makeups also have their own record. The app has no code that deletes these entries.
- `approvedTimes` reads those records. The private note is never read, so a note, an attendance mark or an excuse does not freeze a student's times.
- Equal times still have one use, and it can only protect: a row that differs from the class without a recorded approval is left alone.

**At the same moment.** The schedule change locks the student rows first, in the order approvals use, and reads the approvals in a new statement. An approval being saved is waited for and kept. An approval that arrives during a change waits, and is then checked against the opening time now in force.

**A student added through the enrollment review** now takes the same lock as a schedule change, so they cannot receive class times that were just replaced.

**A consequence the teacher must see.** An approval for 9:18 / 10:00 is kept on a delay day, when Bell Work opens at 10:25. That student could not submit. The app does not guess a new time. After saving, the teacher reads: "Approved student times that now end before Bell Work opens: 1 in 8.1. Approve a new time for them on the Bell Work page." The message gives a count and class, never a name. It appears in all three places that change a school day: Today's schedule, the School day control and the calendar.

## 4. Files changed
| File | Change |
|---|---|
| `src/lib/bell-work/school-day.ts` | The correction, and the count for the message |
| `src/lib/bell-work/attendance.ts` | A timing approval is checked against the current opening time |
| `src/lib/bell-work/enrollment-review.ts` | Same lock as a schedule change |
| `src/lib/bell-work/school-day-model.ts`, `src/lib/calendar/academic.ts` | The message; the calendar passes the count on |
| `home-schedule.tsx`, `bell-display/school-day.tsx`, `calendar/client.tsx` in `src/app/teacher` | Show the message |
| `tests/approved-times.test.ts` | 12 permanent tests |
| `scripts/full-class/timing-override-probe.mts`, `approved.ts`, `run.sh` | The probe; the browser rehearsal |

No existing test was changed or removed.

## 5. Permanent tests
On the old code 10 of the 12 fail. The other two are safety checks that already held: opened work, and many changes at once.

| Asked for | Test |
|---|---|
| Standard, delay, standard | 1, 2 |
| Standard, Wednesday, standard; repeated changes | 2 (12 changes in a row, including no school) |
| Approval equal to the original or the destination schedule | 2, 9 |
| Deadline only; closing time only (the app always saves both; one stays at the class time) | 2, 7 |
| Ordinary students; notes, attendance marks and excuses | 2 |
| Newly enrolled students, both ways they can be added | 4, 11 |
| Opened sessions, answers, submission times, punctuality, XP | 8 |
| Approval and audit records unchanged | 2 |
| Access until the approved closing time, punctuality, one award, grading record, weekly export | 7 |
| The calendar page; the teacher message | 5, 6 |
| Changes and approvals at the same time | 9, 10, 11, 12 (two real connections) |

## 6. Teacher and student screens
`FULL_CLASS_STEP=approved`, the built website, 13 of 13 checks in Chromium and in WebKit. The teacher approves the time on the Bell Work page, sets the delay and goes back.

| Place | Result |
|---|---|
| Today's schedule on the teacher home page | Classes move, the approved time stays, the message appears when needed |
| Student iPad size | "On-time until 10:43 AM · Closes 11:10 AM"; a classmate sees 9:18 and 10:00 |
| 10:20, class closed | Only the approved student can submit; the countdown runs to 10:43 |
| The answer | On time, one award |
| Teach Live | Approved student on time, the others missing |
| Weekly Excel file | On time, due 10:43, "adjusted deadline"; the others due 9:18 |

The grading record is checked in test 7. The School day control and the calendar's own screen use the same function and message; the calendar's save is covered by test 5, not by a browser.

## 7. Results
| Check | Result |
|---|---|
| Probe, corrected code | Pass |
| New tests, PostgreSQL 17 | 12 of 12 |
| Full suite, PostgreSQL 17 | 700 passed, **1 failed, then passed**, 22 skipped, 8 future work |
| Full suite, PGlite | 647 passed, **1 failed, then passed**, 75 skipped, 8 future work |
| Existing schedule and concurrency tests, importer tests | Passed, inside the suites above |
| TypeScript, lint, production build, security audit | Clean; 0 known vulnerabilities |
| Teacher day | 23 of 23 in Chromium and in WebKit |
| First school week, five classes of 26 | 116 of 116 |
| GitHub, on the fix commit | All 79 jobs passed on the first try (74 browser, 5 verification) |

**The two failures**, kept in `evidence/first-failures`:
1. PostgreSQL 17: a sign-in speed limit. 30 sign-ins took 407 ms over the limit's base instead of under 250 ms, while a second suite used the same computer. Alone, that test passed 3 of 3 and its whole file passed 39 of 39. Sign-in code is unchanged.
2. PGlite: a random name, "HiddenRune69", was refused by the name rules. This is a real older P3, described below. Repeat runs passed 3 of 3. That code is unchanged.

**Not run for this correction:** the original evidence probe (not received), physical iPad, projector and school Wi-Fi, WebKit 18.4, the backup and migration rehearsals (those scripts and `db/` are unchanged), the art and collection browser runs outside GitHub, and anything hosted.

## 8. Remaining findings
| Level | Finding |
|---|---|
| P0, P1, P2 | None known |
| P3, new | 1 in 100 random starting Crawler names ends in 69, which the name rules refuse when a student types it. A new student gets such a name automatically. With about 130 students, at least one is likely. A teacher can change a name today; a small correction needs Kyle's yes |
| P3, new | An approval cannot be withdrawn. Setting a student back to the class times counts as an approval of those times, so that student no longer follows a later schedule change that day. The teacher sets a new time |
| P3, older | The export writes "adjusted deadline" only when the deadline differs from the class. An approval that changes only the closing time shows the correct due time but no label |
| P3, accepted earlier | See `docs/launch-readiness/REPORT.md` |
