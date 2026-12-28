# Dungeon 404: Sprint 1 decisions and progression planning

**Status: planning and preparation finished, waiting for your approval. The application itself is unchanged.**

The January release still has no independent approval for its newest version, so nothing was built. See [BASE_VERIFICATION.md](BASE_VERIFICATION.md).

## What you asked for

| Your point | Result | Page |
|---|---|---|
| 1. Release dependency | No application code. Waiting for the exact approved commit | [Base](BASE_VERIFICATION.md) |
| 2. Confirmed XP rules, corrected simulation | The 154 XP gap is gone. It came from missing typing XP | [Fairness](GRADE_FAIRNESS.md) |
| 3. Approval table for 25 achievements, four titles | Ready to mark | [Table](APPROVAL_TABLE.md) · [PDF](APPROVAL_TABLE.pdf) · [Excel](APPROVAL_TABLE.csv) |
| 4. Grade 6 equivalents | Weekly typing replaces Bell Work everywhere. No assumed number of lesson checks | [Specification](SPECIFICATION.md) |
| 5. Shared worlds and bosses | Same three worlds and bosses, one battle per class | [Worlds](progression/WORLDS_AND_BOSSES.md) |
| 6. Automatic weekly progression | Every Monday, no action from you, breaks do not use up weeks | [Weeks](progression/WEEKS.md) |
| 7. Available XP and weekly goals | Eight separate numbers, a fair measure for goals and bosses | [Available XP](progression/AVAILABLE_XP.md) |
| 8. Complete roadmap | Four phases, steps that save you work first | [Roadmap](ROADMAP.md) |

Also here: [prototypes](INTERFACE.md) · [exact badge texts](QUARTERLY_ACHIEVEMENTS.md) · [inventory](INVENTORY.md) · [test results](TEST_RESULTS.md) · [steps for the reviewers](ACCEPTANCE.md)

## What I need from you

**To start building Sprint 1:**

1. The exact commit that is independently approved for the classroom.
2. The marked approval table, including the four titles.
3. Grade 6 and "Steady Quarter": seven weeks instead of eight? I recommend seven.

**For the later sprints, no hurry:**

4. Weekly goal at 70 power and boss at 65 class power: yes, or other numbers?
5. Worlds end with each class's own Boss Battle lesson. Or the same split for all grades?
6. An exit ticket below 100 percent brings 0 XP. Correct?
7. A shortened week needs 3 typing minutes per class day for the same 25 XP. Correct?
8. Real point values and exit ticket numbers per grade, without student names.
9. Quarter 4 dates and spring break. They are not in the repository.
10. Boss days in grade 6: the application's code says lessons 13, 24 and 43, the question bank says 13, 23 and 37. I used the first.

## Limits

- **Simulated:** students are fictional and point values are assumed.
- **Emulated iPad:** no page was checked on a physical one.
- **Not built:** pages, switches, the daily run and the weekly rollover exist as rules, tests and prototypes.
- **Two new database tables** will be needed for available XP. That migration needs a separate yes later. Sprint 1 needs none.
- **Weekly typing:** Typing.com is not connected. Someone has to confirm it once a week, or it comes from your gradebook file.

## Not touched

The January release branch, the audit and artwork checkpoints, hosted databases, real student data, migrations, image credits and Miller Bell Work.
