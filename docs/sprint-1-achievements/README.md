# Dungeon 404: Sprint 1, achievements that run themselves

**Status: built and tested, everything switched off, waiting for independent acceptance. Not merged, not deployed.**

![Teacher page](images/teacher-confirm-landscape.jpg)

## What you get

- **Thirteen permanent badges award themselves** from things you already record. Seven of them you award by hand today, six need approved Bell Work grades today.
- **Ten quarterly badges with three titles** can start with a new quarter, after you approve them once.
- **Two boss badges and the title Boss Cleanup Crew** are written down but inactive, until each class has its own boss progress.
- **Your work:** choose the badges once, look at the preview, switch on. After that, one confirmation a week for grade 6 typing.

## Pages

| Read this | For |
|---|---|
| [The 25 achievements](ACHIEVEMENTS.md) | Exact text, requirement, title and goals of each badge |
| [How it works](SPECIFICATION.md) | Your corrections, corrections of awards, fairness, my open choices |
| [Pictures of the pages](INTERFACE.md) | Student and teacher pages |
| [Test results](TEST_RESULTS.md) | Real numbers of all checks |
| [Steps for the reviewers](ACCEPTANCE.md) | Independent acceptance |
| [Roadmap](ROADMAP.md) and [decisions for later](progression/DECISIONS.md) | What comes next, not built |
| [Base](BASE_VERIFICATION.md) · [inventory](INVENTORY.md) · [XP simulation](GRADE_FAIRNESS.md) | Background |

## What happens when it is switched on

1. Open **Dungeon Management → Automatic Achievements**, choose badges, read the preview for each student.
2. Switch on. Every class is then checked by itself once a day after its period.
3. Each student gets **one** private message for the first run, not one for each badge. Nothing appears on the classroom screen.
4. Quarterly badges: approve them before a quarter starts. **For Quarter 4 that means before its first day.**

## What I need from you

**For the acceptance:** independent review of the commit in `PACKAGE_INFO.txt`. Four choices of mine are listed in [How it works](SPECIFICATION.md#choices-i-made-please-look-at-them).

**For later sprints, no hurry:** the list is in [DECISIONS.md](progression/DECISIONS.md#must-be-settled-before-these-sprints-start). The most important one is the grade 6 Boss Battle lessons, because two sources disagree.

## Limits

- **Emulated iPad only.** No page was checked on a physical one.
- **Typing.com is not connected.** Grade 6 typing needs one confirmation a week from you.
- **Fictional students only.** How often badges are earned is a simulation, not a forecast for your classes.
- **It depends on visits.** Without any visit nothing is awarded that day. The next visits catch up.

## Not touched

The January release branch, the preparation, audit and artwork checkpoints, migrations, hosted databases, real student data, image credits, exit-ticket rules and Miller Bell Work.
