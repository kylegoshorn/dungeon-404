# Automatic weekly adventures

**For a later sprint: specified and tested as rules, not built.** Rules: `tests/prepared/progression/weeks.ts`. The calculation of the weeks themselves is already used by the achievements (`src/lib/achievements/weeks.ts`). Your decisions: [DECISIONS.md](DECISIONS.md).

![Teacher page: weeks run by themselves](../images/teacher-weeks-landscape.jpg)

## The rule

Every Monday of an active quarter opens the next adventure week, at midnight in Indianapolis. You do nothing.

| Situation | What happens |
|---|---|
| The quarter starts on a Tuesday | Week 1 opens on that first day. Week 2 opens on the next Monday |
| A week without any class day, such as spring break | The adventure rests. No week is used up |
| A shortened week, even with one class day | Counts as a normal week |
| The Monday is a holiday | The week still opens that Monday |
| A snow day | The week stays open. Nothing moves |
| A full week is closed after it opened | It is not repeated, not skipped and not rewarded twice |
| You correct the calendar | Later weeks follow by themselves. A week that already opened never closes again |
| Nobody opens the app for three weeks | The next visit catches up silently. Only the current week is announced |
| Before, after and between quarters | Nothing advances |

**The January quarter has ten Monday weeks:** January 5 to March 10, with 4, 5, 4, 5, 4, 5, 4, 5, 5 and 3 class days.

## Why nothing can happen twice

- **The week is calculated from the date and the calendar.** No job counts upwards, so a missed or repeated run cannot move it.
- **One-time events,** such as opening a week, use the application's existing record of deliveries. It accepts each event once.
- **Tested:** ten simultaneous runs on PostgreSQL 17, and a server that slept through three Mondays. Every week opened exactly once.

No scheduler is required. The first page view of the week does the one-time work behind a lock.

## Your safe override

| You want | What you choose | What protects you |
|---|---|---|
| Stay in a week longer | "Stay in week 5" | Ends by itself, at the latest at the end of next week. Can be extended |
| Show another week | "Show a different week" | Changes only what is shown. Student progress stays as it is |
| Record a closure | "Correct the school calendar" | All later weeks follow |

Before saving, you see which week is shown, until when, and what opens afterwards. An override that could lose or repeat something is refused. History is never deleted.

## What the build has to change

- Today the application uses **nine blocks of five class days** and refuses any other number. Its week 2 starts on Tuesday, January 12, and its ninth block ends after the quarter.
- The build replaces these blocks with Monday weeks, in every quarter length. It keeps the existing nine scenes. In a longer world the middle scene is shown again.
- **The January release stays as it is.** This change belongs to Quarter 4, because a switch in the middle of a running quarter would renumber its weeks.

## Open

- **Quarter 4 dates and spring break are not in the repository.** The example in the picture uses made-up dates. I need the real ones before the build.
