# Roadmap

Nothing here is built, and nothing here touches the January 5 release. Every sprint gets its own branch, its own review and your approval. Size is relative: small, medium, large.

## Preserve

- XP values, level curve, loot odds, prices, "no purchase", no XP loss
- Bell Work timing, submission and weekly export
- Lesson checks: closing, recheck questions, scoring
- One record per achievement, revokes that stay, corrections that keep lifetime items
- Race locked for a quarter, free appearance changes
- Private academic achievements, optional rankings, crawler names in public
- My Crawler, Map, Loot reveal and Collection as the visual standard
- The 140 approved designs, frozen at `f848b6fa7b5bbd34650e5821bf1208bd94931df8`

## Missing or incomplete

| Gap | Found in |
|---|---|
| Almost no goals in quarter 2 | Achievements, progression |
| Bell Work badges unreachable in the real weekly routine | Achievements |
| No visible progress towards a badge | Achievements, student experience |
| Objectives only by hand, nothing prepared | Teacher workload |
| Boss rule blocked by one excused student | Grade worlds |
| Nothing after level 20, no quarter finale | Progression |
| Keycards without a rule, crafting out of reach | Progression |
| No grade-specific campaign, grade 8 calendar mismatch | Grade worlds |
| Navigation and plain pages | Student experience |

## Sprints

| # | Sprint | Size | Depends on | Database change |
|---|---|---|---|---|
| **1** | **Achievements that run themselves** | Medium | January launch is stable | **None** |
| 2 | Ready-made objectives and fair boss battles | Large | Your boss rule | Yes, one small addition for the boss rule. Objectives need none |
| 3 | The whole quarter: goals after level 20, keycard rules, salvage, finale | Medium | Sprint 1; your rules | None expected |
| 4 | Three grade campaigns | Medium, mostly text | Sprint 2; your approval of the story texts | None |
| 5 | One game: home, navigation, rewards, plain pages | Large | Sprint 1; better after artwork integration | None |
| 6 | Game Control for the teacher, awards on their date | Medium | Sprints 1 and 2 | None expected |
| A | Artwork integration in the planned order C, A, B | Already planned | Your separate approval; first bring in the four newer commits of the January release | None. Independent of 1 to 6 |
| B | Skin tones and further looks | Already planned | After A, separate approval | See the existing plan |

## Benefits and tests

| # | Students | Teacher | Tests beyond the full existing suite |
|---|---|---|---|
| 1 | 10 to 12 new badges each quarter, visible progress, grade 6 included | No extra step; seven hand badges and six dormant ones run alone | Rules, absence, repeated runs, revoke, two at once, PostgreSQL 16 and 17, iPad sizes |
| 2 | Clear weekly goals, boss progress of the class, nobody is blamed | 65 forms become a few confirmations; no blocked bosses | Migration forward and back, late enrollment, excused work, wrong confirmation |
| 3 | A reason to play in week 8 and in quarter 2 | Keycards become a short list | Nine-week simulation before and after, season change |
| 4 | Story that fits the lessons | None after approving texts | Every grade sees only its own story; calendar shifts |
| 5 | Feels like one game | Fewer "where do I find" questions | All old links, iPad both directions, keyboard, reduced motion |
| 6 | Awards appear on time | One page instead of many | Double tap, two teachers, paused calendar |

## Why sprint 1 comes first

1. It repairs the largest gap in the simulation: quarter 2.
2. It needs no database change, so it can be switched off or removed without a trace in the schema.
3. It needs almost no decisions from you and adds no work.
4. Later sprints use its progress display and its checks.

Sprint 2 has a similar effect on learning but needs your boss rule and a database change, so it should not be the first step after the launch.

## Order of approval

Sprint 1 should start from the newest release state, only after the first classroom weeks are stable, and be switched on at the start of a week, not in the middle of a lesson.
