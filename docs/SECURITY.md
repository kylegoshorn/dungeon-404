# Security model

## Principles
- **The server is the only authority.** The browser never calculates XP, levels, loot results or eligibility. Every change goes through a server action that checks the session, role and ownership, validates input, and then writes inside a database transaction.
- **Fictional data only.** The demo contains no real students. No feature sends student information to any outside service.

## Authentication and sessions
- Each platform has its own accounts (`app_users`), and Supabase Auth is not used. Staff passwords and student access codes are hashed with **scrypt** using a per-user salt and compared in constant time.
- **Student PINs (P2-H).** Every new or reset real student PIN is exactly six digits (leading zeros kept), generated with `crypto.randomInt` or validated on the server; 4–5 digit PINs and trivial patterns (`000000`, `123456`) are refused on creation and reset. Existing shorter PINs keep working until a teacher or administrator replaces them through Sign-in Security (confirmation required for more than one student; the students' sessions end; XP, characters, grades, work and attendance are kept). Whether a PIN is known to be six digits is tracked by `app_users.pin_six_digit_at` (migration 080), never inferred from the hash; unknown counts as "needs replacement". **Before classroom launch, every real student account must have a six-digit PIN.** The fictional demo PIN exists only on seeded demo accounts. Procedure: `docs/AUTH_CONCURRENCY_TESTS.md`, section P2-H.
- **Same-name sign-in** revalidates the whole active first-name + last-initial group under a shared advisory lock before a session is created; adding, reactivating, renaming or importing a student with that name takes the exclusive lock.
- A session token is 32 random bytes in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production). Only its SHA-256 hash is stored. Sessions expire after 12 hours, and signing out deletes them.
- **Roles:** `admin`, `teacher`, `student`. Pages call `requireRole`/`requireStaff`/`requireStudent`, and server actions call `assertRole`. Students are redirected away from every `/teacher` and `/display` route, and signed-out visitors are redirected to the login page. `/api/feed` returns 401 without a session.
- **Rate limits** are stored in the database (`login_attempts`):

  | Action | Limit |
  |---|---|
  | Staff login | 10 per IP per 10 minutes |
  | Student login | 120 per network (IP) and 8 per student account per 10 minutes (counted failures only) |
  | Demo login | 60 per IP per 10 minutes, checked before any passcode |
  | Student actions | 120 per minute |
  | Teacher actions | 600 per minute |
  | Studio actions | limited per minute |
  | AI drafting | 10 per minute, plus a monthly cap |

- **Demo login** only works when demo mode is on, and only for demo accounts. On a deployment, demo mode is **off unless `DEMO_MODE=true`** is set explicitly; locally it defaults to on. If `DEMO_PASSCODE` is set, it is also required. The passcode is checked in constant time, *after* the rate limit, and the "remember me" cookie stores only a hash, never the passcode.
- **Administrator gate (`src/lib/access-policy.ts`).** On a deployment, signing in as an admin (password *or* demo switch) also requires `ADMIN_PASSCODE` (≥12 characters). With no passcode configured, admin access is disabled entirely. Each admin session is bound, through an `httpOnly` `d404_admin` cookie, to the passcode in force when it was created, so changing or removing `ADMIN_PASSCODE` ends every admin session at once. The published demo admin password therefore no longer grants admin on the public site. Locally, the gate is open for development and tests.
- **Staff login** is also limited per username (10 per 10 minutes), not only per IP. Expired sessions are cleaned up occasionally on sign-in.

## Authorization and scoping (`src/lib/access.ts`)
- A teacher can act only on their own classes. Every student ID in a request (up to 200 per bulk action) must belong to one of the acting teacher's classes, or the whole request is rejected with 403. Admins can act on all classes.
- Objectives, events, floors and seating charts are checked against the class or grade campaign they belong to.
- Students can only read and change their own crawler. Loot boxes can only be opened by their owner, and only once. Equipping requires owning the item. Identity changes enforce the unlock level and cooldown.

## Database
- **RLS is enabled on every table with no policies.** On Supabase, `db:setup` also revokes all privileges from the `anon` and `authenticated` roles, so the public Data API cannot read or write anything even if someone finds the project URL. Only the server's own connection has access. A test checks that RLS is on for every table.
- **Rewards are transactional.** XP, level-ups, loot boxes, keycards, achievements, event rewards and help deductions each run in one transaction with `SELECT … FOR UPDATE` row locks.
- **Duplicate-reward protection:**
  - Every XP award carries a `request_id` (unique) and repeating it has no effect.
  - Level boxes are unique per `(student, source_ref)`, so undo and redo never mint a second box.
  - Keycards pay +100 XP once per season.
  - Achievements are unique per student.
  - Event rewards are paid once.
  - Help records are idempotent.
- **Audit log:** every teacher/admin action, including undo, overrides, studio status changes, campaign actions and resets, is written to `audit_log` with actor, target and details. Teachers see their own actions and actions on their students; admins see everything.

## Input handling
- All inputs are length-limited and type-checked on the server. IDs are validated as UUIDs and numbers are bounded (custom XP ±100; the XP floor is 0).
- **Content Studio:**
  - `cleanContent()` strips control characters and `<`/`>` from text.
  - Art is chosen from an **allow-list of art keys**. Teachers never upload or write SVG markup.
  - Colors must be `#rrggbb` hex, and every enum is checked.
  - All artwork is produced by trusted code in `src/lib/art`.
- React escapes all text. The only `dangerouslySetInnerHTML` use is for SVG built by the art kit from allow-listed keys and validated colors.
- HTTP headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN` and a restrictive `Permissions-Policy`.

## AI safety
- **Off by default.** It runs only if `ANTHROPIC_API_KEY` is set on the server, an admin enables it, *and* the monthly request limit is above zero and not yet reached.
- Only **teachers/admins** can use it, and only in the Content Studio. Students cannot send prompts and never see unreviewed content.
- **No student data is sent.** The request contains only the content *kind* and the teacher's short *theme* text, which is cleaned to letters, numbers and spaces and limited to 40 characters. Names, rosters, XP and classes are never included.
- The response is validated against a strict schema, cleaned again and saved as a **draft**. A person must review the art and unlocks before approving and publishing it.
- The key is read only on the server and is never sent to the browser. Usage, counted in tokens, is logged in `ai_usage`.
- If the model declines a request, a server-side refusal fallback lets a fallback model handle it, so teachers see drafts or a clear error rather than an empty result.

## Loot fairness (no gambling mechanics)
Boxes are free, cosmetic and never sold. Odds are published, there are no near-miss animations, and every reveal can be skipped. Boxes are guaranteed at every level and milestone. Duplicates become salvage, and any loot collectible can be crafted directly, so collecting never depends on luck.
