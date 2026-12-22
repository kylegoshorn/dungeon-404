# Phase C — Academic calendar

**Where:** My Classes → **Academic Calendar** (`/teacher/calendar`). It is also linked from the Quarterly transition
checklist in Classroom Management.

## What the teacher can do

- **Navigate months:** Previous, Next and Today buttons.
- **Select days:**
  - tap a date to select it;
  - Shift-tap selects every weekday between two dates;
  - **From / To + Select weekdays** does the same without a keyboard modifier (touch and keyboard friendly).
- **Mark the selected days with a type and an optional note.**
  - **No school (lessons move):** Holiday, School break, Teacher workday, Weather closure, School closure,
    Assembly / non-instructional day.
  - **School with a different schedule (lessons stay):** Wednesday schedule, Two-hour delay, Custom schedule
    (any bell schedule type saved for the class).
- **Edit or remove** any upcoming exception. Changes are staged as "unsaved" with per-day Undo.
- **Semesters:** add, rename, change dates, remove.
- **Quarter dates:** edit the start and end of the imported curriculum quarters. A start date already in the past is
  locked.
- **Preview** before saving. The preview shows:
  - counts of new, changed and removed exceptions;
  - each quarter's instructional days before → after;
  - for every class, which lessons move (from → to) and how many no longer fit before the quarter ends;
  - bell-schedule effects per class and day;
  - warnings, for example "this class has no two-hour-delay bell times; it keeps its normal schedule".
- **Save** applies exactly the previewed state. If anything changed since the preview, nothing is saved and the
  teacher is asked to preview again.

Weekends are always non-instructional and cannot be selected. **No district calendar is preloaded.** The teacher
enters the school's holidays and breaks.

## How it works (reuse, not replacement)

| Concern | Existing service reused |
|---|---|
| Moving lessons when a day is cancelled | `editQuarterCalendar` (quarter `days_off` → relay of the remaining lessons to the next instructional days, its own preview token, grade-plan consistency check) |
| Bell times on modified days | Class bell schedules via `setSchoolDay` / `withDayKind` (Wednesday, delay, No school). Custom types write the same override. |
| History protection | Past dates refused; published or completed lessons are never moved; a day with Bell Work cannot be closed |
| School timezone | `schoolDate()` (America/Indiana/Indianapolis) decides "today" |

New migration **`101_academic_calendar.sql`** (additive, RLS enabled):

- `academic_calendar_exceptions`: one live row per teacher and date. Changing or removing an exception keeps the old
  row with `removed_at`, and the page shows it under **History**.
- `academic_semesters`.

Days off created earlier in Quarter Setup are kept. The calendar shows them as "Off" and only removes a day off that
it added itself.

Each teacher's exceptions affect only that teacher's quarters and classes. Season-wide holidays (`season_calendars`)
are not changed by this page.

## Evidence

- `tests/academic-calendar.test.ts`, 5 tests with the clock pinned:
  - model rules;
  - closure preview → save → lesson on the next instructional day;
  - bell schedule "No school" → changed to a two-hour delay (day back in, bell type `delay`, history row, audit);
  - past days and Bell Work days refused;
  - students refused; teacher isolation; foreign quarter refused;
  - semesters; custom schedule without bell times reported.
- `scripts/qa/calendar-browser.mjs` (seed `seed-morning-fixtures.ts`): 7 checks pass in Chromium and WebKit at iPad
  portrait and landscape.

## Limitations

- Exceptions are per teacher (this school has one CS teacher). A shared school-wide calendar for several teachers
  would be a later change.
- Lessons that no longer fit before the quarter ends are reported in the preview, not removed. The teacher decides in
  Pacing.
- Custom bell schedules must first exist in the class's Bell Work schedule. The calendar never invents bell times.
- Physical iPad, school Wi-Fi and projector checks are not done here (browser emulation only).
