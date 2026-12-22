# Classroom Experience and January Launch Sprint — implementation plan

Branch `feature/classroom-experience-launch`, cut from the approved production checkpoint `ab6e745`. No deploys, no merge to
`main`, no hosted database access, fictional data only. Each phase is a separate commit and checkpoint.

## What already existed (reused, not replaced)

| Need | Existing code reused |
|---|---|
| Student credentials | `assertStudentPin` / `prepareStudentPin` (6-digit policy, scrypt outside transactions), `signInStudent` name groups, `rateLimited`, sessions |
| Student records | `createStudent` (intake), `openEnrollment` history, retention deletion by `student_id` |
| Character | safe gamer tags (`tagOptions`/`chooseTag`), `CharacterSelect`/`CharacterStudio`, `AppearancePicker`, race/class unlock rules |
| Seats | `SEAT_LAYOUT` (26 seats), seating chart cells |
| Bell Work | sessions, rosters, late-enrollment review (`enrollmentReview`) |
| Calendar | quarter calendar model, school-day kinds, `currentPeriod`, East time helpers |
| Display | `grade-display.ts` (Today only / permanent saves, teacher notes, lock day) |
| CFU | `src/lib/cfu` server timers, OASIS CFU bank JSON (115 lessons / 460 questions) |
| Navigation | `src/components/navigation/groups.ts` (cockpit toolbar + teacher groups) |

## Phases

| Phase | Scope | Approach |
|---|---|---|
| A | Self-registration, Enrollment workspace, character creation, A4 scenario | Migration 100 (two additive tables); pending requests hold no account; teacher approval creates the student through the existing `createStudent` |
| B | Six-class template, Classroom Management, quarterly transition, permission audit | Teacher class creation (no admin needed); template defaults configurable; reuse Quarterly Setup Wizard and roster import |
| C | Academic calendar | Extend the existing quarter calendar model with exception kinds; preview shifts before saving; history kept |
| D | The Anarchist's Cookbook | Teacher playbook over existing curriculum items + pacing; stable ids; three save scopes reuse grade-display saves |
| E | Morning Setup | Refine existing Morning Setup (notes first, lesson dropdown, scope, preview, confirm and lock) |
| F | Teach Live | Five toolbar workspaces; class selector; Award XP / Bell Work Excused / Project Help; 6th grade hides Bell Work |
| G | Automatic class selection | One schedule resolver (standard, Wednesday, 2-hour delay, custom, exceptions, override); never switches a running session |
| H | CFU | Server-authoritative 30 s default countdown (15/30/45/60), hidden results until reveal; library count verification against OASIS source |
| I | Rehearsal mode | Simulated date/class over demo data only; no bypass of authorization |
| J | Full regression | Unit, PGlite, PostgreSQL, auth, migrations, tsc, build, audit, Chromium/WebKit, iPad viewports |
| K | Handoff | HANDOFF, acceptance and teacher guides, migration/deploy/rollback requirements, sanitized review package, requirement matrix |

## Ground rules kept

Registration locked by default and enforced on the server; a pending request is never an account; PINs are never shown to the
teacher or projector; no PIN oracle (a same-name PIN collision is flagged for the teacher, not reported to the student);
existing tests are not weakened; physical iPad, school Wi-Fi and projector checks are listed separately from emulation.
