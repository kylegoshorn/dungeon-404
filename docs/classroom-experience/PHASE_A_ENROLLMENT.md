# Phase A — Student self-registration, Enrollment workspace and character creation

## What the student sees

1. The landing page keeps the cinematic sign-in. Under **Enter the Dungeon** there is a new **Create Your Crawler** button.
2. `/join` asks for exactly five things: first name, last initial, class code, a six-digit PIN and the PIN again. The code can
   also come from the QR code (`/join?code=XXXXXX`). Entries are kept if an attempt is refused.
3. After submitting, the student waits on `/join/status` (checks every 8 s). The page says waiting, approved (with sign-in
   instructions and the starting crawler name), not approved, or expired. It is tied to an httpOnly ticket cookie scoped to
   `/join`, so another device cannot read it.
4. Once approved, the student signs in with first name, last initial and PIN as usual. On the first sign-in they go straight
   into the character creator:
   **Welcome → Crawler name → Race → Your look → Confirm → How it works → dashboard**.
   - Each choice is saved right away. A student who closes the iPad resumes at the first unfinished step.
   - "Finish later" ends the redirect; the Character page still has every option.
   - H.A.L.L.'s spoken orientation waits until the creator is finished, so it does not cover the screens.

## What the teacher sees

**Teacher → My Classes → Student Enrollment** (`/teacher/enrollment`):

| Control | Behaviour |
|---|---|
| Create a class | Grade + period (+ optional name, default `8.1` style). Registration starts locked. Teachers create only their own classes; an administrator may create one for any teacher. |
| Status chip | LOCKED or OPEN (with the closing time). Every class starts locked. |
| Open registration | Choose 15, 30, 60 or 120 minutes, or until locked. An archived class cannot be opened. |
| Lock | Immediate. |
| Lock all classes now | One button, no confirmation needed, locks every class the teacher owns (an administrator locks all). |
| Open all… | Only after typing `OPEN ALL`. |
| New code | Asks for confirmation. The old code stops working at once; requests made with it can still be decided, and they are marked "old code". |
| Show on projector | Full-screen code + QR. No names and no PINs are ever shown. |
| Pending requests | Name, request time and flags: "same name in class" and "PIN conflict" (another student with the same name already uses that PIN, so the request must be rejected). Pick a seat and Approve, or Reject. |
| Unseated students | Seat any student in this class who has no seat yet. Links to the Seating Chart and Student Management. |
| Counts | Students, pending, seated per class. |

Deactivating, moving and removing students still uses the existing **Student Management** workflows; nothing about them
changed.

## Server rules (enforced in `src/lib/enrollment/registration.ts`, migration `100_student_registration.sql`)

- **Locked by default.** A class has a registration row only once it is created lazily, and the row starts locked.
- **Locking and concurrency.** A registration request reads the class's registration row with `FOR SHARE` inside the
  transaction that inserts the request. Lock and new-code updates take the row lock. A request is therefore either fully
  admitted before a lock, or refused after it.
  - Tested on PostgreSQL 17: a lock issued while a request is in flight waits for it, and racing requests are each either
    pending or refused.
- **A pending request is not an account.** It holds a first name, last initial, scrypt PIN hash, class and code version,
  and nothing else. It cannot sign in or read any data. The student record is created only when the teacher approves, by
  the existing `createStudent`, with enrollment history reason `registration`. On approval the stored PIN hash moves to
  the account and is cleared from the request.
- **Nobody can join a class without its current code.** The code identifies the class. A regenerated code invalidates the
  old one. Codes use 6 characters from an alphabet without 0/O/1/I.
- **No overwrite.** Registration never updates an existing student. A repeated submission (same request id, for example a
  double tap) is ignored.
- **Duplicate names** are allowed, as they are in a real roster. Sign-in already tells same-name students apart by PIN. If
  the chosen PIN matches a same-name student or pending request, the request is still accepted. The student is told
  nothing different, so there is no PIN oracle; the teacher sees **PIN conflict** and must reject the request. Approval
  refuses a conflicted request on the server.
- **PINs are never shown** to the teacher, on the projector, or in any list, log or audit entry.
- **Limits:**
  - 90 sign-ups per network per 10 minutes;
  - 5 per name per hour;
  - 60 pending requests per class;
  - the teacher's enrollment actions are capped at 120 a minute.
- **Retention.**
  - Pending requests expire after 3 days.
  - Rejected and expired requests are deleted 7 days after the decision.
  - Approved requests are linked to the student (`student_id`). The existing retention deletion removes them with the
    student.
- **Audit entries:** registration.open / lock / lock_all / open_all / code, approve, reject, seating.assign.

## Race unlock (requirement conflict, reported)

The brief asks students to choose a race during character creation. The approved rules unlock races at level 3 (teacher
setting **Race unlock level**). Those rules were kept.

- At level 1 the Race step shows the full race gallery with each race's unlock level, and the student moves on to choose
  their look.
- To let new students pick a race on day one, an administrator sets **Settings → Race unlock level** to 1 (game settings are administrator-only; see Phase B). The Race step then becomes the
  existing Character Select with preview and confirm.

## Evidence

- **Unit and integration tests:** `tests/student-registration.test.ts`, 13 tests.
  - Covers: locked default, authorization, lock-all scoping, OPEN ALL, regenerated and expired codes, archived class,
    validation, pending without an account, approval and sign-in, rejection, pruning, duplicate names and the PIN-conflict
    flag, repeated request ids, the pending cap, seats, QR, onboarding markers, finishing twice and no duplicate rewards.
  - PostgreSQL-only: lock vs in-flight request, and racing requests.
- **Browser scenario:** `scripts/qa/enrollment-browser.mjs` with `scripts/qa/seed-enrollment.ts`. It runs the brief's 15
  steps plus:
  - locked-class refusal, mismatched and simple PINs, kept entries;
  - pending student cannot sign in, no PIN in the teacher view;
  - resume after reload, H.A.L.L. not covering the creator;
  - late-joiner Bell Work review, and a student session refused on teacher pages.
- **Browser results:** passed in Chromium and WebKit at iPad portrait (768×1024) and landscape (1024×768), on a fresh
  local fictional database for each run. Screenshots go to `qa-artifacts/enrollment/<engine>-<viewport>/`.
  - WebKit reports same-origin requests cancelled by a page navigation (route prefetch and polling) as "access control
    checks". The script records these in `navigationAborts` and does not count them as failures. Any other page error
    fails the run.

## Not verified here

- Physical iPad Safari, school Wi-Fi (shared public address, captive portal, content filter), the projector and QR scanning
  with the iPad camera are emulation-only so far and must be checked on site.
- Production migration: `100_student_registration.sql` is not applied to the hosted database. The historical
  `scripts/hosted-upgrade.sh` pins exactly the 22 approved files and refuses extras by design. A separate, documented step
  is required (see the Phase K handoff).
