# Fairness between grades 6, 7 and 8

**All numbers come from simulated, fictional students with assumed behavior. They are not measurements of your classes.** XP, levels, boxes, lesson checks, objectives and bosses run through the application's real code.

## The answer in short

- **Achievements are fair.** Grade 6 earns the same twelve quarterly badges, and all six Bell Work badges have an equal path through lesson checks.
- **The XP gap remains: 154 XP in this simulation**, close to the reported 155. It comes from on-time Bell Work, which grade 6 does not have.
- **You can remove its unfair effect without changing a rule.** Class and grade rankings only compare students with the same routine. The gap matters only on the schoolwide board, and a class appears there only if you join it.

![XP by source](images/chart-xp-by-source.png)

## Nine weeks, three lesson checks a week

Averages at the end of the quarter, six fictional students per row.

| Grade | Student | XP | Level | Quarterly badges, of 12 | Newly automatic badges, of 13 |
|---|---|---|---|---|---|
| 6 | Highly engaged | 952 | 17.8 | 12.0 | 8.5 |
| 6 | Average | 653 | 13.5 | 11.8 | 8.7 |
| 6 | Less active | 378 | 8.3 | 10.8 | 5.0 |
| 6 | Average, two weeks excused | 459 | 10.2 | 12.0 | 8.3 |
| 6 | Average, joined in week 4 | 400 | 9.2 | 12.0 | 7.0 |
| 7 | Highly engaged | 1,149 | 20.0 | 12.0 | 7.2 |
| 7 | Average | 823 | 16.2 | 12.0 | 6.7 |
| 7 | Less active | 489 | 11.0 | 10.8 | 4.8 |
| 7 | Average, two weeks excused | 594 | 12.5 | 12.0 | 6.2 |
| 7 | Average, joined in week 4 | 507 | 11.0 | 11.7 | 5.5 |
| 8 | Highly engaged | 1,150 | 20.0 | 12.0 | 7.3 |
| 8 | Average | 807 | 15.8 | 11.8 | 6.7 |
| 8 | Less active | 466 | 10.5 | 11.0 | 4.8 |
| 8 | Average, two weeks excused | 598 | 12.7 | 11.8 | 6.2 |
| 8 | Average, joined in week 4 | 513 | 11.3 | 12.0 | 4.7 |

**With one lesson check a week**, an average student earns 11.8 quarterly badges in grade 6 and 11.7 in grade 8. The less active earn 10.2 in both.

![Quarterly badges by week](images/chart-quarterly-by-week.png)

## Worth knowing before you approve the goals

**The twelve are generous.** Almost everyone who takes part earns ten to twelve. Only Suspiciously Well Informed clearly separates students. That suits "progress for everybody", but it means the epic badges are not rare in class. If you want a harder top end, tell me which goal to raise.

Two reasons the model shows fewer than 13 automatic badges per student:

- The welcome tour is not part of the simulation.
- The simulated teacher gives two recognitions a week for the whole class. Helper and focus badges need three different days per student, so nobody reached them.

## What stands in for Bell Work in grade 6

| Badge | Grades 7 and 8 | Grade 6 |
|---|---|---|
| First Signal Received | First Bell Work answer | First lesson check |
| Before the Bell | 10 answers on time | 6 lesson checks |
| Full Week Uplink | A week without missing Bell Work | A week without a missing lesson check |
| World Log Complete | The weeks of one world like that | The same with lesson checks |
| Quarter Archive Sealed | 6 complete weeks, nothing missing | 6 complete weeks, one missing check allowed |
| Signal Recovered | A makeup answer after an absence | The objectives of the missed week |

Quarter Archive Sealed allows one miss in grade 6 because a lesson check cannot be handed in late, while Bell Work can.

## Your choices for the XP gap

| Option | Average XP in grade 6 | Rule change? | Work for you |
|---|---|---|---|
| **A. Leave XP alone, keep classes off the schoolwide board** | 653 | No | None |
| B. Give "Typing practice" XP once a week in bulk, 5 XP per day practiced | 846 | No, it uses an existing reason | Once a week |
| C. New rule: 5 XP for taking part in the day's lesson check, grade 6 only | 784 | **Yes, needs your separate approval** | None |

For comparison: 823 in grade 7 and 807 in grade 8.

**I recommend A for January.** It costs nothing and changes nothing. If you want one schoolwide ranking later, C fits best, because it closes most of the gap without giving you a weekly task. B lands slightly above grades 7 and 8 when students practice on most days.

I changed no XP rule. Option C exists only inside the simulation.

## Assumptions

- Nine weeks with five class days each, two holidays, one fixed random start value.
- Three lesson checks a week with three questions each, plus one written reflection a week.
- An average student is present on 95 percent of days, answers 60 percent of questions correctly and hands in 80 percent of Bell Work on time.
- Six students per type is a small group. Differences of a few XP between grades 7 and 8 are chance.

Repeat it with `docs/sprint-1-achievements/simulation/three-grade-simulation.mjs`. All condensed results: `data/three-grade-results.json`.
