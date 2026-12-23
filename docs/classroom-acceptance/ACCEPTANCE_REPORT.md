# Classroom acceptance report

**Branch:** `feature/classroom-acceptance-polish`, started from the approved checkpoint `b8ba79e8c4aa128cbe609f5ad0ab5723731714df` (unchanged).
**Not merged. Not deployed.** The hosted database was not contacted, and only fictional students were used.
**Database changes:** none. Migrations 100, 101 and 102 are still the only ones waiting for production.

The final commit is the branch head. It is also recorded in the review package's `PACKAGE_INFO.txt`.

## 1. What you reported, and what was done
"Verified" means automated tests and emulated browsers. **Real iPads, the projector and school Wi‑Fi still need your check** (`ACCEPTANCE_CHECKLIST.md`).

| # | Issue | Cause | Result |
|---|---|---|---|
| A1 | Revising an on-time answer after the cutoff turned it late | The save marked the work late if *either* the first answer or the revision was late, and exports used the latest time | The first submission decides, everywhere: screens, counts, exports. Revisions are kept with their own time |
| A2 | A student approved after Bell Work was published did not get it | The class list was copied once, when Bell Work opened | A student approved while the window is open is added automatically. No extra teacher step |
| B | Student could not tell whether Bell Work was submitted | One plain status line; button text did not change | Status card (color, icon and words), a button that changes when there is something to send, and H.A.L.L. confirmations for on time, late and excused |
| B | A dropped connection looked like a failure even when the answer was saved | The page never asked the server | It asks first. A saved answer is reported as saved; an unsaved one is kept and offers **Try again** |
| C | Teach Live taps did nothing useful | Student Tools started on, and the tap handler checked them first. Excusing also required a typed reason | Tools start off. One tap awards XP, selects Bell Work to excuse, or records help. The reason is optional |
| C | Seats mixed several kinds of information | One tile showed every mode's data | Each mode shows only its own. Students without a seat work the same way |
| D | Students had to find the Live Checkpoint | It was a card on two pages | It opens by itself over any student page, with waiting, answering, answered and time-up screens. The projector shows an anonymous results graph |
| E | Two sets of navigation, and one crowded page | The full sidebar was drawn beside the quick buttons above 1080 px | One navigation. **Today** (work) and **Crawler** (character) are separate pages |
| E | Race and class cards were cut off on iPad | A grid limited to the screen height squeezed rows to about 62 px | Cards take the height they need, in portrait and landscape |
| E | Unlocks | Stored setting used levels 3 and 5 | Race at level 1, class at level 3. A first race choice never waits for a cooldown |
| E | Crawler names | Only a generated list | Students type a name; it is checked for length, characters, duplicates and unsuitable words. Teachers can change it |
| F1 | Top 3 lacked presence | Plain rows | Medal, portrait, Crawler Name and XP. Ranking rules unchanged; hidden students stay hidden |
| F2 | The crawler roll was almost invisible | Older style rules won over the layout rules. At 1280×720 the roll had 15 px; at 1024×576, none | About 6 and 4 rows visible, scrolling, with Pause. Bell Work is still the largest panel. Nothing is cut at six sizes, from 1920×1080 to 900×500 |
| F3 | The projector clock ignored rehearsal time | It read the computer's own clock | Every classroom clock follows the server |
| G | Friday grading was spread over several pages | Export, import and review were separate | One eight-step page per grade, opened from the Command Center. Gemini stays a manual step: nothing is sent automatically |
| H | Cosmetics | — | Six portrait borders, five named backgrounds, and familiars shown beside the crawler. See `COSMETICS_PROPOSAL.md` |
| I | Changing rehearsal time needed Terminal | The clock was fixed at start | In-app controls, sandbox only |
| I | iPad sign-in bounced back over `http://` | The sign-in cookie is HTTPS-only, so the iPad discards it on a plain network address | Kept as is. The sandbox's `https` address is the supported way |

## 2. Commits
@@COMMITS@@

## 3. Test results (23 Dec 2026, Node 22, fictional data)
@@RESULTS@@

### Existing tests whose expectations changed
No assertion was loosened to get a pass. These expected the behavior you asked to change:

| Test | Old expectation | New expectation |
|---|---|---|
| `bell-work`, `school-gemini-csv`, `daily-ops` | A late revision makes on-time work late; late joiners need a manual step | First submission decides; late joiners are added |
| `engine` | Race at level 3, class at 5 | Refused by a race's own level; race at 1; class refused at 2, allowed at 3 |
| `ascension-idempotency`, `engine` | Newest XP entry chosen by sorting IDs as text | Sorted as numbers (a fault in the test only) |
| `navigation`, `student-management`, `classroom-acceptance-ipad` | One combined student page, generated names | Today and Crawler pages, typed names |
| `pacing-display` | Top 3 has rank, name, XP | Also a bundled portrait path. The test's own query now breaks ties as the board always has |
| Browser scripts in `scripts/qa` | Old labels and page order | New modes, labels and automatic checkpoint, with added checks for one-tap XP and first-submission time |

## 4. Rehearsal controls cannot reach production
- `/api/rehearsal/clock` answered **404** on a production-style server, and also with the demo settings on but the clock tool not loaded.
- With Vercel settings present, the clock tool refuses to start.
- A database address, a Vercel setting, missing demo mode or a missing clock tool each disable the controls (`tests/rehearsal-clock.test.ts`).
- Only staff can move the clock. Moving it back and forth left first-submission times, on-time records and XP unchanged.

## 5. Known limitations
- A student who leaves a class keeps today's Bell Work row until you review enrollment.
- Extending a deadline after a late submission does not change it to on time. Creating a makeup does.
- A student device that has been idle can take up to about 15 seconds to show the first checkpoint.
- The quick-check option has no waiting screen.
- The name filter catches common problems, not everything. You can rename a crawler.
- Changing a Crawler Name changes the name that student signs in with.
- A collected frame shows the chosen border only as a thin outline.
- Backgrounds reuse existing paintings, so Dragon’s Vault shows no dragon.
- The project has no lint script. ESLint was run from outside the project; adding it permanently is a separate choice.
- The 8 to-do items in the test suite are checks that need physical hardware.

## 6. Production: nothing authorized yet
1. Independent review of this branch.
2. Your physical check with `ACCEPTANCE_CHECKLIST.md`.
3. **Repeat the preparation.** Any backup receipt or preparation made for `b8ba79e` must be refreshed from the newly approved commit: steps 1–4 of `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`.
4. Written authorization, then steps 5–9.

**Rollback:** Vercel Instant Rollback to `ab6e745`. The older app still works after migrations 100–102. This branch only adds two saved student preferences (border and background) and one settings value for unlock levels; the older app ignores the preferences. If you saved settings meanwhile, unlock levels stay at 1 and 3. Database rollback is allowed only after `rollback-check` says SAFE (runbook step 10).
