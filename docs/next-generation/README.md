# Dungeon 404: next generation review

Audit and planning only. No application code, rule, artwork or database was changed. All student data is fictional, and all numbers about students are from a simulation, not from your classes.

## The answer in short

**A student's first quarter in the game already works. The second one is nearly empty.** In the simulation, fictional grade 8 students earn 24 to 34 new achievements in quarter 1 and 1 to 4 in quarter 2. The most valuable next step is therefore **"Achievements that run themselves"**: 13 more badges award themselves, 12 new badges come each quarter, and progress becomes visible. It needs no database change and no extra weekly work from you.

![New achievements per quarter](images/chart-new-achievements.png)

## Seven findings

1. **67 achievements:** 37 automatic, 24 by hand, 6 switched off. The six Bell Work badges cannot be earned in your weekly routine, even if published.
2. **The level curve is good** at three lesson checks a week. How often you run lesson checks decides more than anything a student does.
3. **There are no separate worlds for grades 6, 7 and 8.** All grades share the same three worlds, bosses and stories. The curriculum differs, and the app can already hold different bosses per grade.
4. **Grade 6 earns less for the same effort:** about 155 XP, or two to three levels, per quarter.
5. **Objectives are the hidden weak point.** Without them, Quests stays empty and no boss falls automatically. Creating them by hand means about 65 forms per quarter.
6. **Four pages feel like a premium game.** 14 of the 22 student pages show no picture at all.
7. **Two rewards do not work as they appear:** crafting is practically out of reach, and nobody can read how keycards are earned.

## Read in this order

| Document | Content |
|---|---|
| [ROADMAP.md](ROADMAP.md) | What to keep, what is missing, six sprints |
| [SPRINT_1_SPECIFICATION.md](SPRINT_1_SPECIFICATION.md) | Detailed plan for the next sprint and five decisions |
| [ACHIEVEMENT_AUDIT.md](ACHIEVEMENT_AUDIT.md) | Summary, exploits, fairness |
| [ACHIEVEMENT_TABLE.md](ACHIEVEMENT_TABLE.md) | All 67 achievements, also as `data/achievements.csv` |
| [PROGRESSION_AUDIT.md](PROGRESSION_AUDIT.md) | Nine-week simulation, XP, loot, stages, season reset |
| [GRADE_WORLDS_AUDIT.md](GRADE_WORLDS_AUDIT.md) | What the grades share, and a campaign for each |
| [STUDENT_EXPERIENCE_AUDIT.md](STUDENT_EXPERIENCE_AUDIT.md) | 22 pages, seven defects |
| [TEACHER_WORKLOAD_AUDIT.md](TEACHER_WORKLOAD_AUDIT.md) | What repeats, and what may be automated |

## How reliable is this?

| Statement | Basis |
|---|---|
| Rules, rewards, evidence, duplicates | Read in the source code |
| Levels, loot, achievements per quarter | Real game rules, fictional students, assumed behavior, six students per type |
| Effect of the new chapter | Separate small model, 4,000 fictional students per type |
| Student pages | Emulated iPad in a desktop browser, January 5 version `e9fe371`. The newer commits change no student page |
| **Not checked** | Physical iPad, real classes, live site, production database |

## Decisions for later sprints

These can wait. Only the five questions in the sprint 1 specification are needed now.

- Which boss days are right for grade 6: 13, 24, 43 or 13, 23, 37?
- When may a class boss fall if a student is excused?
- What must a student do for each keycard?
- Should grade 6 get XP for its class opening?

## State of the branches

| Branch | State |
|---|---|
| Artwork, `f848b6fa7b5bbd34650e5821bf1208bd94931df8` | Frozen, not touched |
| January 5 release | Not touched. Other work has moved it from `e9fe371` to `099d292` since the artwork branch started |
| This review | Built on the artwork checkpoint. Adds documents, fictional results and one setting that stops automatic deployment of this branch |

**Important for later:** the four newer commits in the January release correct Bell Work schedule changes. They do not affect any finding here, but the artwork branch does not contain them. Artwork integration and sprint 1 must start from the newest release state, not from `e9fe371`.
