# Character progression audit

How it was tested: a script played nine weeks (43 class days) for fictional students on a throwaway database, calling the real game rules. Behavior such as "answers 60 percent correctly" is **my assumption, not a measurement**. Six students per type, so read the numbers as a tendency. "Quarter 1" and "quarter 2" mean a student's first and second quarter in the game. Raw results: `data/quarter-simulation-results.json`. Script: `simulation/quarter-simulation.mjs`.

## Results after nine weeks

![Level by week](images/chart-level-by-week.png)

| Grade 8, three lesson checks a week | Level | XP | Boxes | Collectibles | Achievements | Longest wait for a level-up |
|---|---|---|---|---|---|---|
| Highly engaged | 20 | 1,168 | 26 | 27 | 34 | 4 to 5 class days |
| Average | 16 | 815 | 20 | 20 | 28 | 5 to 6 class days |
| Less active | 10 | 456 | 12 | 11 | 24 | 8 class days |
| Average, two excused weeks | 12 | 557 | 14 | 13 | 24 | 12 class days |
| Average, enrolled in week 4 | 12 | 538 | 14 | 13 | 25 | not comparable |

Who was simulated:

| Type | In class | Bell Work on time | Correct answers | Objectives verified | Keycards |
|---|---|---|---|---|---|
| Highly engaged | 98% | 97% | 85% | 97% | 3 |
| Average | 95% | 80% | 60% | 78% | 2 |
| Less active | 87% | 45% | 40% | 40% | 1 |

The two other types behave like the average student. They get one keycard, because a second one fell into the time they missed.

## The first quarter works well

The pace is right at three lesson checks a week: the most engaged students reach level 20 in the last week, average students level up about every third class day, and less active students still reach level 10 and 24 achievements. Nothing takes progress away from anyone. **Keep the level curve as it is.**

## Problems

**1. How often you run lesson checks decides almost everything.**

| Average student after nine weeks | Level | XP |
|---|---|---|
| One lesson check a week | 11 to 12 | 524 |
| Three a week | 16 | 815 |
| One every day, each with a reflection | 20 | 1,103 |

With daily checks, the most engaged students reach level 20 in week 6 or 7. After that, XP does nothing for the rest of the quarter: no level, no box, no stat point. Two classes in the same grade can also drift apart only because one had more checks.

**2. The second quarter feels empty.** XP, level and keycards start again, but:

| | Quarter 1 | Quarter 2 |
|---|---|---|
| New achievements, average student | 28 | 3 |
| New stat points, average student | 46 | 0 |
| New stat points, less active student | 27 | 3 |
| Days with a level-up or a new achievement | 20 of 43 | 14 of 43 |

Stat points come only from a new personal best level, so most students get none until they pass last quarter's record. Loot is not the problem: with 177 collectibles, the most engaged student owns about 52 after two quarters.

**3. Grade 6 earns less for the same effort.** There is no on-time opening XP in grade 6. An average grade 6 student ends at level 13 to 14 with 660 XP, an average grade 8 student at level 16 with 815. Even the most engaged grade 6 students stop at level 18.

**4. Crafting is practically out of reach.** Salvage comes only from duplicates, and the box prefers items a student does not have. After a whole quarter students own 0 to 8 salvage on average; the cheapest item costs 20. Only 2 of 48 fictional students had crafted anything after one quarter and 8 of 48 after two, although Codex, Collection and Inventory all advertise crafting.

**5. Keycards are the largest single reward and have no rule.** A keycard gives 100 XP, so all three are 300 of the 1,090 XP needed for level 20. No screen and no document says what a student must do. Students see three empty slots and cannot work towards them.

**6. Two excused weeks cost four levels, and nothing helps to catch up.** 100 of the 258 XP difference is the missed keycard in my assumption. The rest is simply missed lesson checks. The student is not punished, but the goal moves away.

## Part by part

| Part | What exists | Gap |
|---|---|---|
| XP and levels | 20 levels, box at each level, bigger boxes at 5, 10, 15, 20 | Nothing after level 20 |
| Stat points (Ascension) | 3 per new best level, at most 57, teacher can reset | None in later quarters |
| Attributes | Six values, races differ | They do nothing. "Make your crawler stronger, faster or more charming" on Today promises more |
| Character stages | Levels 1, 5, 10, 15, 20 | Only the slime boy has pictures for each stage |
| Race | 30, all open, locked for a quarter | None. Works well |
| Class | 30, choice from level 3, change every 7 days | 27 open at once at level 3; only three later goals. No effect, no quests |
| Loot | 177 collectibles, published odds, no purchase | None. Generous and fair |
| Collections | Eight sets, five hidden seasonal ones | Finishing one is recorded and gives nothing |
| Equipment | Hat, accessory, tool, artifact, companion, frame, background, title | Approved paintings are not in the app yet (separate decision) |
| Salvage | Comes from duplicates | See problem 4 |
| Looks for levels | New borders and scenes at levels 2, 4, 6, 8, 10 | Nothing new from 11 to 20 |
| Season reset | XP, level and keycards back to zero. Character, items, badges, lifetime XP stay | No farewell, no look back, no reward for the quarter just finished |
| Lifetime progress | Lifetime XP and best level are stored | Hardly shown, and nothing depends on it |

## Recommendations

All are cosmetic or about visibility. None changes XP values, prices, odds or grades, and each needs your approval first.

1. **A new badge chapter every quarter** (sprint 1). Modeled with 4,000 fictional students per type: 10 to 12 extra badges per quarter, for grade 6 as well as grade 8, spread over six to seven weeks.
2. **Fair targets.** My first draft was unfair: "40 correct answers" was reached by 86 percent of average students but only 15 percent of the same students with two excused weeks. With a target that shrinks for excused weeks, it is 86 and 85 percent. "Reach level 10" was unfair as well and became "climb five levels". Results: `data/chapter-what-if-fair.json` and `data/chapter-what-if-fixed-draft.json`.
3. **Goals after level 20:** prestige stars or a border per further step, looks only (sprint 3).
4. **Written keycard rules** you choose, shown to students (sprint 3).
5. **A decision on salvage** (sprint 3): a small amount for each collection milestone, or stop advertising crafting.
6. **An opening XP path for grade 6** (sprint 3, a rule change, your decision).
7. **A closing ceremony** for each quarter: best moments, title, next chapter (sprint 3).

Deliberately not recommended: streaks that break, daily login rewards, timed events outside class, anything that needs more screen time, and any XP loss.
