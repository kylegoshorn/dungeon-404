# Reliability and launch readiness: report

> **December 26:** independent testing found one P1 in this checkpoint: an individually approved Bell Work time could be lost after a delay was undone. It is corrected in `docs/timing-correction/REPORT.md`.

Branch `feature/art-production-and-launch-polish`, continued from the approved commit `9f1722bddd315a9dd3ab03c528356fe7df68f74f`. December 25, 2026.

**Not merged. Not deployed. No hosted database touched. No new migration. No image credits spent.** All people in all tests are fictional. All timings are from one Linux computer and say nothing about the hosted website.

The words used here: **done** = in the code. **Tested** = run in this sprint, log in `evidence/`. **Reported** = someone else's result. **Open** = nobody has done it.

![Two-hour delay after lock-in: the message names the classes that moved](screenshots/delay-moved.jpg)

More: [sign-in ended](screenshots/sign-in-ended.jpg), [page did not load](screenshots/page-did-not-load.jpg).

## Corrections
No P0 was found. Every correction is done and tested.

### 1. Taps and choices lost while a page was still starting (P1)
| | |
|---|---|
| Problem | On a slow iPad, a choice or typed text entered before the page finished starting was thrown away. This is the lost lesson-planning filter reported earlier |
| Reproduce | `node scripts/qa/slow-start-browser.mjs` on the old code: 4 of 6 cases lost the input |
| Cause | The page is visible before its code runs. The code then set each field back to its starting value |
| Correction | `src/components/early-input.tsx`: early entries are remembered and handed to the page once it is ready |
| Regression test | `scripts/qa/slow-start-browser.mjs`; the Cookbook browser check no longer waits before filtering, so it is stricter than before |
| Result | 64 of 64 slow loads kept the input; WebKit 18.4 6 of 6 |
| Limit | A **button** tapped before the page is ready still does nothing and has to be tapped again |

### 2. A two-hour delay announced after the day was locked in did not move Bell Work (P1)
| | |
|---|---|
| Problem | Bell Work kept the normal times. On a delay morning, 8.1 would have been late from 9:18 and closed at 10:00, before class began at 10:40 |
| Reproduce | Lock in the day in Morning Setup, then set Two-hour delay |
| Cause | Prepared Bell Work was deliberately frozen, even when nobody could have seen it yet |
| Correction | `moveUnopenedSession` in `src/lib/bell-work/school-day.ts`, used by Today's schedule, the Bell Work page and the Academic Calendar. Bell Work moves only when it has **not opened and has no answer**. Opened Bell Work, answers, first times and a student's own approved time never change. The page names the classes that moved |
| Regression test | `tests/delay-after-confirm.test.ts` (fails without the correction); Thursday in `scripts/full-class/rehearsal.ts`; first two checks in `scripts/full-class/day.ts` |
| Result | Passes on PostgreSQL 17, PGlite, Chromium and WebKit |

### 3. An ended sign-in showed only "Not authorized" (P2)
| | |
|---|---|
| Problem | Sign-ins end overnight. A student writing Bell Work saw "Not authorized" and no way on. So did teachers in seven areas |
| Reproduce | Open Bell Work, type, end the sign-in, press Submit |
| Cause | The internal error text was passed to the page |
| Correction | `src/lib/action-error.ts`; a **Sign in again** button in `src/components/bell-work.tsx`. The answer stays |
| Regression test | `tests/signed-out-message.test.ts`; `scripts/full-class/day.ts` |
| Result | The typed answer is still there after signing in again |

### 4. A failed page gave no guidance (P2)
| | |
|---|---|
| Problem | When the database was away, students saw a bare technical page. In Safari's engine a crash inside the page gave dark text on a dark background |
| Reproduce | `FULL_CLASS_STEP=outage bash scripts/full-class/run.sh <folder>` on the old code |
| Cause | The app had no error pages of its own |
| Correction | `src/components/page-problem.tsx` and four `error.tsx` files: what to do, a Try again button, no technical details |
| Regression test | the `outage` step |
| Result | 8 of 8 in Chromium and WebKit; still signed in afterwards |

### 5. A second press of Project Help showed an error although it was saved (P2)
| | |
|---|---|
| Problem | Two presses at the same instant: one help was counted, but the teacher saw an error |
| Reproduce | `tests/project-help-repeat.test.ts` on the old code |
| Cause | The second save collided with the first |
| Correction | `recordHelp` in `src/lib/game/help.ts` accepts the repeat quietly |
| Regression test | the same test |
| Result | One help, no error |

### 6. The Inventory started slowly on weak Wi-Fi (P2)
| | |
|---|---|
| Problem | Two 2560-pixel paintings were downloaded for thumbnail-sized swatches, ahead of the page's own code |
| Reproduce | `FULL_CLASS_STEP=session` at a simulated 3 Mbit/s with a processor slowed four times |
| Cause | Swatches and companions had no small copies |
| Correction | `scripts/premium/thumbs.py` makes 16 more small copies; `looks.tsx` uses them |
| Regression test | `tests/premium-collections.test.ts` |
| Result | Ready after 3.3 instead of 4.8 seconds; 1,067 instead of 1,685 kB |

### 7. Commands in the Mac runbook could mislead (P2)
| | |
|---|---|
| Problem | `git status --short   # must print nothing` printed nothing **even with changed files** |
| Reproduce | Paste that line into zsh, the Mac's Terminal, in a folder with an unsaved change |
| Cause | Typed or pasted `#` is not a note in zsh. The words became file names to look at |
| Correction | Notes moved out of every command block in the Mac guides |
| Regression test | None; the guides contain a warning for later editors |
| Result | No `#` left in those blocks |

Earlier in this branch, commit `b16c829`: the painting importer can no longer overwrite approved artwork (`docs/art-production/IMPORTER.md`). It has not been reviewed yet.

## Full class (Phase 2)
`scripts/full-class/rehearsal.ts`: the real website twice behind one PostgreSQL 17, two teachers, five classes of 26, one latecomer, a whole first week. **116 of 116 checks.** All expected and actual counts: `evidence/full-class/RESULTS.md`.

| | |
|---|---|
| Requests | about 1,650 in each run; 0 had to be tried again |
| Database connections | 10 open at most (5 for each copy); up to 8 requests waited briefly in one run, 4 in the last |
| 95% faster than | sign-in 1.1 s, registration 1.4 s, Submit 0.4 s, checkpoint answer 0.1 s |
| Exactly once | registration, approval, seat, Submit, XP, class award, correction, Project Help, undo, checkpoint, loot, race |
| Wrong classroom | 52 tries to save for another class and 52 checkpoint answers: 0 accepted |
| First answer | On-time label, first answer and first time stay after a late change |
| Excel | Everyone is in the file for their own week; closed and absent days are right |

The school's shared address allows 90 registration attempts in 10 minutes. That suits **one class at a time**, not three at once.

## Student game (Phase 3)
- 30 races, boy and girl, three appearances each: **180 of 180 drawn** in Chromium and in WebKit (some WebKit runs were stopped by a crash of the test browser, see Final verification), with all **177** pieces worn at least once. No fitted painting exists yet, so this tests the approved original portraits and badges.
- Repeated and simultaneous taps gave one race, one opening, one item, one set of stat points; items not owned are refused.
- Race lock, attributes, Ascension, season change, downward corrections, odds, seasonal limits, Song of the Week and name rules: existing test files on both databases. No rule, price, odd or item changed.

## iPad (Phase 4): **emulated, not a physical iPad**
| Checked | Result |
|---|---|
| Rotation while typing, reload, ended sign-in | Draft kept |
| Submit button with the keyboard's space gone | Not covered |
| 348 page changes in one sign-in | Memory levels off (9.3 MB of page memory in Chromium); no page errors |
| Reduced Motion, loot, overlays, sign-out privacy | Browser matrix |

WebKit does not report memory, so there the session shows only that nothing failed.

## Teacher day (Phases 5 and 7)
- `scripts/full-class/day.ts`, 23 checks: delay after lock-in; seats stay still while 26 answers arrive; two taps award once; changing class during an award keeps it with the right student; Undo does not follow into the next class.
- The first week: Tuesday normal, Wednesday late start, Thursday delay with one absent and one new student, Friday snow closure, then the export.
- The projector page and its data held no answers, PINs or private notes.
- **Absent** and **Excused** are separate. An absent student counts as missing until also excused. This is the existing rule, now written in the guide.

## Release preparation (Phase 6)
| Rehearsal on throwaway PostgreSQL 17 | Result |
|---|---|
| Migration: preflight, apply, interrupt, verify, roll back, forward again, refusals, quarantine | 104 of 104 |
| Backup: create, verify, restore, tampering, refusals | 53 of 53 |

The scripts are **unchanged**. `docs/launch/9_PRODUCTION_PREPARATION.md` is now one page with three approval points. I did not combine the scripts into one command: that would have removed the pauses where Kyle decides.

## Final verification
All on the final website code, commit `5bf9791` (later commits change guides and one test only). Logs: `evidence/`.

| Check | Result |
|---|---|
| PostgreSQL 17, all tests | 689 passed, 0 failed, 22 skipped, 8 marked as future work |
| PGlite, all tests | 640 passed, 0 failed, 71 skipped, 8 marked as future work |
| TypeScript, lint, build | No type errors; no new lint findings (216 known); build succeeds |
| Dependency audit | 0 known vulnerabilities |
| Artwork importer tests | 7 of 7 |
| Browser matrix on GitHub, Chromium and WebKit | 74 of 74 jobs |
| Verification on GitHub | 5 of 5 jobs, **one of them on the second attempt** |
| Collections, 18 runs: Chromium, WebKit, WebKit 18.4 | 16 at the first attempt; the other 2 passed 3 of 3 repeats |
| Older WebKit 18.4: RPG, student pages, slow start | Passed |
| Full class; teacher day; database away; looks; long session | 116 of 116; 23 of 23 twice; 8 of 8 twice; see below; passed |
| Migration and backup rehearsals | 104 of 104; 53 of 53 |

Skipped tests need the other kind of database, or a setting that is off by default.

### Failures during verification, and what they were
Nothing was changed in a test to make it pass. Logs: `evidence/first-failures/`.

| Failure | Finding |
|---|---|
| GitHub: 30 sign-ins at once took 360 ms over the machine's floor; the limit is 250 | A speed check on a shared machine. No sign-in code changed since the approved commit. Passed locally and on the second attempt |
| Gallery address did not return to the Inventory (WebKit, 1 of 4 runs) | The check reads the address once; the redirect takes about 0.3 s. Measured 20 times in each browser on this and on the approved version: 40 of 40 arrive on both, equally fast |
| WebKit stops with "WebKit encountered an internal error" (collections on 18.4, 1 of 5 runs; character looks, 4 of 9 runs) | The **Linux test browser's** network process crashes in the Linux library `libgobject`. The kernel recorded three of these crashes, all at the same place, and the browser itself writes "This is a WebKit bug". Two of the stopped runs show the same browser message without a kernel record. In every run that was not stopped, all 180 looks were drawn. Safari on an iPad does not use that library, but **only the physical iPad check can confirm that** |


## Findings
| Level | Finding | Status |
|---|---|---|
| P0 | None | |
| P1 | Lost early input; delay after lock-in | Corrected |
| P2 | Ended sign-in, failed page, Project Help, Inventory, runbook notes | Corrected |
| P2 | Physical iPad, projector and school Wi-Fi are untested on this version | **Open: Kyle** |
| P3 | Buttons tapped before a page is ready do nothing | Accepted |
| P3 | A day that was locked in cannot be closed afterwards; excuse the class | Accepted, in the guide |
| P3 | Registration limit suits one class at a time | Accepted, in the guide |
| P3 | Hosted speed with a full class is unknown until January 5 | Paper ready |

## Still open
```text
[ ] Independent review of this commit (Gemini, ChatGPT Work)
[ ] Physical Mac, iPad, projector and school Wi-Fi checks: docs/launch pages 1 to 4
[ ] Quarter dates, days off and bell times compared with the school's calendar
[ ] Production preparation, migration, deployment: each needs Kyle's written approval
[ ] Artwork: 0 fitted paintings exist. The first is the Human Viking helmet (docs/art-production/FIRST_PAINTING.md)
```
The launch does **not** depend on the artwork.
