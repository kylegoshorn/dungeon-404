# Student and teacher pages

**Prototypes, not finished pages.** They use the application's real styles, badge pictures and texts, with a fictional student and class. The switches do not do anything yet. The screenshots come from an emulated iPad, not a physical one.

## Student page

| What you asked for | Where |
|---|---|
| Clear progress | A bar and "4 of 5" on every open badge |
| Quarterly and permanent, clearly apart | "This quarter" with its end date, "All time" marked "no end date" |
| Recently earned | At the top, with dates |
| Understandable requirements | One plain sentence on each locked badge, with the student's own goal |
| Reward preview | "Reward: the title …" before earning, "You received: …" after |

"Almost there" shows the three closest badges. A goal that can no longer be reached says "Opens again next quarter" instead of showing a hopeless bar.

**Grade 8, landscape**

![Grade 8 landscape](images/student-grade-8-landscape.jpg)

**Grade 6, portrait.** Grade 6 never reads about Bell Work.

![Grade 6 portrait](images/student-grade-6-portrait.jpg)

More: [grade 8 portrait](images/student-grade-8-portrait.jpg) · [grade 6 landscape](images/student-grade-6-landscape.jpg) · [the page today](images/today-student-landscape.jpg)

## Teacher page

- **One main switch,** off at the start.
- **Four group switches:** Bell Work and lesson checks, quick XP reasons, objectives, welcome tour.
- **A preview with names and evidence** before anything is switched on.
- **One switch for the quarterly badges,** which starts them with the next quarter and can be cancelled until then.
- **Planned lesson checks per week,** one number per grade.

There is nothing to do daily. Official grades stay outside Dungeon 404.

**Before switching on**

![Teacher page, off](images/teacher-off-landscape.jpg)

**After switching on, portrait**

![Teacher page, on](images/teacher-on-portrait.jpg)

More: [off, portrait](images/teacher-off-portrait.jpg) · [on, landscape](images/teacher-on-landscape.jpg)

## Measured on the emulated iPad

1180 × 820 and 820 × 1180, all eight combinations:

| Check | Result |
|---|---|
| Sideways scrolling | None |
| Buttons and switches smaller than 44 pixels | None |
| Cut-off text | None |
| Smallest text | 11.5 pixels, the rarity labels |
| Lowest text contrast | 4.96 to 1 (the usual minimum is 4.5) |

Details: `data/prototype-measurements.json`.
