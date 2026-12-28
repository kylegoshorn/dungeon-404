# Dungeon 404: Sprint 1, achievements that run themselves

**Status: the four findings of the first independent review are corrected. Everything is switched off. Waiting for the second review. Not merged, not deployed.**

**Reviewers start here: [README_FOR_REVIEWER.md](README_FOR_REVIEWER.md).**

![Teacher page](images/teacher-confirm-landscape.jpg)

## What you get

- **Thirteen permanent badges award themselves** from things you already record. Seven of them you award by hand today, six need approved Bell Work grades today.
- **Ten quarterly badges with three titles** can start with a new quarter, after you approve them once.
- **Two boss badges and the title Boss Cleanup Crew** are written down but inactive, until each class has its own boss progress.
- **Your work:** choose the badges once, look at the preview, switch on. After that, one confirmation a week for grade 6 typing.

## Pages

| Read this | For |
|---|---|
| [The four corrections](CORRECTIONS.md) | What was wrong, what changed, which tests prove it |
| [The 25 achievements](ACHIEVEMENTS.md) | Exact text, requirement, title and goals of each badge |
| [How it works](SPECIFICATION.md) | Your corrections, corrections of awards, fairness, your confirmed decisions |
| [Pictures of the pages](INTERFACE.md) | Student and teacher pages |
| [Test results](TEST_RESULTS.md) | Real numbers of all checks |
| [Steps for the reviewers](ACCEPTANCE.md) | Independent acceptance |
| [Roadmap](ROADMAP.md) and [decisions for later](progression/DECISIONS.md) | What comes next, not built |
| [Base](BASE_VERIFICATION.md) · [inventory](INVENTORY.md) · [XP simulation](GRADE_FAIRNESS.md) | Background |

## What happens when it is switched on

1. Open **Dungeon Management → Automatic Achievements**, choose badges, read the preview for each student.
2. Switch on. Every class is then checked by itself once a day after its period, never while a student can hand in Bell Work.
3. Each student gets **one** private message for the first run, not one for each badge. Nothing appears on the classroom screen.
4. Quarterly badges: approve them while the quarter before is running. **For Quarter 4 that means before you confirm the change to Quarter 4, with the main switch on.**
5. A lesson check with few answers shows a hint. It counts unless you cancel it.

## What I need from you

**For the acceptance:** independent review of the commit in `PACKAGE_INFO.txt`.

**For later sprints, no hurry:** the list is in [DECISIONS.md](progression/DECISIONS.md#must-be-settled-before-these-sprints-start). The most important one is the grade 6 Boss Battle lessons, because two sources disagree.

## Limits

- **Emulated iPad only.** No page was checked on a physical one.
- **Typing.com is not connected.** Grade 6 typing needs one confirmation a week from you.
- **Fictional students only.** How often badges are earned is a simulation, not a forecast for your classes.
- **It depends on visits.** Without any visit nothing is awarded that day. The next visits catch up.
- **A long time for one student delays the others' badges.** If you approve Bell Work for one student until tonight, all badges wait until then. Nothing is lost.

## Not touched

The January release branch, the preparation, audit and artwork checkpoints, migrations, hosted databases, real student data, image credits, exit-ticket rules and Miller Bell Work.
