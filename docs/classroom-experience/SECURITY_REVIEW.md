# Security and privacy review · classroom experience sprint (ab6e745 → launch branch)

Scope: every change on `feature/classroom-experience-launch` since the approved checkpoint `ab6e745`. Method:
- read each new server action, page, library module and migration;
- grep audit of auth guards;
- tests listed in `TEST_RESULTS.md`.

Fictional data only; no hosted system was accessed.

## Authorization
| Surface | Guard | Verified by |
|---|---|---|
| New server actions: `calendar.ts`, `classrooms.ts`, `cookbook.ts`, enrollment parts of `registration.ts` | `assertRole('teacher','admin')`, then per-object checks (`assertClassroom`, `assertGrade`, owner checks); per-user rate limits (40–120/min) | `classroom-management`, `registration`, `calendar`, `cookbook` tests (other-teacher and student refusals) |
| Changed actions: `cfu.ts` (timer), `quarter.ts`, `onboarding.ts`, `bell-work.ts`, `teacher.ts` | Unchanged guards; timer input validated server-side (`timerSeconds`) | `cfu-timer`, `season`, `onboarding` tests |
| New teacher pages: calendar, classrooms, cookbook, enrollment, rehearsal | `requireStaff()` | `navigation` test plus browser checks |
| Public `/join` and `joinAction` | No session needed. Limits: 90 sign-ups per network per 10 min, 5 per name per hour, 60 pending per class. Needs the class's current code; the class must be open. | `registration` tests (locked, wrong code, old code, limits, race on PG17) |
| `/join/status` | Shows only the request matching this device's random ticket. The ticket is stored as a SHA-256 hash; the page shows minimal name, class and decision. | `registration` test |
| Quarter start (school-wide) | `quarterAuthority`: administrator, or the only teacher with active classes | `classroom-management` test |
| Game settings, including race unlock level | **Administrator-only, unchanged** (as directed: "Keep race unlock level configuration administrator-only") | Existing config tests |
| Destructive operations (permanent deletion, retention ledger, staff accounts, demo reset) | Administrator-only, unchanged | Existing retention and security tests |

No new route handler (`route.ts`) or API endpoint was added.

## Privacy
- **Registration data:**
  - first name, last initial, scrypt PIN hash, class, code version;
  - no last name, email, ID or birthdate;
  - the PIN hash moves to the account on approval and is cleared from the request;
  - PINs are never shown or logged.
- **PIN-conflict design:** the student is never told about a conflict, so there is no PIN oracle; the teacher sees the flag and must reject.
- **Private teacher notes and reflections:**
  - read only by `src/lib/cookbook/server.ts` for the owner;
  - excluded from `publicLesson`, the projector, student pages and APIs, the Bell Work snapshot and the shareable CSV;
  - checked by the tests and by the Cookbook browser check (projector HTML has no note text).
- **Rehearsal:**
  - the preview page runs in a `read only` transaction, enforced by the database; the test fingerprints 10 tables before and after;
  - the sandbox script refuses to start if `DATABASE_URL` or `VERCEL` is set;
  - `LOCAL_PGLITE_DIR` affects only the embedded database.

  No production bypass and no hidden override.
- **Retention:**
  - pending requests expire after 3 days;
  - rejected and expired requests are deleted 7 days after the decision;
  - approved requests are linked to the student, so the existing deletion removes them.
- **Exports:** the Cookbook CSV neutralises formula cells and contains no private fields.

## Database
| Migration | Change | Risk |
|---|---|---|
| `100_student_registration` | 2 new tables; widens `enrollment_history_reason_check` to allow `registration` (drop + add) | Additive. The constraint is re-added and validated; existing rows satisfy it. |
| `101_academic_calendar` | 2 new tables | Additive |
| `102_cookbook` | 5 new tables | Additive |

- All 9 tables have row-level security enabled; `anon` and `authenticated` are revoked, with no policies.
- No column is dropped or altered and no data is rewritten.
- The upgrade was rehearsed from the production-shaped state:
  - launch: **33/0**;
  - release candidate: **47/0**.
- A repeat run applies nothing, and a 17-file baseline is refused until the RC upgrade has run.
- See `PRODUCTION_MIGRATION_100_102.md`.

## Timing integrity (CFU)
- The countdown end time is set by the database clock (`expires_at`).
- Clients only display it, with skew correction.
- Expiry and auto-reveal run on the server.
- A repeated launch within 8 s returns the existing session, so there are no duplicates.
- Responses after expiry are refused (existing rule).

## Dependencies
`npm audit` (production and all): **0 vulnerabilities**.

One new runtime dependency (Phase A): `qrcode-generator` 2.0.4.
- MIT licence, no dependencies of its own; pinned exactly in `package-lock.json` with an integrity hash.
- Used server-side to draw the enrollment QR code as SVG, so no external QR service sees the class code.

## Residual risks and limitations
1. **Shared network limit.** The registration limit is per network address. On school Wi-Fi all iPads share one address, so 90 sign-ups per 10 minutes is the class-wide ceiling. That is enough for one class at a time (26 seats). Two classes registering in the same 10 minutes would be close to it.
2. **Code visibility.** The class code is visible on the projector during registration. Anyone who sees it can request to join, but the teacher must approve every request, and **Lock** or **New code** ends it at once.
3. **Save-then-lock in Morning Setup.** These are two actions. If locking fails after a scoped save, the save stays; this is reported on screen.
4. **Single-teacher quarter authority.** This matches this school; with several teachers an administrator must start quarters.
5. **Physical checks still to do.** Physical iPad Safari, VoiceOver, projector and school Wi-Fi behaviour are not verified (see `ACCEPTANCE_GUIDE.md` §C).
