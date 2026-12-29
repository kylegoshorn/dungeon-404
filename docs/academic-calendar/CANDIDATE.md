# Calendar release candidate: report, December 29, 2026

**Not reviewed independently yet. Not merged, not deployed, no hosted database used, fictional data only.**

| | |
|---|---|
| Branch | `feature/calendar-release-candidate` |
| **Application checkpoint** | `b9011bd49ec093499285de340b8465ef245e8b5d` |
| Contains | the calendar branch `35d7549f3dc3` and the complete approved January correction `e614036bc4b8` (merged, not copied) |
| January fallback, unchanged | `e614036bc4b8281ca91621ba7288e48c8c59d66d` |
| Earlier frozen release, unchanged | `afcb4cb5ff0452150713435bc4cc258a86dcef60` |
| New migration | `105_day_closures_and_class_makeups.sql`; 100 to 104 unchanged |
| Upgrade tool, separate branch | `feature/calendar-upgrade-tooling`, see `UPGRADE_100_105.md` there |

## 1. What was corrected

### A. Deadlocks between two saves in the same moment (P1-01)

**Reproduced first:** the reviewer's 48 scenarios on `35d7549` gave 6 deadlocks again. A stricter version that holds the lesson first gave 12 in 16.
**Cause:** the Cookbook changed lessons after classes. The audit found more places where two saves could take the same things in a different order.

Every change now takes what it needs in one order:

> student names → the teacher's calendar → quarters → the Cookbook order → lessons → classes by class ID → class displays → class lists → Bell Work sessions → students

| Found in the audit | State |
|---|---|
| Cookbook order, "both" and "permanent", and their undo | corrected (January correction) |
| Planning a lesson again or creating a plan, against an edit of the same lesson | corrected |
| Quarter dates against a change of a class plan | corrected |
| Saving the display for several classes locked them in the order the page sent | corrected |
| Restoring or importing students of several classes locked the class lists in student order | corrected |
| The Cookbook read the class plans one by one, so a move saved in between gave a wrong refusal (never wrong data) | corrected |

Three permanent checks keep it that way: `lock-trace` records every lock of 25 kinds of change and refuses another order; `lock-matrix` lets every change meet every other; `scripts/qa/calendar-stress.ts` runs eight teacher tabs at random.

### B. Off after Bell Work was prepared (P1-02)

| Bell Work of that day | Set to Off | Open the day again |
|---|---|---|
| Prepared, not opened, nobody answered | allowed; the preview names it | the same Bell Work returns, with the same individually approved times |
| Opened, answered or graded, or the lesson was marked taught that day | refused in plain words; nothing changes | |

- On the day off there is no Bell Work, so nobody can be missing any: not in the student view, the class list, the grading center or the Excel export, and not a student who is approved later.
- Students approved while the day was off are added when it opens again.
- If another lesson is planned there meanwhile, the old Bell Work is not forced back. Individually approved times are carried over to the new Bell Work.
- A lesson the class had already been taught on an earlier day no longer blocks the snow day. This was found in the browser walk-through.

### C. Makeup for one class (P2-01)

- "Plan a makeup" gives that class the missed lesson with its **own display and its own Bell Work** on that day. The other classes of the grade keep the grade's lesson and get no extra work.
- The page says beforehand which grade lesson that class still needs because of the makeup. That lesson then waits in "Classes that need attention".
- "Teach again" stays the deliberate repeat for the **whole grade** and says so.
- The projector can show one class or the grade.

### D. Classes that have drifted apart

- One class's history (taught, excused, a makeup, a day off) no longer counts as "another plan". The grade stays one curriculum with independent dates.
- Every lesson a class did not get is listed with the reason. The teacher decides: plan a makeup, mark it taught, or not needed. Nothing is skipped or completed by itself.
- A class with a really different plan is lined up with the grade one lesson at a time. Saving is offered only after every difference has a decision.
- Morning Setup names earlier lessons that still need a decision, and a class whose own plan has another lesson today.

**From Miller Bell Work** only the lessons were used (join all periods, never mark without a record, no missing work on any path). No code was copied and nothing was changed there.

### Also found and corrected

**Permanent lesson order.** If a lesson was taught twice in the plan, saving a new permanent order gave two lessons the same place in the curriculum. The stress run found it. A repeat is now a second day of the same lesson, not a second lesson.

## 2. Diagnostics, before and after

PostgreSQL 17.12, Node 22.24.0.

| Diagnostic | Before (`35d7549`) | Candidate |
|---|---|---|
| Reviewer's 48 Stage B scenarios | 6 deadlocks | **0 of 48** |
| Reviewer's first, stricter draft of the next line | not repeated | 0 deadlocks; 1 of its 2 tests fails, because it demands that the Cookbook always wins. The reviewer replaced that sentence |
| Reviewer's stricter lesson-first diagnostic | 12 of 16 deadlocks | **0 of 16**, and 0 of 80 with ten rounds |
| Reviewer's original deadlock probe | 0 of 30 (30 of 30 in `afcb4cb`) | **0 of 30** |
| Reviewer's eight-tab stress, 40 seconds | not repeated | **0 deadlocks**, no database error |
| Eight tabs, all 25 kinds of change, 60 seconds | not possible | **0 deadlocks**, no database error: 1,226 saved, 2,228 refused in plain words, nothing broken |
| Every change against every other, held at every step | not possible | **0 deadlocks and 0 wrong results** in 1,283 pairs and 12,978 controlled collisions, four situations: before Bell Work is prepared, prepared, day off, opened. 39 times one side was asked to look again. See section 6 for one rerun |
| Reviewer's timing-override probe | passed | **passed**, approved time kept |
| Reviewer's Off and makeup probe | old refusals, as reported | required results reached; adapted copy in the evidence |

## 3. Regression

| Suite | PostgreSQL 17 | Built-in database |
|---|---|---|
| All test files except the lock matrix (148 files, 1,390 tests) | **1,360 passed**, 22 skipped, 8 "todo", 0 failed after one correction of a test, see section 6 | 1,252 tests: 1,144 passed, 1 random failure (section 6), 99 skipped, 8 "todo" |
| of these: preparation order | 295 of 295 | included |
| opening times | 257 of 257 | included |
| approved times, opening boundary, sign-in concurrency | 12 of 12, 12 of 12, 39 of 39 | included |
| closures and later approvals (`day-closure`), makeup for one class (`class-makeup`), drifted classes (`grade-plan`, `pacing-calendar`) | passed | included |

- **Skipped:** on PostgreSQL 22 speed measurements that only run when asked for. On the built-in database 77 more that need a real PostgreSQL; they ran there. **"todo":** 8 in `classroom-acceptance-upcoming`, from before this work.
- **Migrations:** the reviewer's probe, extended by 105: forward from the frozen January state, repeat, rollback 105, 104, 103, forward again. The contents of all 97 earlier tables stay identical; a rollback with data is refused.
- **Upgrade tool:** 127 of 127, from 22 and from 25 files. **The January fallback on the upgraded database:** 737 of 737 tests in 37 classroom files.
- TypeScript, lint (no new findings) and the production build with telemetry off: passed.

## 4. In the browser

Chromium 159 and WebKit 26, desktop and **emulated** iPad sizes, portrait and landscape. 19 scripts, 94 runs: **92 passed the first time, 2 after a repeat** (section 6).

| Area | Runs |
|---|---|
| Academic Calendar, Pacing Calendar, makeup for one class, snow day with teacher and two students | 4 × 6 |
| Morning Setup, its scopes, Cookbook, weekly grading, Teach Live, toolbar and projector | 6 × 6 |
| Student iPad, Bell Work in landscape, CFU with timer, class selection, rehearsal page, slow network, registration | 7 × 4 |
| Class management, account lockout | 4 and 2 |

## 5. Full classroom rehearsal

Local PostgreSQL 17, two copies of the built website, fictional classes, a clock moved through the days.

| Rehearsal | Result |
|---|---|
| Three full classes of 26 students for a week, two-hour delay after confirmation, snow day, weekly export; **new:** a confirmed day closed for snow, a student approved on that day, one class off, its makeup, a snow day called and cancelled, both classes answering from two devices per student at the same moment | **131 of 131**, 2,014 requests, no server error. The first run of the new days gave 130: my own check had not counted a class without students |
| One approved time through a delay and back | 14 of 14, Chromium and WebKit |
| A school day with teacher screen and student iPad | 23 of 23, Chromium and WebKit |

This does not measure the hosted website or the school's Wi-Fi.

## 6. Failures, reruns and limits

| What failed | Why | Now |
|---|---|---|
| **Preparation order: 36 of 295** with the original expectations | The old test required "No school" to leave prepared Bell Work standing. Section B of the order requires the opposite (18 cases and their 6 groups). 12 more followed because the test did not clear the new storage between steps | Expectation changed and made stricter: nothing is left on the closed day, and opening it returns exactly what was prepared. The original log is in the evidence. **Please review this change** |
| **Approved times: 1 of 12** with the original expectation | same reason, one step | changed the same way |
| Off for the whole school refused in the browser walk-through | real defect: a grade that is a lesson ahead blocked it | corrected, permanent test |
| Two lessons in one place during a stress run | real defect in the Cookbook's permanent order | corrected, permanent test |
| Morning Setup, WebKit portrait: once, a confirmation text did not appear within 30 seconds | not reproduced; three browsers and a database suite ran beside it | 3 of 3 repeats passed. Three more attempts before them don't count: that copy had no built website. Cause not proven |
| Toolbar and projector, WebKit portrait: once, a window closed while the script pressed a button | not reproduced; the script was already known to fail now and then under load | 2 of 2 repeats passed. Cause not proven |
| **Lock matrix, "day off": 1,027 of 2,565 reported** in the first complete run | an error in my check: it compared the exact moment at which a day-off entry was removed, which differs in every run. No deadlock, no database error | the check now compares "removed or not"; complete rerun: 2,565 collisions, 0 problems. One more expectation is named in the test: with the day Off, an earlier lesson move cannot be undone, because later lessons have moved; the page says so. **Please review this change** |
| Random Crawler name, built-in database: 1 test | the known P3: the generator made "SwiftFalcon69" | not corrected, as ordered; 3 of 3 repeats passed |
| First browser attempts of toolbar and registration | my setup: server and browser had different dates | passed with equal dates |
| "Missed school day", opened again from Morning Setup | not a defect: the lesson plan has moved too. The page says to open the day on the Academic Calendar, which returns everything | covered by a test |

**Limits:** no physical Mac, iPad, projector or school Wi-Fi was used. iPad sizes are emulated. macOS's report about the encrypted disk image was imitated on Linux. Nothing was run on the hosted website or database.

## 7. Findings

| Level | Finding | State |
|---|---|---|
| P0 | none known | |
| P1 | Cookbook deadlocks; Off after preparation | corrected, **waits for independent acceptance** |
| P1 | Physical Mac, iPad, projector and Wi-Fi checks | **open**, only Kyle can do them (`MAC_AND_IPAD.md`) |
| P2 | Makeup for one class was only a reminder | corrected, waits for acceptance |
| P2 | A repeated lesson could share its place with another lesson after a permanent reorder | corrected here. **The January fallback still has it**; see below |
| P2 | A lesson marked taught ahead blocked a snow day | corrected here. **The January fallback still has it**; see below |
| P2 | The January upgrade tool cannot apply 103 to 105 (it refuses, which is safe) | new tool on its own branch, needs its own acceptance |
| P3 | Workbook import and a permanent reorder in the same instant can deadlock; nothing is half saved | unchanged, as ordered |
| P3 | 1 in 100 random Crawler names ends in 69 and is refused | unchanged, as ordered |
| P3 | Same-name sign-in speed varies under load | unchanged, as ordered |
| P3 | Archiving a class or importing a roster while a student registers in it: another lock order is possible in theory, never seen | not changed |

**Three things in the frozen January fallback** (`e614036`, not changed; Kyle decides):

1. After "Teach again", a permanent Cookbook reorder can put two lessons in the same place. Avoid: save the order for this quarter only while a lesson is planned twice. Evidence: `fallback-lesson-twice.log`.
2. If a lesson was marked taught before its day, that day cannot be set Off. The calendar refuses and changes nothing. Evidence: `snow-day-after-taught-ahead.log`.
3. Two rare lock orders (planning a lesson again against an edit of the same lesson; restoring students of several classes) can end in one refused save. Nothing is half saved.

## 8. Recommendation

**The calendar candidate is ready for independent acceptance. It is not ready for launch yet.** Still needed, in this order:

1. Independent acceptance of this checkpoint.
2. Independent acceptance of the upgrade tool (`feature/calendar-upgrade-tooling`).
3. Kyle's checks on the real Mac, iPad and projector.
4. Kyle's written authorization for backup, database upgrade and deployment.

**If all of this is done before the teacher rehearsal on January 4,** launch with the calendar. **If any of it is still open, launch with the approved fallback** `e614036bc4b8` and add the calendar later, outside school hours. The new upgrade tool supports both ways: directly from the current database, or later from the January version. Nothing is lost by waiting.
