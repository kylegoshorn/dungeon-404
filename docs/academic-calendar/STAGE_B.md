# Stage B: Curriculum Pacing Calendar

**Historical record of Stage B.** The release candidate corrects parts of it: see [CANDIDATE.md](CANDIDATE.md).

Builds on the Stage A checkpoint `ec74b731b3db08bbb2fc06557dce656f911419c7`. Not merged, not deployed, no hosted database used. Fictional data only.
Test results: [TESTS.md](TESTS.md). Device checks: [MAC_AND_IPAD.md](MAC_AND_IPAD.md).

## What the teacher gets

`/teacher/curriculum/calendar`, in the menu under Curriculum & Pacing.

- **One calendar per grade.** 6th, 7th and 8th, by quarter. Both classes of a grade share one plan.
- **Month and Quarter.** Each day shows the lesson number, the short title, the state (Taught, Prepared, Not marked, Not every class) and the original day when it differs.
- **Progress.** Planned, taught, left and skipped; what the plan expects by today; ahead, behind or on pace; the date the last lesson can still be reached.
- **Moving a lesson.** Drag it with a mouse. On an iPad: tap the lesson, tap Move, tap the new day. With a keyboard: arrow keys and Enter, or type a date.
- **If a lesson is already there,** the page asks: swap the two, put it here and shift the others, or move this and every later lesson. A flex, makeup or review day can also be used up.
- **Other changes:** One day later, Teach again, Add makeup, review or flex day, Skip, Mark taught.
- **Nothing is saved before the preview.** The preview marks the new days in the calendar and lists every lesson with its old and new day. **Undo** is offered after each save and in Recent changes.
- **One class behind the other** is listed under "Classes that need attention". That class gets its own makeup day, or is marked taught. The shared plan does not split, and no class is moved ahead on its own.

## How ahead and behind are counted

| Question | Rule |
|---|---|
| What counts as done? | Only lessons marked taught. A date that has passed, or Morning Setup, completes nothing. |
| What is expected? | The original plan, moved past days off. Today's lesson is never late. |
| A closed day? | It moves the expectation too. It is shown separately as "planned days lost to the school calendar" and is not counted as behind. |
| Moving or postponing a lesson? | Changes its date, not the expectation. Postponing cannot hide being behind. |
| Skipped lessons | Leave the count and stay in the plan as skipped. |
| Teach again, makeup, review, flex | Use a day. They are not extra lessons. |

The Pacing Dashboard used to say "3 lessons behind" for lessons whose current day has passed. That is a different question, so it now says "3 earlier lessons not marked taught".

## How it works

There is no second curriculum and no second order. The page reads and writes the existing class plans (`pacing_plans`, `pacing_entries`); the lesson content and permanent order stay in the Cookbook. Moves apply to the current quarter only.

| Part | Where |
|---|---|
| Moves and pace, without a database | `src/lib/curriculum/pace-model.ts` |
| Reading, saving, undo | `src/lib/curriculum/pacing-calendar.ts` |
| Page | `src/app/teacher/curriculum/calendar/` |

- **Saving** repeats the preview under the existing `pacing:` locks and compares it with what the teacher saw. A change in another window, a double click or a new day off in between is refused in words.
- **Undo** restores dates, order and status. It is refused if a lesson of that change was moved, prepared or taught since, or if its old day has passed or is now off.
- **History:** a lesson keeps its identity. Taught lessons, prepared lessons and their Bell Work cannot be moved or skipped. "Teach again" adds a new day without the old Bell Work.

### Small changes to existing code

- **Morning Setup** refuses to confirm if the lesson planned for today changed after the page was opened ("Reload before confirming"). It also says when today is a makeup, review or flex day. Everything else on the page is unchanged.
- **Pacing Dashboard, checking off a grade:** a class that was off that day is left out instead of being marked taught.
- **A new day off** no longer pulls later lessons into days that were left open on purpose.
- **Cookbook, changing the lesson order:** it locked a grade's classes by period, every other schedule change by ID. Two saves at the same moment could deadlock; the database then cancelled one of them and the teacher saw a raw error. Found by the new race test (4 of 30 runs under load). It now uses the same order and passed 36 of 36. **The frozen release still has the old order.** There it can only meet an Academic Calendar change, a day-type change or Confirm All Lessons in the same instant; nothing is saved twice or half, and trying again works.
- The header's grade menu is hidden on both calendars, because they have their own.

## Database

`db/migrations/104_pacing_calendar.sql` adds two tables: `pacing_calendar_changes` (for Undo) and `pacing_class_makeups` (one class's makeup day). No existing table or row changes. **It has not been applied to the hosted database.** Without it the page can be read but not changed, and says so.

**Rollback:** redeploy the earlier app; the tables can stay. `db/ops/rollback-104.sql` removes them and refuses if they hold data. Lesson dates live in the class plans and are not touched. If both migrations are removed, run 104 before 103.

## Known limits

- **The January launch must run from the frozen release `afcb4cb`.** `scripts/hosted-upgrade-launch.sh` there applies exactly migrations 100 to 102. 103 and 104 need their own approved step.
- ~~**A makeup day for one class** is a reminder on the calendar.~~ Corrected in the candidate: it is a real lesson with its own display and Bell Work for that class only.
- **Lessons that share one day** (project days) move together.
- **Permanent order** is changed in the Cookbook, not here.
- **A finished quarter** can be read but not changed.
- **Physical Mac and iPad checks have not been done.** All device results are emulated.
- On Morning Setup, the button in the frozen release is called **Confirm All Lessons**. The order calls it "Confirm & Lock All 3 Grades". It was left as it is.
