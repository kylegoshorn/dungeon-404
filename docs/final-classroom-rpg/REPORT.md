# Final classroom and RPG experience: report

**Branch:** `feature/final-classroom-rpg-experience`, started from the approved checkpoint `b6bdb1545386c668bfbeef021486a08e656cce66` (unchanged).
**Not merged. Not deployed.** The hosted database, production settings and real student records were not touched.
**Database changes:** none. No migration was added; 100, 101 and 102 are unchanged and still waiting.

The final commit is the branch head, also recorded in the review package's `PACKAGE_INFO.txt`.

## 1. Completed
| Phase | Result |
|---|---|
| 1. Weekly Bell Work Export | One workbook for each grade with every period. No grading policy. Separate private key. Ready-to-paste Gemini instructions. See `WEEKLY_EXPORT_GUIDE.md` |
| 2. Races | All 30 open at Level 1, no rarity. The server locks a confirmed race until the next quarter. Teachers can correct a race with a reason |
| 3. Attributes | Six attributes, 30 points for every race. See `RACE_ATTRIBUTES.md` |
| 4. Ascension | Stat points are now a visible section of the Crawler page, with a badge on the navigation |
| 5. Song of the Week | Shortcut on Today, one rating per student, changeable while voting is open |
| 6. Loot | Skip works at any moment, and each box still opens once |
| 7. Backgrounds | The chosen background appears inside the portrait everywhere |
| 8. Names | Wider word list, look-alike spellings and private information; teachers can still rename |
| 9. H.A.L.L. | Skip and Skip all, similar messages combined, and it moves away while a student types |
| 13. Premium art | Documented only, not switched on. See `PREMIUM_ART_HANDOFF.md` |

## 2. Confirmed causes
| Problem | Cause |
|---|---|
| Weekly export demanded a grading policy | Every export was saved as a grading batch, and a batch cannot exist without a policy. The new export saves no batch: it reads the week and builds the file |
| Students could not find stat points | The feature worked, but sat at the bottom of Character Selection with nothing pointing to it |
| Backgrounds did not change | The choice was saved, but the portrait had no way to receive it and always drew its own backdrop. Only the page behind it changed |
| Skip Animation got stuck | Skip ended the current step while the screen still waited for the server; one later step still played; and a failed request left the overlay open. Items were never granted twice, before or after |
| Unsuitable names got through | Missing words and look-alike spellings |
| Races opened at different levels | Each race carried its own unlock level and rarity |

## 3. How the race lock works
- A student sees a confirmation before choosing. After that, the race stays until the next academic quarter starts.
- The check happens on the server. Another tab, another device, a repeated request, more XP or a class change does not open it.
- **Students who already have a race keep it.** Once each quarter they are asked to keep it or choose another. Until they answer, it is not locked.
- A new quarter opens the choice for everyone automatically.
- Teacher correction: **Students → the student → Race and stat point corrections**. A reason is required, only for your own classes, and it is recorded in the audit log.
- The lock is saved with the student's preferences, so no migration was needed.

## 4. Ascension
- 3 stat points for each new highest level. Earned points stay with the student through race changes, quarters and season resets.
- An XP correction never takes points away, and re-earning a level never pays twice.
- Two tabs cannot spend the same points. A lost connection does not spend them twice.
- Points are final once confirmed. A teacher can reset them with a reason.
- Total for each attribute = race value + points the student placed.

## 5. Song of the Week
1. The teacher creates a song and opens voting. Only one song can be open.
2. Students reach it from **Today → Song of the Week**, or on Activities.
3. Each student has one rating from 1 to 5 with an optional comment, and can change it while voting is open.
4. The class average is hidden until 5 students have voted, so no single vote can be guessed.
5. When voting closes, the server refuses new and changed ratings. Ratings give no XP.

## 6. Test results
Fictional data only, on 24 Dec 2026 (UTC), Node 22.

| Check | Result |
|---|---|
| Full tests, PostgreSQL 17.12 | 682 tests: **652 passed, 0 failed**, 22 skipped, 8 to-do |
| Full tests, PGlite | 682 tests: **604 passed, 0 failed**, 70 skipped (need PostgreSQL), 8 to-do |
| Browser checks, Chromium and WebKit | **All 88 combinations pass** on the final code (17 scripts; iPad portrait, iPad landscape and desktop where supported) |
| The same checks with WebKit 18.4, an older Safari engine | **All 44 pass** after the fixes below |
| GitHub Actions | On `a368ec9`, the last commit that changed the app: both full test suites pass and 55 of 58 browser jobs pass. One check read the page too soon (fixed since). Two never started, because GitHub's computer hung while installing the browser (now retried). The result for the final commit is on its GitHub Actions page |
| HTTP authorization, both browsers | 59 teacher addresses, 3 APIs and 2 replayed XP awards refused for signed-out visitors and students |
| Stat points and evolution (`scripts/ascension-e2e.cjs`) | 10 of 10 checks in each browser |
| Production upgrade and rollback rehearsal (100–102) | **104 of 104**, on fictional data |
| Backup, restore and deletion rehearsal | **53 of 53**, on fictional data |
| TypeScript | No errors |
| Lint, compared with the approved build | No new kinds of finding. Two more warnings about updating state inside an effect, both intended |
| Production build | Succeeds with telemetry disabled |
| Dependency audit | 0 vulnerabilities. No dependency was added or changed |
| Credential and personal-data scan | Run by the package builder, which refuses to finish on a finding |

### Faults the browser checks found, all fixed
The first GitHub Actions run failed 8 of its 58 browser jobs, although the same checks passed here. GitHub uses an older browser, WebKit 18.4 (the Safari engine of iPadOS 18.4). Running that version here showed real faults in the app. Earlier checkpoints failed on GitHub too, so at least some of these are older than this branch.

| Fault | Who could meet it | Cause and fix |
|---|---|---|
| **The page crashes when Reduce Motion is on** | Anyone on Safari 18.4 with Reduce Motion, including on the sign-in page | Transitions were set to a tiny time instead of zero. When the fonts arrived, everything animated at once and the browser crashed: 8 of 8 page loads before, 0 of 8 after. Now zero |
| **The student page crashes after answering a Live Checkpoint** | Students on Safari 18.4 | H.A.L.L. had a drop shadow and moving parts. The browser crashed in all 5 runs before and none of 6 after. The shadow is gone; the movement stays. Keycards and loot crates used the same pattern, so their shadows were removed too, as a precaution |
| H.A.L.L. stays silent after a song rating is saved | Browsers that do not report when a button that turned off loses focus | H.A.L.L. now returns after saving, unless the student is writing |
| A lesson dragged and released quickly lands one place off | Teacher, in the lesson order list | It now lands where the pointer is. A tap on the handle moves nothing |
| A dropped connection while H.A.L.L. marks messages as seen was not handled | Nobody would have noticed | Handled |

`tests/reduced-motion.test.ts` stops the two crash causes from coming back.

**Faults in the checks themselves,** also fixed: looking at a page before it finished loading or redrawing, waiting for the Skip button to stand still inside a moving animation, and changing page while a refresh was still running. The checks wait longer for the same result, or press the way a finger does. Seven WebKit 18.4 runs also failed once because the date changed at midnight between preparing the fictional Bell Work and checking it; they passed on fresh data.

The stat-point check was repeated on GitHub after these fixes and passes in both browsers. The two rehearsals ran before them; the fixes change no database code.

### Tests whose expectations changed
No assertion was loosened to get a pass. These expected behavior you asked to change:

| Test | Before | Now |
|---|---|---|
| `engine`, `crawler-progression` | A race could have its own unlock level | Every race is open at Level 1, then locked for the quarter |
| `navigation` | "Weekly Grading Center" first | "Weekly Bell Work Export" first; earlier tools under Settings & Administration |
| `scripts/qa/weekly-grading-browser`, `prompt-a-interface` | Old addresses and rating form | New ones; the full earlier grading workflow is still tested |
| `scripts/ascension-e2e` | Two fixed student names that no longer exist, stat points on Character Selection | Picks its own fictional students; stat points on the Crawler page. This script had not been run at the approved checkpoint. It passes now |

## 7. Regression coverage
| Must keep working | Checked by |
|---|---|
| Morning Setup, Confirm and Lock All Grades | `morning-setup` tests and browser check |
| Curriculum pacing, Wednesdays, two-hour delays, closures | pacing, calendar and clock tests; `calendar` browser check |
| Joining after Bell Work is published; students without a seat | `bell-eligibility` tests; `enrollment` and `teach-live` browser checks |
| Original punctuality, latest answer kept, exactly 5 XP once | `punctuality`, `bell-work` tests; `bell-hall-landscape` browser check |
| Teach Live XP, undo, Project Help | `teach-live`, `unified-cockpit` browser checks |
| Live Checkpoint, anonymous results | `checkpoint` tests; `cfu-timer`, `teach-live` browser checks |
| Projector countdown, Timer Studio, rehearsal clock, HTTPS sign-in | timer and clock tests; `rehearsal` browser check; every WebKit run uses HTTPS |
| Classroom ownership and teacher/admin permission | authorization tests and the HTTP authorization check |
| Earlier grading records | Kept and still reachable; full earlier workflow tested |

## 8. Known limitations
- **Not tested on a physical iPad, projector, school Wi‑Fi or with VoiceOver.** Browser tests imitate an iPad's size and touch only.
- **Only two Safari engines were tested:** WebKit 18.4 and the current one. iPads on something older than iPadOS 18.4 are untested. Check which version the school iPads have.
- **The new workbook was not sent to Gemini.** Its instructions are untested there. Try them first with fictional answers.
- Student answers are exported as written. The page warns when an answer contains the student's own name, but not a classmate's.
- The name filter catches common problems, not everything. It can also refuse a harmless name that happens to contain a blocked word. You can set a name yourself.
- H.A.L.L. can cover a corner of the Bell Work answer box until the student taps it. It never covers a button.
- "Current world" and "Code Caverns" look the same while the class is in World 2, because both use the same painting. Glitch City, Dragon’s Vault and Forgotten Server Room also borrow existing paintings.
- Only the Slime (boy) has evolution artwork. Other races show their normal portrait with a note.
- Clearing a race lock by editing the database directly is not recorded. Use the correction screen.
- The project still has no built-in lint command. Lint was run from outside the project.

## 9. Before production: nothing is authorized yet
1. Independent review of this branch (`GEMINI_REVIEW_PACKAGE.md`).
2. Your physical check (`ACCEPTANCE_CHECKLIST.md`).
3. **Fresh production preparation from the newly approved commit.** Preparation made for any earlier commit does not count: steps 1–4 of `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`.
4. Your written authorization, then steps 5–9.

**Rollback:** Vercel Instant Rollback to `ab6e745`. This branch adds no tables. It saves two kinds of extra information in places that already exist: the race lock and look choices with student preferences, and export records in the audit log. Older versions ignore both. After a rollback the race lock is not enforced, but student XP, points, items and answers stay as they are.
