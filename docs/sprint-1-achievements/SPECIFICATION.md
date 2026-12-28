# How the automatic achievements work

**Status: built and corrected after the first independent review, everything starts switched off, waiting for the second review.** The code is in `src/lib/achievements/`. The four corrections: [CORRECTIONS.md](CORRECTIONS.md). Requirements and texts of all 25 badges: [ACHIEVEMENTS.md](ACHIEVEMENTS.md).

## Your corrections, and where they are

| Your correction | What the application does now |
|---|---|
| Blank Bell Work earns nothing | An answer of only spaces, line breaks or invisible characters is no answer |
| Recorded answers, no approved grades needed | On-time, late and makeup answers count as handed in. An open review flag waits. A zero you approved does not count |
| No judging of written answers | The badges say "Taking part". The application never rates an answer |
| Quarter Archive Sealed | Text and rule now say the same: every week of the quarter, at least four that count, decided when the quarter is over |
| No award without real opportunities | Every badge has its own minimum. With fewer it is awarded to nobody |
| Taking part is not mastery | Every badge shows its kind. Only the two badges for correct answers say "Showing what you know" |
| Goal, bar and text agree | All three read the same number from `rules.ts`. A test compares them for every badge and grade |
| Earned achievements and titles stay | Nothing is deleted or renamed. If records are corrected later, you see "Needs a look" and decide |
| Boss badges inactive | First Boss Down and Clean Sweep are only written down: no rule, no switch, no award. A victory of the whole grade gives nothing |
| Steady Quarter | Seven of ten weeks in grade 6, eight in grades 7 and 8. Fewer weeks ask for less |

## When badges are awarded

**Once a day for each class, after its period is over. You do not have to open any page for it.**

- Any normal visit of a signed-in student or teacher can finish the day of one class, after its own page is already on the way.
- **Bell Work always comes first.** While any student can still hand in Bell Work, nobody is evaluated: on time, late, revised, in a makeup session, or with a longer time you approved for one student. Two minutes before and after are kept free too.
- A longer time that ends on a later day protects only that student. The others are not held up for days.
- It never runs during the class's own period.
- One visit works on one class, and only one visit in the whole school does this at a time. It stops after six seconds. The next visit goes on.
- A student who is busy at that moment is skipped and comes later. An evaluation waits at most 0.2 seconds for a student.
- If nobody opens the application for a week, the next visits catch up, one class at a time.
- After the quarter you have two weeks for corrections. Then the quarter is settled once.
- "Check now" on the teacher page does the same at once, if you want it. While Bell Work can be handed in, it says so and does nothing.

There is no scheduled service and no external program.

## Why nothing is awarded twice

- The database accepts each badge once for each student. That rule existed before and stays.
- Each student is awarded in one short transaction, behind the same lock as XP and boxes. Behind that lock the switches and records are read again.
- A second run, a retry, an award by hand or a correction in the same moment changes nothing about that. Tested with eight runs at once on PostgreSQL 17.
- If the award for one student fails, the others keep theirs. The next run finishes the rest.
- Students cannot cause an award. Recognition counts only when a teacher gave it.

## Corrections

| Situation | Result |
|---|---|
| You undo quick XP before the daily check | It does not count |
| You undo it after the badge was awarded | The badge stays until you take it back. Nothing is paid twice |
| You take a badge back | It never returns by itself. Your reason is kept in the history, the student does not see it |
| You take back a badge with a title | The title goes back too, also when the student is wearing it |
| You award a badge by hand | Always possible, also after taking it back |
| A record is corrected after the award | You see it under "Needs a look": keep it or take it back |

## Weekly typing in grade 6

- You confirm the week once for the whole class and tap the exceptions. Students who were away most of the week start as "excused".
- **It gives no XP.** The 25 XP come only from your weekly gradebook import. The confirmation is a record in the history and nothing else.
- Three minutes for each class day: a week with four class days asks for 12 minutes.
- A reminder appears on your home page and on the weekly XP page until the week is confirmed.
- A week you did not confirm counts for nobody and against nobody.
- **Keyboard Gladiator counts every different week you confirmed, over all quarters.** The same week in the same quarter counts once, even with two records. A week you corrected to "not finished" or "excused" does not count.

## Quarterly badges

- Ten badges with their own row for each quarter, so an earned one stays with its quarter for good.
- You approve the next quarter in advance, while the quarter before it is running. The approval belongs to exactly that one change of quarter.
- **Only the quarter change itself starts them,** the step you confirm in the quarter setup. Editing dates, a deployment, a restart and normal visits start nothing.
- If the approval does not fit the change (another quarter was running, or the main switch is off), it ends unused. The history says why. It never moves on to a later quarter.
- Repeating the quarter change starts nothing twice.
- They give the badge and three of your four titles. No XP, no box, no salvage. The titles cannot come from boxes or crafting. Boss Cleanup Crew waits for class bosses.

## Fairness

- Absent and excused days are left out, never counted as a miss.
- A student who was away for more than half of a week does not owe that week.
- Late enrollment: work from before is never owed, and goals get smaller.
- Holidays, closures, "No school" days and shortened quarters lower the goals.
- **Only you can cancel a lesson check.** Few answers never cancel it: whoever answered keeps the credit.
- An absent or excused student does not owe the check. A small class has the same rules as a large one.

## Lesson checks with few answers

- If less than a third of the students who were in class answered, you see a hint on the Automatic Achievements page and in the CFU history. **You do not have to do anything.** The check counts.
- Was it a mistake? Press "Cancel this check". Then it counts for nobody and against nobody. Answers and XP stay.
- You can count it again at any time, under CFU, History. Each step is kept in the history with your name.
- Only teachers of that class can do this.
- A badge that was already awarded stays. You see it under "Needs a look".

## Decisions you confirmed

1. **World Log Complete** uses the first, second and last third of the quarter's calendar weeks (weeks 1 to 3, 4 to 6, 7 to 10 in January). The map today counts blocks of five class days, so the borders can differ by a few days. You accepted this until Quarter 4, when both are planned to use the same weeks. The badge page says so.
2. **Bell Work badges have one owner.** As long as you never touch their switches, they follow approved grades exactly as in January. The first use of a switch, on or off, changes that badge for good: only the new rule decides, and off means nobody gets it. The first check then looks back. First Signal Received and Before the Bell count all quarters, the other four count the running quarter. Whoever has the badge keeps it and gets it only once. The badge page explains this before you switch.
3. **The switches are the same for all classes.** An administrator can change them, or the only teacher with active classes.
4. **Lesson checks** are cancelled only by a teacher, as described above.

## What the application stores

**No migration.** The switches are in the existing settings record. Runs, confirmations and corrections are in the existing audit history. Earned badges are in the existing table.

While the main switch is off, a teacher page looks at the setting at most once a minute and does nothing else. A student page does nothing at all.

## Not changed

XP rules, levels, loot odds, prices, grades, Bell Work times, exports, artwork, skin tones and Miller Bell Work. An exit ticket below 100 percent is treated as before.
