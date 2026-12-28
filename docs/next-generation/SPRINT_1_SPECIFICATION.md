# Sprint 1 specification: Achievements that run themselves

**Status: proposal. Nothing is built.** Start only after your approval and after the first classroom weeks are stable. Own branch, separate from the January 5 release and from the artwork branch.

## 1. Result

| For students | For the teacher |
|---|---|
| Badges arrive on their own, from real classwork | No new weekly task |
| Every badge shows its progress, for example "7 of 10" | A preview with names before anything is switched on |
| Twelve new badges each quarter, in all three grades | One switch per group, and one switch for everything |
| Excused weeks lower the target instead of closing the door | Every award can be revoked, and a revoked badge stays revoked |

**Not part of this sprint:** XP values, levels, loot odds, prices, grades, Bell Work timing, the weekly export, objectives, boss rules, artwork, skin tones. No badge gives XP. No database change.

## 2. The 13 badges that become automatic

| Badge | Rule | Evidence |
|---|---|---|
| The Tutorial Wasn't Optional | Welcome steps finished | `students.prefs.onboarding` is exactly `done` |
| Great Question | First quick XP with the reason "Great question" | `xp_events.reason`, given by a teacher, not undone |
| Officially Helpful Crawler | "Helping a classmate" on 3 different days | Same |
| Focused Like a Laser | "Focused work" on 3 different days | Same |
| Keyboard Gladiator | First verified typing objective | `objective_progress` |
| Home Row Hero | 3 verified typing objectives in one quarter | Same |
| Mini-Challenge Master | Every required mini-challenge of one week verified, at least 2. Excused ones are left out | Same |
| First Signal Received | First Bell Work answer | `bell_responses` |
| Before the Bell | 10 on-time answers in total, never a streak | `punctualitySql`, the existing single definition |
| Full Week Uplink | A finished week without missing required Bell Work, with at least 2 required days | `bell_roster`, `bell_responses`, `bell_attendance` |
| World Log Complete | All 3 weeks of a world like that. A week without required work is neutral, but at least 2 must count | Same |
| Quarter Archive Sealed | The whole quarter like that, with at least 6 weeks that count | Same |
| Signal Recovered | A makeup answer after an absence or a technical problem | `bell_roster.makeup_id` |

For all Bell Work badges:

- Late and makeup answers complete a week. Excused days are left out. Days marked absent are left out too, **only for badges**; your grading rule for absent students does not change.
- An open review flag, or an approved grade of zero, holds an answer out until it is resolved.
- They are shown only to grades 7 and 8, because grade 6 has no written Bell Work.
- An empty or one-letter answer still counts as handed in. These badges say "done", never "good".

This replaces today's rule in `src/lib/bell-work/recognition.ts`, which requires approved grades. That rule was a deliberate choice, so the change needs your yes (decision 1).

## 3. Repairs to existing badges

| Repair | Detail |
|---|---|
| Collection and rarity badges | Check after every way of receiving an item: teacher, event, achievement, box, craft |
| Halfway Down, Rock Bottom (Positive) | Use the calendar week instead of the release click, so an early release by mistake awards nothing |
| Boss Defeated | Checked again later, only for students who were enrolled at the time of the victory |
| Four lesson check badges | Visible from the start, with progress |
| Three wrong texts | "Teacher confirms" becomes the real rule. Corrected in the display, because the content import never overwrites existing rows |
| Grant box | A request number per action. Trying again after a dropped connection can no longer give a second box |

## 4. The quarterly chapter: 12 badges

Same goals in every quarter, new chapter name and color. Names are suggestions.

| # | Badge | Goal | Lowest target |
|---|---|---|---|
| 1 | Systems Check | First lesson check of the quarter | 1 |
| 2 | Signal Strength | 5 lesson checks | 2 |
| 3 | Full Diagnostics | 12 lesson checks | 4 |
| 4 | Twenty Good Answers | 20 correct answers | 5 |
| 5 | Forty Good Answers | 40 correct answers | 8 |
| 6 | Steady Week | 1 steady week | 1 |
| 7 | Steady Trio | 3 steady weeks | 3 |
| 8 | Steady Quarter | 6 steady weeks | see below |
| 9 | Fresh Finds | 5 new collectibles this quarter | 5 |
| 10 | Five Floors Up | 5 levels climbed this quarter (225 XP) | 5 |
| 11 | First Boss Down | First class boss of the quarter | 1 |
| 12 | Clean Sweep | All world bosses since the student joined | 1 |

**Fair targets for goals 2 to 5:**

```text
target = the larger of: lowest target,
         goal × (planned lesson checks per week ÷ 3) × (available weeks ÷ 9), rounded
Steady Quarter = the smaller of: 6, available weeks − 2 (never below 1)
```

| Word | Meaning |
|---|---|
| Planned lesson checks per week | One number per grade that you choose, 1 to 5, starting at 3 |
| Available week | Enrolled, and neither absent nor excused on at least half of the class days |
| Steady week | At most one missed piece of work on days when the student was there. Work means required Bell Work (grades 7 and 8) and lesson checks. A week without any work is neutral |

A target may fall during the quarter and never rises. If a badge was earned, a later correction does not take it away.

**Expected effect**, modeled with fictional students, not measured in a class:

| Average number of the 12 badges | Engaged | Average | Less active | Two excused weeks |
|---|---|---|---|---|
| Grade 8, three checks a week | 12.0 | 11.9 | 10.6 | 11.8 |
| Grade 8, one check a week | 12.0 | 11.8 | 10.3 | 11.8 |
| Grade 6, three checks a week | 12.0 | 11.9 | 10.6 | 11.8 |

New badges are spread over six to seven of the nine weeks. The hardest one, forty good answers, is reached by 86 percent of average students and by 85 percent of the same students with two excused weeks. In the model a less active student with three checks a week does not reach it.

## 5. Technical design

| Part | Where | What |
|---|---|---|
| Rules | New `src/lib/game/auto-awards.ts` | Pure functions: evidence in, `{ id, have, target, earned }` out |
| Evidence | New `src/lib/game/auto-evidence.ts` | One set of queries for a whole class, no query per badge |
| Awarding | Existing `awardAchievement` in `src/lib/game/engine.ts` | Unchanged protection: one row per student and badge, existing revoke block |
| Bell Work rules | `src/lib/bell-work/recognition.ts` | New rules from section 2 |
| Chapter | New `src/lib/content/chapter.ts` | Twelve `content` rows per quarter, `season_id` set, identifier `ach-ch-<first 8 characters of the season>-<key>`, status `review` until published |
| Settings | `settings.config.autoAwards`, checked by `normalizeConfig` | Switches and planned checks per grade. Everything starts **off** |
| Student page | `src/app/crawler/codex`, My Crawler | Progress bar per badge; "Closest badges" with three entries |
| Teacher page | `src/app/teacher/rewards` | New tab "Automatic badges": switches, preview, last run |
| Box grant | `grantBoxAction` | `source_ref` from the request number, `on conflict do nothing`, message only when a box was created |

**When it runs**

1. **At once** for single events: quick XP, verified objective, lesson check closed, item received, onboarding finished.
2. **Once a day per class** for week goals, after the last period of that class has ended. It runs with a teacher page view, one class per view, so no page waits for all classes. A lock and an `audit_log` marker per class and day prevent a second run.
3. **Never inside the Bell Work submission.** A badge problem must never delay or lose an answer.
4. It does not depend on the calendar automation, which is paused by default.

**Errors:** a failed evaluation is logged, changes nothing and is repeated on the next day. The page still opens.

**Undo:** undoing quick XP removes it from the evidence for badges not yet earned. A badge that was already awarded stays until you revoke it.

**Switching on in the middle of a quarter:** earlier work counts. All badges found on that first run are awarded quietly, with one summary card per student and nothing on the projector.

**Privacy:** lesson check, correct-answer, steady-week and Bell Work badges are private. Only finds, levels and bosses may appear on the projector, and only if class celebrations are on. Logs contain identifiers and counts, no names or answers. Help requests are never read.

## 6. Work packages

| # | Package | Size | Ready when |
|---|---|---|---|
| 1 | Settings, request number for boxes, three text corrections | Small | Everything off changes nothing |
| 2 | Evidence queries and rules for the 13 badges | Medium | Rules tested without a database |
| 3 | Repairs from section 3 | Small | Old and new paths give the same result |
| 4 | Daily class run with lock and marker | Medium | Two teachers at the same time award once |
| 5 | Preview, switches, summary card | Medium | Preview and real run name the same students |
| 6 | Progress for students, three closest badges | Medium | Correct in both iPad directions |
| 7 | Chapter with fair targets | Medium | Matches the model in this package |
| 8 | Full test run, nine-week simulation again, guide, review package | Medium | All criteria below are met |

Packages 1 to 3 are useful alone. The sprint can stop after any package without leaving half a feature visible.

## 7. Tests

| Area | Cases |
|---|---|
| Rules | One below, exactly at and one above each target; every combination of weeks and planned checks |
| Fairness | Excused week, absent week, holiday week, exam week, late enrollment, class change, grade 6 |
| Bell Work | On time, late, makeup, revised answer, review flag, approved zero, technical problem |
| No duplicates | Double tap, two tabs, two teachers, repeated daily run, run interrupted halfway |
| Revoke | Revoked badge stays away in every path; the teacher can still award it |
| Quarter change | New chapter, old chapter stays visible as earned, no badge moves |
| Privacy | No private badge on projector, rankings or class feed |
| Rights | A teacher sees and awards only in their own classes; students cannot call the actions |
| Unchanged | XP, level, boxes, grades and exports identical before and after |
| Speed | One class of 30 in under 0.3 seconds on the test database; Bell Work submission not slower |
| Databases | PGlite, PostgreSQL 16 and 17 |
| iPad | Portrait and landscape, emulated. A physical iPad check by you remains necessary |

New files: `tests/auto-awards.test.ts`, `tests/quarter-chapter.test.ts`. Extended: `bell-recognition`, `automation`, `engine`, `season`, `loot-flow`, `recognition-recommend`. The test that expects approved grades for Bell Work badges changes on purpose, and only after decision 1. No test is skipped or weakened.

## 8. Introduction and way back

1. Build and test on an own branch with fictional data. Review package, your approval.
2. Release with everything **off**. Students see no difference.
3. Preview with real names, seen only by you. Switch on one group at the start of a week.
4. Start the chapter with the first day of a new quarter. That gives every student the same nine weeks.
5. Way back: switch off. Earned badges stay, nothing else changes, no database step.

## 9. Acceptance criteria

- [ ] With all switches off, the full existing test suite passes without changed expectations
- [ ] All 13 badges and 12 chapter badges are awarded exactly once under the rules above
- [ ] No action by you is needed in a normal week
- [ ] An excused student never needs more than a present student
- [ ] Preview and result name the same students
- [ ] No change to XP, loot, grades, exports or Bell Work timing
- [ ] No migration file
- [ ] Student and teacher pages checked in both iPad directions

## 10. Decisions needed before the build

| # | Question | My recommendation |
|---|---|---|
| 1 | May Bell Work badges use recorded answers instead of approved grades? | Yes. Otherwise nobody can earn them in your routine |
| 2 | May the quick XP reasons "Great question", "Helping a classmate" and "Focused work" award badges? | Yes. You tap them already |
| 3 | How many lesson checks a week do you plan per grade? | Start with 3 |
| 4 | Are the twelve goals and names right? | Yes, names can change at any time |
| 5 | Should the chapter start with the next new quarter? | Yes |
