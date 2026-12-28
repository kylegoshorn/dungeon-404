# Roadmap for the complete student experience

**Sprint 1 is built and waits for independent acceptance. Everything else is a plan, and every step needs your yes.** Steps that save you work come first. Your decisions of December 27 are in [DECISIONS.md](progression/DECISIONS.md).

## The four phases at a glance

| Topic | January launch | Quarter 3 | Quarter 4 | 2027–2028 |
|---|---|---|---|---|
| 1. First day and character | Ready in the release | First goal at the end of the tour | | Returning students keep their character |
| 2. Daily classroom adventure | Ready: Today, Bell Work, lesson checks | | New home page with week, goal and boss | |
| 3. Automatic weeks | Runs today in blocks of five class days | | **Monday weeks** | All four quarters planned at once |
| 4. Module quests and bosses | By hand, as today | | Class bosses with fair power | Quests for quarters 1, 2 and 4 |
| 5. Achievements | By hand, as today | **13 become automatic** (built, switched off) | **10 quarterly ones start.** The 2 boss badges wait for class bosses | New chapters |
| 6. Weekly report | | Student report | Adds goal and boss | |
| 7. Quarter finale and legacy report | | | Finale and legacy report | Year book |
| 8. Future quarters | | | Start for everyone at zero, badges stay | Goals after level 20 |
| 9. Human skin tones | | After the artwork, own yes | | |
| 10. Frozen artwork | | Steps C, A, B, own yes each | | Wide backgrounds, seasons |
| 11. Long-term development | | | | See below |

# January launch requirements

**Nothing from this package is needed for January 5.** The release needs only what is already on your list:

- [x] Independent approval of one exact commit: `afcb4cb5ff0452150713435bc4cc258a86dcef60`
- [ ] Your written authorization for backup, migrations 100 to 102 and deployment
- [ ] Mac, physical iPad, projector and Wi-Fi checks
- [ ] Rehearsal on January 4, registration on January 5

**How your confirmed XP rules work from day one, without new software:**

| XP | Way in January |
|---|---|
| Bell Work | By itself |
| Assignments, projects, mini-challenges, exit tickets, typing | The existing weekly XP file: one sum per student |
| Recognition | Quick XP, as today |

Keep classes off the schoolwide board. That is the default.

# Quarter 3 improvements

Earliest start: when the first classroom weeks are stable. No step here needs a database change.

| Order | Step | What it takes off your hands | Depends on |
|---|---|---|---|
| 1 | **Thirteen automatic achievements. Built in Sprint 1, switched off** | Seven badges you would award by hand. Six Bell Work badges that need approved grades today | Independent acceptance, your yes for merging, then for switching on |
| 2 | **Weekly typing for grade 6 with one confirmation. Built in Sprint 1** | One form a week | Together with step 1 |
| 3 | **Weekly report for students**, from data that exists today | Answers "what did I do this week?" | Step 1 |
| 4 | Artwork steps C, A, B | Nothing. It is for the students | Your yes for each step, real iPad check |
| 5 | Human skin tones | Nothing. It is for the students | Step 4 B, your yes, real iPad check |

**Please collect during Quarter 3:** real point values and the number of exit tickets per grade. They replace my assumptions before goals are fixed.

# Quarter 4 improvements

They start at the quarter boundary, never in the middle of a running quarter. Build and review happen during Quarter 3.

| Order | Step | What it takes off your hands | Database change |
|---|---|---|---|
| 1 | **Automatic Monday weeks** | Planning and correcting weeks by hand | None expected |
| 2 | **Ten quarterly achievements. Built in Sprint 1.** Approve them before the first day of Quarter 4 | Nothing to do. A fresh set of goals each quarter | None |
| 3 | **Available XP and weekly goals** from one gradebook export a week | Adding up XP for the weekly file | **Two new tables, separate approval** |
| 4 | **Class bosses and module quests,** then First Boss Down, Clean Sweep and Boss Cleanup Crew | Up to 65 objective forms and 130 confirmations a quarter for all three grades | None expected beyond step 3 |
| 5 | **Quarter finale and legacy report** | A closing ceremony that prepares itself | None expected |

**If time gets short: steps 1 and 2 are complete on their own.** Steps 3 to 5 can wait until the next school year without breaking anything.

# Next school year, 2027–2028

| Priority | Step | Why |
|---|---|---|
| 1 | New school year in one guided setup: calendar with all four quarters, classes, returning students | It has to happen once a year anyway, and it is many separate steps today |
| 2 | Lesson plans for quarters 1, 2 and 4 | The repository holds only the January quarter. Bosses, quests and boss days need the others |
| 3 | One **Game Control** page | Boss, objectives, suggestions and awards in one place instead of about 70 menu entries |
| 4 | Goals after level 20, looks only | Highly engaged students reach level 20 around week 9, some in week 7 |
| 5 | Written keycard rules, a decision about crafting | A keycard is 100 XP and has no rule. Crafting is hardly ever affordable |
| 6 | Topic texts per grade for the shared worlds | Same worlds and bosses, story lines that match the lessons. **No new artwork** |
| 7 | Year book for each student, seasonal artwork, wide backgrounds | Approved pictures exist. The game cannot show all of them yet |

# The topics in detail

## 1. First day and character

- **Exists:** six short steps, 30 races, boy or girl, can be finished later.
- **Add:** a first goal at the end, "Answer today's Bell Work and open your first box", for grade 6 "Finish your typing". A reminder for students who left without a race.
- **Known flaws from the audit:** a message card covers part of the tour. Two sentences explain levels and attributes wrongly.

## 2. Daily classroom adventure

- **First five minutes:** Bell Work or typing. **Last three minutes:** lesson check or exit ticket, then one short summary of XP, level and badge.
- The new home page puts today's work first, then the week, the goal and the boss. [Prototype](INTERFACE.md).
- Nothing needs the app at home. No streaks, no daily login rewards.

## 3. Automatic weekly adventures

[Specification](progression/WEEKS.md).

## 4. Module quests and boss battles

- One quest per world with three parts, read from work you already have: **learn** (lesson checks), **build** (the project of this module), **face the boss** (class power on the Boss Battle day).
- You enter nothing. Missing or excused work never blocks the class. [Specification](progression/WORLDS_AND_BOSSES.md).

## 5. Achievement automation

Built in Sprint 1: [how it works](SPECIFICATION.md), [the 25 achievements](ACHIEVEMENTS.md).

## 6. Weekly accomplishment report

- Appears by itself on the first class day after the week. It shows finished work, XP, badges, finds, one recognition and what the class did to the boss.
- Only the student and you see it. No comparison with others, no list of missing work.
- You get one line per class: how many reached the goal. Nothing is sent to anyone.

## 7. Quarter finale and personal legacy report

- **Finale on the last class day,** on the projector: the three bosses, the class's strongest week, the titles earned. Class results only.
- **Legacy report** for each student: character, level, best week, finished projects by name, badges, titles, rarest find. It stays readable in later quarters and can be printed.
- It prepares itself. You choose when to show the finale.

## 8. Future quarter progression

- XP, level and keycards start again, as today. Character, items, badges, titles and lifetime XP stay.
- The quarterly badges come back with new goals and the new quarter's name.
- Bosses return with full health.

## 9 and 10. Skin tones and artwork

- **Ready and frozen** at `f848b6fa7b5bbd34650e5821bf1208bd94931df8`. Steps C (portraits and auras), A (collectibles) and B (fitted hats and capes) are rehearsed and can be taken back one by one.
- **Skin tones come after step B,** because hats need the matching heads. Six tones, free choice, "Tan" is today's picture.
- Every step needs its own yes and a check on a physical iPad.

## 11. Long-term rules

- One sprint, one branch, one review, one approval.
- Every automatic feature starts switched off and shows a preview.
- Grading, Bell Work times and Miller Bell Work stay outside the game.
