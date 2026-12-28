# Corrected XP simulation for grades 6, 7 and 8

**The students are fictional and their behavior is assumed. These are not measurements of your classes.** What is confirmed and what is assumed is listed below.

## The answer in short

- **The 154 XP gap is gone.** It came from counting nothing for weekly typing. Typing brings a typical grade 6 student about 216 XP in the January quarter, on-time Bell Work about 132 in grade 7 and 152 in grade 8.
- **Grade 6 is not behind any more.** In two of the four assumed sets a typical grade 6 student is ahead of both other grades, by 38 and 78 XP, because of the larger assignments. In the other two, grade 6 is level with the next grade.
- **Grade 8 has the most XP available when it has many exit tickets. It does not always earn the most,** because an exit ticket pays only at 100 percent.
- **No equalizing, as you decided.** Classes and grades keep different totals. Goals and bosses use a share of each student's own class work, so different totals do no harm.

![XP by source](images/chart-xp-by-source.png)

## Confirmed and assumed

| Confirmed by you | Confirmed by the repository | Assumed by me |
|---|---|---|
| 1 XP per assignment, project and mini-challenge point | Quarter 3: January 5 to March 10, 44 class days, ten Monday weeks | How many points each piece of work has |
| 5 XP per on-time Bell Work, up to 25 a week | Bell Work days: 35 in grade 7, 40 in grade 8 | How many exit tickets there are |
| 25 XP for 15 minutes of weekly typing in grade 6 | Lesson names, projects, quizzes, mini-challenges, Boss Battle days | That an ordinary finished lesson is one assignment |
| 10 XP for an exit ticket at 100 percent | XP levels, 100 XP per keycard, lesson check XP | How often students take part, and how well |
| Grade 6 larger points, grade 7 more projects, grade 8 more exit tickets | | How often you give recognition XP |

Your three statements about the grades hold in all four assumed sets. A test checks that.

## Results for four sets of assumptions

Total XP at the end of the quarter, average of 480 typical students per grade.

| Assumed set | Points for an assignment (6 / 7 / 8) | Exit tickets a week (6 / 7 / 8) | Grade 6 | Grade 7 | Grade 8 |
|---|---|---|---|---|---|
| Small points | 15 / 10 / 10 | 0 / 1 / 2 | 857 | 819 | 813 |
| Middle | 20 / 10 / 10 | 1 / 1 / 3 | 1,012 | 934 | 908 |
| Middle, daily exit tickets in grade 8 | 20 / 10 / 10 | 0 / 1 / 5 | 972 | 934 | 955 |
| Large points | 30 / 15 / 15 | 2 / 2 / 5 | 1,303 | 1,294 | 1,147 |

**Available classroom XP** in the same sets:

| Assumed set | Grade 6 | Grade 7 | Grade 8 |
|---|---|---|---|
| Small points | 565 | 605 | 630 |
| Middle | 810 | 755 | 780 |
| Middle, daily exit tickets in grade 8 | 710 | 755 | 900 |
| Large points | 1,230 | 1,230 | 1,145 |

## Five types of students, middle set

| Student | Total XP (6 / 7 / 8) | Level at the end (6 / 7 / 8) |
|---|---|---|
| Highly engaged | 1,323 / 1,258 / 1,259 | 20 / 20 / 20 |
| Typical | 1,012 / 934 / 908 | 18.6 / 17.5 / 17.2 |
| Less active | 567 / 520 / 490 | 12.1 / 11.3 / 10.8 |
| Typical, two weeks excused | 770 / 683 / 681 | 15.2 / 13.9 / 13.9 |
| Typical, joined in week 4 | 646 / 586 / 625 | 13.4 / 12.4 / 13.0 |

![Levels](images/chart-levels.png)

**Worth knowing:** with the confirmed rules, highly engaged students reach level 20 around week 9 of 10. With large point values or many lesson checks it is about week 7. After that XP changes nothing for them. I changed no level rule. Goals after level 20 are on the [roadmap](ROADMAP.md).

## Why goals count power and not XP

An exit ticket with 9 of 10 brings 0 XP. If the weekly goal counted XP, the grade with the most exit tickets would miss it most often. So the goal counts **class work power**: the same share, but an exit ticket counts with its real result.

Share of weeks in which a typical student reaches a goal of 70:

| Middle set | Grade 6 | Grade 7 | Grade 8 |
|---|---|---|---|
| Measured by XP | 79% | 69% | 49% |
| Measured by power | 80% | 84% | 88% |

![Weekly goal](images/chart-weekly-goal.png)

The less active reach the power goal in 26, 12 and 14 percent of the weeks. Students with two excused weeks reach it as often as typical students, because excused work leaves the calculation.

## Limits

- **Your real point values decide the totals.** Send me one real assignment list per grade, without student names, and I replace the assumptions.
- 1,000 fictional students per grade in 40 classes, fixed random start value 404. Differences below about 20 XP are chance.
- One lesson check and three recognitions a week for the class. A second run uses three checks and ten recognitions.

Repeat it: `node --experimental-strip-types --no-warnings docs/sprint-1-achievements/simulation/quarter-simulation.ts`. All results: `data/quarter-simulation.json`.
