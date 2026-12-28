# Specification for the build

**Status: specified and tested as rules, not built into the application.** The build starts when you name the independently approved classroom commit.

The rules exist as runnable code in `tests/prepared/achievements/`. The application never loads that folder. During the build, the rules move into `src/` and the tests move into the regular suite.

## Your approved decisions, and where they are

| Your decision | How it is fixed in the rules |
|---|---|
| 1. Bell Work badges use recorded answers, not approved grades | On-time, late and makeup answers all count. An open review flag or an approved zero holds one answer back until you resolve it |
| 2. Three quick XP reasons may count | Only XP a teacher gave, only positive, never undone XP. Helping and focus need three different days |
| 3. Three lesson checks a week, configurable by grade | Default 3, one to five, one number per grade |
| 4. Twelve proposals for approval | [QUARTERLY_ACHIEVEMENTS.md](QUARTERLY_ACHIEVEMENTS.md) |
| 5. Start only at an approved quarter boundary | You approve in advance. Only the next quarter **created after** that approval starts the twelve. A deployment never does |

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

## When awards happen

**Once per school day and class, after that class's last period.** The run starts with a teacher page view, for one class at a time. It never runs inside a Bell Work submission, so a badge problem cannot delay or lose an answer.

In the simulation a run for 30 fictional students took 76 to 90 ms at the median and about 0.4 seconds at most, on this test computer.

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

XP values, levels, loot odds, prices, grades, Bell Work timing, exports, boss rules, artwork, skin tones.

The audit also proposed repairs to older badges and a repeat guard for the "grant box" button. Your order for this sprint does not name them, so they stay on the roadmap.

## Order of the build

1. Move to the approved commit, run the complete regression suite unchanged.
2. Settings and switches, everything off.
3. Rules, queries and the daily run. The prepared tests join the regular suite.
4. Teacher page with preview.
5. Student page.
6. Quarter boundary and the twelve badges, after your approval of the texts.
7. Full verification, simulation again, review package. Stop for review.
