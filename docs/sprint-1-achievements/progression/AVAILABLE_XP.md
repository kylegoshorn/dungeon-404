# Available XP, weekly goals and progress

**For a later sprint: specified and tested as rules, not built.** Rules: `tests/prepared/progression/available.ts`. Your decisions: [DECISIONS.md](DECISIONS.md).

![Student page, grade 8](../images/adventure-grade-8-landscape.jpg)

## Eight numbers, kept apart

| Number | Meaning |
|---|---|
| Total XP | Everything earned this quarter. It decides the level, as today |
| Available classroom XP | The maximum of all work that is already graded for this student |
| Classroom XP earned | What the student earned from exactly that work |
| Bonus and recognition | Total minus classroom XP: quick XP, lesson checks, keycards, weekly awards |
| Earned share | Classroom XP earned, in percent of available |
| Weekly goal | Class work power of this week, 0 to 100 |
| Module progress | The same over the weeks of one world |
| Quarter progress | The same over the whole quarter |

## The confirmed XP rules

| Work | XP |
|---|---|
| Assignment, project, mini-challenge, quiz | 1 per point |
| Bell Work, grades 7 and 8 | 5 when on time, up to 25 a week. As today |
| Weekly typing, grade 6 | 25 for 15 minutes |
| Exit ticket | 10 for 100 percent |

- **An exit ticket below 100 percent brings 0 XP.** That is today's behavior. You will confirm it separately, so nothing was changed.
- **A shortened week needs fewer typing minutes for the same 25 XP:** 3 minutes per class day. You confirmed this, and Sprint 1 already shows it.

## What counts, and what never counts against anyone

| Situation | Treatment |
|---|---|
| Not graded yet | Open. It is shown as "waiting for a grade", never as a zero |
| Excused, or absent on that day | Leaves the calculation completely |
| Joined later | Earlier work does not exist for this student |
| Shortened week | Fewer chances, so a smaller goal |
| Graded late | Added to the week the work belongs to |
| Grade corrected | Only the difference is booked, up or down |
| Work withdrawn or excused later | Leaves the share. XP already earned stay |

## Weekly goal: 70 percent to begin with

- **You decided:** at first 70 percent of the eligible available classroom XP, changeable, checked against real data. The rules here use "power" as the measure. [What is still open](DECISIONS.md).
- **Power** is the student's share of this week's class work. An exit ticket counts with its real result, although it pays XP only at 100 percent. [Why](../GRADE_FAIRNESS.md#why-goals-count-power-and-not-xp).
- **Reached** is only shown when open work cannot take it back.
- **Not reached** is never called failed. Next Monday starts fresh.
- **No reward of its own.** The goal appears in the weekly report. A prize would be a new XP or loot rule, and that needs your separate decision.
- **Power is not a grade.** The page says so. Official grades stay outside Dungeon 404.

## Where the numbers come from, without extra work

![Teacher page: classroom XP](../images/teacher-xp-landscape.jpg)

**One gradebook export a week, loaded in your browser.** The application can already read this file format. Names stay in your browser.

1. Each column brings its maximum points. A number is a grade, `EX` is excused, an empty cell stays open.
2. The file has no due dates. A column whose title matches a lesson in your pacing guide goes to that lesson's week. Every other column goes to the current week, and one tap changes it.
3. A column starts to count once the first student in the class has a grade.
4. You see the preview, then book everything with one button.
5. Loading the same file again books nothing. A corrected grade books only the difference.

**Bell Work is never read from the file.** Dungeon 404 counts it itself, so it cannot be paid twice. The same holds for anything you already gave as quick XP: this is a rule for you, because the application cannot recognize it. **Do not enter the same work in the old weekly XP file as well.**

**Weekly typing:** if you keep it as a gradebook column, it comes with the same file. If not, one confirmation a week for the whole class, with exceptions, is enough.

## What the build needs

- **Two new tables,** for published work and its results. That is a database migration and needs your separate approval. A draft exists only inside the tests.
- XP is booked through the existing engine, with its existing protection against double entries.
- Tested on PostgreSQL 17: eight simultaneous uploads of the same grades, half of them with the columns in another order, book every point once.
