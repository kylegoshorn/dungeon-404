# Phase I — Safe teacher rehearsal

Teachers no longer need to change quarter dates to try the classroom outside the instructional calendar. There are two tools.

## 1. Rehearsal page (`/teacher/rehearsal`, in the sidebar under the Academic Calendar)
Pick a class, any date and a sample XP amount. The page shows what Dungeon 404 would do that day:

| Simulated | Source (same code the real day uses) |
|---|---|
| Instructional date, quarter, day number, holidays | the class's pacing plan and quarter dates, plus the Season Control holidays (`planDates`) |
| Bell Work availability (standard / Wednesday / two-hour delay, open, bell, deadline, close) or the reason there is none; 6th grade Typing.com | `classSchedule` + `bellPreview` |
| Morning Setup lesson, with the Cookbook current-quarter version when there is one | the pacing entry for that date + `quarterContent` |
| Classroom display content | the same lesson fields the display is built from |
| CFU questions linked to that lesson | `curriculum_links` → `cfu_lessons` / `cfu_questions` (preview only, nothing launched) |
| Student progression (level, next level, race unlock) | `getConfig` level thresholds and `raceUnlockLevel` (administrator setting, read only) |
| Student onboarding | the real `/join` steps |

**How it stays safe**
- Every query runs in a `READ ONLY` PostgreSQL transaction, so the database itself refuses any write.
- The page has no server actions and launches nothing. It cannot change:
  - quarter dates, student records or XP;
  - grading or pacing;
  - notifications;
  - projector sessions.
- Authorization is the normal one:
  - staff only (`staffOnly`);
  - a teacher can only rehearse their own classes (`assertClassroom`).

  There is no override, bypass or hidden flag; enrollment, authentication and retention rules are untouched.
- A dashed **REHEARSAL · nothing is saved** banner is always shown.

## 2. Local rehearsal sandbox (hands-on practice)
Launching a CFU, running Bell Work, enrolling a student and awarding XP all write data, so a hands-on rehearsal cannot be isolated safely inside the real site without new infrastructure. The isolated alternative, at no cost, runs on the teacher's own computer:

```
scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z          # 9:20 a.m. Indianapolis, launch day
scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z reset    # start again with fresh fictional data
# open http://127.0.0.1:3098 and use the demo teacher / student cards; Ctrl-C stops it
```

- It uses a separate embedded database under `./.rehearsal` (`LOCAL_PGLITE_DIR`; gitignored, apart from `./.data`).
- It seeds fictional classes and the fictional Jan 5 – Mar 10 quarter (`scripts/rehearsal-seed.ts`).
- It sets the server clock to the chosen instant (`scripts/qa/clock-shift.mjs`).
- It refuses to start when `DATABASE_URL` or `VERCEL` is set. The clock shift and the seed also refuse outside the local demo. `LOCAL_PGLITE_DIR` only affects the embedded local database; a hosted `DATABASE_URL` never reaches it.

**Verified:**
- the sandbox started at 2027-01-05 09:20;
- the seed reported the sandbox date as 2027-01-05;
- the Phase H CFU timer browser check passed against it (teacher, projector and student countdown, expiry, early reveal).

**Limitation:** the sandbox needs Node and the project checkout (the same setup as local development). Physical iPads would have to reach the teacher's computer over the network, which this phase does not set up. Use browser windows on the same computer to play students.

## Verification
- `tests/rehearsal.test.ts` (5 tests, clock pinned to Dec 22):
  - launch day: 9:15 standard Bell Work, day 1 lesson;
  - a whole-table fingerprint of quarters, pacing, students, XP, CFU, Bell Work, displays, audit and grades is unchanged;
  - Wednesday, MLK Day holiday, Saturday, the Jan 4 workday (outside the quarter) and 7th P3 (11:27);
  - 6th grade Typing.com;
  - the XP preview does not change any student;
  - authorization: student refused, another teacher refused, invalid date refused;
  - the database refuses writes in a read-only transaction;
  - the page has no actions and shows the banner.
- `scripts/qa/rehearsal-browser.mjs` (launch day and holiday) passes in Chromium and WebKit, iPad portrait and landscape (browser emulation).
- `tests/navigation.test.ts` passes (10/10) with the new sidebar entry.
