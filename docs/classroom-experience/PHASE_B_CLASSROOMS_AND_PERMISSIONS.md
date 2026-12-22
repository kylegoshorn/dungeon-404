# Phase B — Quarterly classroom management and teacher permissions

## Classroom Management (`/teacher/classrooms`, My Classes → Classroom Management)

- **Active classes**: name, grade and period, registration status, students, seated, waiting for approval. Links to
  Enrollment, Seating and Students.
- **Rename / period**: grade is fixed, because it decides curriculum and progression. A period already used by another
  active class of the same grade is refused.
- **Archive / restore**: archiving hides the class from daily tools and locks its registration. Students keep their
  accounts, XP, history and seats. Nothing is deleted. A class cannot be restored onto a grade+period that is in use.
- **Six-class template**: 8.1, 8.2, 7.3, 7.4, 6.5, 6.6 by default.
  - Grades, periods and names are editable and rows can be added or removed (up to 12).
  - **Create missing classes** skips any grade+period the teacher already has, so running it twice is harmless.
  - New classes start with registration locked.
- **Create one class**: grade + period, optional name (defaults to `8.1` style).
- **Quarterly transition checklist**:
  1. lock registration;
  2. plan the quarter in Quarterly Setup (with preview and typed confirmation);
  3. archive or create classes;
  4. fresh class codes on the first day, or the optional roster import;
  5. check the calendar and pacing.

**Curriculum and pacing** are shared per grade: curriculum items and grade display are keyed by grade, and every class of a
grade gets its plan from the same items. Rosters, seats, codes, Bell Work sessions and XP stay per class.

**Roster import** (`/teacher/roster-import`) is unchanged and optional. Self-registration (Phase A) is the primary path.

## Quarterly transition authority

The season is school-wide. Starting one archives the current season for every class, resets floor progress and, unless
"carry XP" is chosen, starts XP standings fresh. Nothing is deleted.

`src/lib/season/authority.ts`, function `quarterAuthority`:

- an **administrator** may always start a quarter;
- a **teacher** may start one only when no other teacher has active classes. That is this school's setup (one CS teacher),
  and it guarantees one teacher's transition never changes another teacher's classes. Otherwise the teacher is told to
  ask an administrator.

This rule now gates:

- the Quarterly Setup Wizard (drafts, preview, activation);
- the bare "start season" action;
- season-wide calendar name and dates.

The safeguards are unchanged:

- drafts change nothing;
- activation needs the preview hash (nothing changed since review), the typed `START <QUARTER NAME>` phrase and a
  request id, so a replay runs nothing twice;
- the wizard's new-class rows are forced to the teacher's own account, and "keep" can only list the teacher's own
  classes.

## Permission matrix (audited)

| Area | Teacher (own classes) | Administrator | Where enforced |
|---|---|---|---|
| Create / rename / archive / restore classes | ✓ own | ✓ any, or for a teacher | `src/lib/classroom/manage.ts` |
| Enrollment: codes, open/lock, approve/reject, seats | ✓ own | ✓ all | `src/lib/enrollment/registration.ts` (`assertClassroom`) |
| Quarter prep (wizard), start season, season-wide calendar dates | ✓ when sole teacher | ✓ | `quarterAuthority` |
| Grade calendars, holidays, pacing, curriculum import, display, Morning Setup | ✓ | ✓ | existing staff checks |
| CFU, Teach Live, Bell Work, XP awards, timers, broadcast | ✓ own classes | ✓ | existing `assertClassroom` / staff checks |
| Routine student management (add, move, deactivate, reset PIN, unlock) | ✓ own classes | ✓ | `src/lib/intake/students.ts`, `security/accounts.ts` |
| Game settings (XP economy, loot, race/class unlock levels) | read-only | ✓ | `saveConfigAction` (admin) — unchanged |
| Permanent student deletion, retention ledger | ✗ | ✓ | `src/lib/retention.ts` |
| Staff accounts, teacher recovery, network lockout recovery | ✗ | ✓ | `src/lib/security/accounts.ts` |
| Demo reset and other destructive demo controls | ✗ | ✓ | `resetDemoAction` |

Tests: `tests/classroom-management.test.ts`.

- **Template and classes**: defaults, idempotence, configurability, isolation between teachers, duplicate periods,
  validation, a teacher cannot create a class for someone else, an administrator can.
- **Archive and restore**: own classes only, nothing deleted, registration locked on archive, period conflicts on restore,
  audit entries.
- **Quarter authority**: administrator always; a teacher alone; a teacher refused when another teacher has active
  classes; archived classes of others do not count; students refused.

- **Permission boundary**: a teacher is refused permanent deletion, the deletion preview, network lockout list and
  recovery, and teacher account recovery. Game settings, demo reset and administrator class creation keep their
  `{ admin: true }` gate (checked in source, because server actions read the session).

`tests/quarter-setup.test.ts`:

- the original refusal assertions are kept unchanged, now in a school where a second teacher has active classes;
- a new test covers the sole-teacher path: drafts change nothing, new classes are always the teacher's own, the typed
  phrase is still required, and the audit names the teacher.

## Browser evidence

`scripts/qa/classrooms-browser.mjs` runs on a fresh local fictional database each time. It checks:

- the teacher's classes are listed;
- the six-class template creates the three missing classes and skips the three demo classes;
- a second run has nothing to create;
- rename, archive and restore;
- new classes appear in Student Enrollment as LOCKED;
- Quarterly Setup opens for the demo teacher, with the template button in the Classes step.

It passes 8/8 in Chromium and WebKit at iPad portrait (768×1024) and landscape (1024×768). This is browser emulation
only: physical iPad, school Wi-Fi and projector checks are listed separately in the handoff.

## Not changed

- The Quarterly Setup Wizard's preview, confirmation phrase, request id and nothing-deleted guarantees.
- The roster import flow.
- Hosted production: migration 100 (Phase A) is the only schema change so far; Phase B adds no migration.

## Reported conflict

The brief lists "quarter/season config" as a teacher permission, while game settings stay administrator-only. Race and
class unlock levels live in game settings, so changing the race unlock level for day one (see Phase A) needs an
administrator account. They were not moved to teachers because the same settings page controls the XP and loot economy
for the whole school.
