# Specification for the build

**Status: specified and tested as rules, not built into the application.** The build starts when you name the exact independently approved classroom commit and have marked the [approval table](APPROVAL_TABLE.md).

This page covers Sprint 1, the automatic achievements. The next sprints have their own pages:

- [Automatic Monday weeks](progression/WEEKS.md)
- [Available XP and weekly goals](progression/AVAILABLE_XP.md)
- [Shared worlds and class bosses](progression/WORLDS_AND_BOSSES.md)

The rules exist as runnable code in `tests/prepared/`. The application never loads that folder. During the build the rules move into `src/` and the tests move into the regular suite.

## Your decisions, and where they are

| Your decision | How it is fixed in the rules |
|---|---|
| Weekly typing is the grade 6 equivalent of Bell Work | The six Bell Work badges and the steady weeks use typing in grade 6. Lesson checks alone never earn them |
| No assumed number of lesson checks | Goals follow the checks you really held. The setting "planned lesson checks" is gone |
| Regular participation is attainable, exceptional work stays meaningful | See "How often" in the approval table |
| No goal or title is final | Nothing starts without your marked table |
| Bell Work badges use recorded answers, not grades | On-time, late and makeup answers count. An open review flag or an approved zero holds one answer back |
| Three quick XP reasons may count | Only XP a teacher gave, never undone XP. Helping and focus need three different days |
| Start only at an approved quarter boundary | You approve in advance. Only the next quarter **created after** that approval starts the twelve. A deployment never does |

## Exactly once

- The database allows each badge once per student. That rule exists today and stays.
- The daily run locks one student at a time and reads everything again behind that lock. A second run, a manual award or a correction at the same moment cannot double a badge or a title.
- If one student's award fails, the others keep theirs. The next run finishes the rest.
- Students cannot trigger an award. Every rule reads records that only you or the application create.

## Corrections and undo

| Situation | Result |
|---|---|
| You undo quick XP before the next run | It does not count |
| You undo quick XP after the badge was awarded | The badge stays until you take it back. Nothing is paid twice |
| You take a badge back | It never returns by itself. You can still award it by hand |
| You take a badge back that gave a title | The title stays, as with every item reward today |
| An answer gets an open review flag or an approved zero | It does not count while that is so |
| An absence is corrected to excused | The next run uses the corrected mark. Goals can only get smaller |

## Absences, closures and changes

- Absent and excused days are never a miss.
- A week in which a student was away on more than half of the class days lowers the goals.
- A student without any trace for a whole week is treated as away, even if nobody marked it.
- Weeks without work, holidays and shortened quarters lower or skip goals.
- A grade is never judged on an activity it does not have.
- Weekly typing belongs to the whole week. Finishing it later still counts.

## How weekly typing gets in

Typing.com is not connected to Dungeon 404. The rules read the existing objective of the category "Typing practice", which you confirm.

- **In this sprint:** the build creates this objective by itself each week for grade 6. You confirm it once for the class, with exceptions.
- **Later:** a typing column in your weekly gradebook export replaces that confirmation.

## When awards happen

**Once per school day and class, after that class's last period.** The run starts with a teacher page view, for one class at a time. It never runs inside a Bell Work submission, so a badge problem cannot delay or lose an answer.

## What the build changes

| Part | Change |
|---|---|
| Rules and queries | New files in `src/lib/game/`, taken from the prepared folder |
| Bell Work badges | `src/lib/bell-work/recognition.ts` uses the new rules instead of approved grades |
| Awarding | `awardAchievement` stays. It gets one new option, "quiet", so a daily run never floods the projector |
| First run | Earlier work counts. A student sees one summary card instead of many messages |
| Switches | Stored in the existing settings record. Everything starts **off** |
| Texts | New requirement texts for the thirteen, corrected in the display. The content import never overwrites existing entries |
| Pictures | Three Bell Work badges name pictures that do not exist (`radio`, `calendar`, `refresh`). They get existing ones: headset, clipboard, loop |
| Student page | New achievements page from the prototype |
| Teacher page | New "Automatic achievements" page from the prototype |
| Database | **No migration.** Existing tables hold everything |

## Not part of this sprint

XP values, levels, loot odds, prices, grades, Bell Work timing, exports, artwork, skin tones, Miller Bell Work. Monday weeks, available XP and class bosses follow later and separately.

**Two boss badges and the change of bosses:** until class bosses exist, "First Boss Down" and "Clean Sweep" read the victories the application records today, for the whole grade.

## Order of the build

1. Move to the approved commit, run the complete regression suite unchanged.
2. Settings and switches, everything off.
3. Rules, queries and the daily run. The prepared tests join the regular suite.
4. Teacher page with preview.
5. Student page.
6. Quarter boundary and the twelve badges, with the texts and goals you approved.
7. Full verification, simulation again, review package. Stop for review.
