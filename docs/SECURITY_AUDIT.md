# Security and privacy audit · Sprints 1–13 + Convergence + Sprint 16

Branch `feature/crawler-intake` · December 2026. Scope: the Dungeon 404 application and its migrations, reviewed locally.

**Method.** Code review of every server action, route handler, page guard and migration, plus automated tests. Tests ran against isolated local databases only: embedded PGlite and a throwaway local Postgres 16. All accounts were fictional. No hosted database was read or written, no real student data was used, and no production setting was changed.

## Summary by severity

| ID | Severity | Area | Status |
|---|---|---|---|
| S13-1 | **High** (launch blocker) | Account creation | **Fixed** in this sprint |
| S13-2 | Medium | Student sign-in code strength | **Addressed in Convergence H** (6-digit minimum for new codes; legacy codes replaced on the teacher's schedule) |
| S13-3 | Medium | Content Studio is editable by every teacher | **Addressed in Convergence H** (teacher-owned drafts; admin approves and publishes) |
| S13-4 | Low | Per-name login lockout can be triggered by a classmate | **Addressed in Convergence H** (teachers see and clear lockouts, with an audited reason) |
| S13-5 | Low | Data API grants on Supabase rely on default privileges | **Fixed** for 060; verification query provided for hosted |
| S13-6 | Low | No Content-Security-Policy header | **Report-only CSP added in Convergence H**; enforcing needs iPad testing |
| S13-7 | Low | `/api/health` lists applied migration names publicly | Accepted (used for release checks); documented |
| S13-8 | Info | Teacher layout runs season reconciliation on page views | Documented in AUTOMATION_PLAN.md |
| S13-9 | Info | Rate limits key on `x-forwarded-for` | Accepted on Vercel (header set by the platform) |
| S16-1 | Medium (before real students) | Production and every Preview most likely share one database | Open · demo-only today; separation plan in HOSTED_UPGRADE_RUNBOOK.md §9 |
| S16-2 | Low | The GitHub repository is public | Open · no secrets or student data found; make private before real use (free) |
| S16-3 | Medium (grade integrity) | A revision after approval could reach Canvas or a family report with the old grade | **Fixed** in Sprint 16 |
| S16-4 | Low (data integrity) | Family-report PDFs replaced non-Latin-1 student text with "?" | **Fixed** in Sprint 16 |

There are no Critical findings. No cross-classroom data exposure was found.

## Findings

### S13-1 · High · Teacher-created students could not sign in on a real deployment (fixed)
`createStudentAction` always inserted `is_demo = true`. On a deployment with demo mode off, `passwordLoginAllowed(true)` is false, so every student a teacher created by hand was locked out. There was also a second problem: real accounts counted as demo accounts, so **Reset demo** would not have refused to wipe them.

**Fix:** accounts now follow `demoModeEnabled()`, and roster imports do the same. `tests/student-management.test.ts` (S13-1) covers it. Existing hosted demo accounts are unaffected.

### S13-2 · Medium · Four-digit student codes are guessable over days
Sign-in allows 4–10 digits. The per-name limit is 8 attempts per 10 minutes, so a four-digit code (10,000 values) falls in about four days on average if someone targets one name.

- **New in this sprint:** roster imports issue 6-digit codes, which pushes this to more than a year.
- **Recommendation:** require at least 6 digits when a teacher sets or resets a code, and consider district SSO later (FEATURE_PARITY.md, deferred). This changes what teachers type, so it is left for your decision.

### S13-3 · Medium · Any teacher can edit or publish shared Content Studio items
Studio actions require staff but not admin. Edits to *published* content apply to every class immediately. That is acceptable with one teacher; with several teachers, one could change rewards that others rely on. Every change is audited.

**Recommendation:** in a multi-teacher rollout, allow only administrators to publish or edit published content. This is shared architecture, so it is not changed here.

### S13-4 · Low · A classmate can temporarily lock someone's sign-in
Eight wrong codes for a crawler name block that name for 10 minutes. This is intended brute-force protection, but it also lets a classmate cause a nuisance lockout.

**Recommendation:** keep the per-name limit, show teachers recent lockouts on Student Management, and let teachers clear one. Deferred.

### S13-5 · Low · Supabase Data API grants (fixed for 060; verify on hosted)
- **How tables are protected:** 001 enables RLS on every table and revokes `anon`/`authenticated` grants and default privileges. 002–004 revoke explicitly. 005, 006 and 050 rely on RLS with no policies plus the default-privilege revoke.
- **Rehearsal result:** on a simulated Supabase role setup, every table had RLS and zero Data API grants (MIGRATION_REHEARSAL.md).
- **Fix:** 060 now also revokes explicitly.
- **Hosted check:** Supabase can define default privileges under other grantor roles, so after any hosted migration run the read-only check in MIGRATION_REHEARSAL.md §4.

### S13-6 · Low · No Content-Security-Policy
`next.config.ts` sets `nosniff`, `Referrer-Policy`, `Permissions-Policy` and `X-Frame-Options: SAMEORIGIN`, but no CSP. React escapes output, and Studio and Showcase strip markup and allowlist links, so the risk is low.

**Recommendation:** add a report-only CSP first, then enforce it after testing on physical iPads.

### S13-7 · Low · `/api/health` shows migration names
This is useful for release checks and contains no secrets or counts of people. Accepted. If you prefer, limit it to `ok`/`database` on production after launch.

### S13-8 · Info · Reconciliation on teacher page views
The teacher layout calls the season `reconcile()` for the teacher's grades on each request. This is the existing in-app automation (no external scheduler). It is idempotent and locked per season/grade. It is noted because it means a GET request can write (floor releases). See AUTOMATION_PLAN.md.

### S13-9 · Info · Rate-limit IP source
`clientIp()` trusts the first `x-forwarded-for` value. On Vercel the platform sets this header. On a self-hosted proxy, configure the proxy to overwrite it.

## Areas reviewed with no new findings

| Area | What was checked | Evidence |
|---|---|---|
| Authentication / sessions | Random 256-bit tokens stored as SHA-256; `httpOnly` + `SameSite` + `Secure` in production; 12 h expiry; inactive users rejected at lookup; deactivation deletes sessions | `src/lib/auth.ts`; `tests/student-management.test.ts` |
| Admin gate / demo auth | `ADMIN_PASSCODE` binding, demo only for `is_demo` accounts while demo mode is on, `DEMO_PASSCODE` constant-time and checked after the rate limit; no bypass reintroduced | `src/lib/access-policy.ts`, `tests/stability.test.ts` |
| Teacher / admin authorization | All 97 exported server actions (including the 4 sign-in actions) scanned: each calls a scope assertion directly or through its library (`assertClassroom`, `assertStudents`, `helpOwner`, recognition/CFU/broadcast scope helpers) or is admin-only. New Sprint 13 actions are covered by isolation tests | `tests/security.test.ts`, `roster-import`, `student-management`, `quarter-setup` tests |
| Cross-classroom isolation | Roster import never reveals another teacher's student (status `outside`, no name); directory, transfer, deactivate and history are scoped | `tests/roster-import.test.ts` (teacher isolation) |
| Shared-device privacy | H.A.L.L. storage scoped per crawler and season; orientation warns to sign out; sign-in codes shown once and never stored or replayed; receipts contain no codes | `tests/hall-privacy.test.ts`, `tests/roster-import.test.ts` |
| Projector data | `/display` and `/display/checkpoint` require staff and show crawler tags only; the checkpoint projector view is anonymous boards | `src/app/display/page.tsx`, `src/app/api/checkpoint/route.ts` |
| Leaderboards / Hall privacy | Gamer tags only, opt-out respected, grade and school boards need opt-in per class | `tests/leaderboards.test.ts`, `tests/hall-of-legends.test.ts` |
| Showcase links | https on allowlisted hosts only; nothing is public without teacher approval | `tests/showcase.test.ts` |
| Award corrections | Scoped, audited, revocations keep the record | `tests/weekly-awards.test.ts` |
| XP idempotency | `request_id` unique on `xp_events`; imports and roster commits replay receipts | `tests/engine.test.ts`, `tests/weekly-xp.test.ts`, `tests/roster-import.test.ts` |
| Data export authorization | Weekly XP receipts filtered by teacher; roster template is staff-only fictional data; roster receipts staff-scoped | `src/lib/xp-import/server.ts`, `src/app/teacher/roster-import/template/route.ts` |
| RLS / grants | RLS on every table; 0 Data API grants after fresh install and upgrade | `tests/security.test.ts`, MIGRATION_REHEARSAL.md |
| Server-side validation | Imports: size and row caps, a zip-bomb guard (`maxOutputLength`), no formula evaluation; IDs, grades, periods, e-mails and Canvas IDs validated server-side; wizard input normalized server-side | `src/lib/intake/*` |
| External AI | Content Studio AI drafting sends only a content type and theme, never student data; it stays off without an API key | `src/lib/studio/ai.ts` |

## New Sprint 13 surfaces: design choices that limit risk
- **Matching:** students are matched only by the stable `student_code`. Same-name or conflicting-contact rows are flagged *ambiguous* and skipped unless a teacher decides; nothing is merged automatically.
- **Commits:** need explicit approval, a stored preview whose plan hash still matches (stale previews are refused), and a request id, so retries return the original receipt.
- **Gamer tags:** chosen from fixed word lists (no free text), once, only during orientation. This prevents offensive names and impersonating a classmate. There are no classroom join codes.
- **Quarter activation:** administrator only, with a typed phrase, an unchanged preview hash and a request id. It reuses the existing season rules and never deletes.
- **Deactivation:** keeps every record. Bulk deactivation needs `DEACTIVATE <n>`. There is no delete in the app.

## Convergence H · account security hardening (branch `feature/convergence`)

All changes are additive (migration `070_account_security.sql` adds three columns to `app_users`). **No existing account, code, password or session is invalidated by deploying them.** Tests: `tests/account-security.test.ts` plus the existing `tests/security.test.ts`.

| Area | What changed | Where |
|---|---|---|
| Student access codes | New and reset codes must be 6–10 digits and not a simple pattern (`111111`, `123456`, `654321`). Generated codes use `crypto.randomInt`. Sign-in still accepts existing 4–5 digit codes. A successful sign-in with one sets `short_code_seen_at`. | `src/lib/secrets.ts`, `src/lib/security/accounts.ts`, `src/app/actions/teacher.ts` |
| Safe replacement | **Sign-in Security** (`/teacher/security`) lists students seen using a short code. The teacher picks students, generates new random 6-digit codes, and gets a printable list shown **once**. Only hashes are stored, and the audit log holds student IDs, never codes. Replacing a code signs out that student's sessions and clears their lockout. | same |
| Lockout management | The per-name lockout (8 tries / 10 min) is shown per class. A teacher can clear a lockout for their own students only, with a reason that is written to the audit log. The per-device/IP limit is never cleared. | same |
| Teacher account recovery | Administrator only. The administrator enters the reason and how identity was confirmed (audited). The teacher gets a one-time 16-character temporary password; sessions are revoked and `must_change_password` is set. The teacher is redirected to `/account` until they choose a ≥12-character password; changing it signs out other sessions. Admins cannot reset their own account here (ADMIN_PASSCODE protections are unchanged). | `recoverTeacher`, `changeOwnPassword`, `src/app/account/` |
| Content Studio ownership | Teachers create drafts, edit or delete **their own** drafts, and submit them for review. Approving, publishing, retiring and restoring shared content (including achievement rewards) and editing anything not owned by the teacher now require an administrator. Library content has no teacher owner. All transitions are still audited. **Workflow change:** with one teacher, sign in as the administrator to approve and publish. | `src/lib/studio/permissions.ts`, `src/app/actions/studio.ts` |
| Content-Security-Policy | `Content-Security-Policy-Report-Only` is sent on every page: `default-src 'self'`, no external hosts, `object-src 'none'`, `frame-ancestors 'self'`. Browsers only log violations; nothing is blocked. Inline scripts and styles are allowed in the report-only policy because Next.js uses them; moving to nonces is the step before enforcing. | `next.config.ts` |
| Authorization of new surfaces | Grading, Gemini export/import, Canvas export, reports and history all check staff role plus classroom/student scope (`assertClassroom` / `assertStudents`). Tests cover stranger teachers and students for each one. | `tests/grading.test.ts`, `gemini`, `canvas`, `reports` |
| Shared devices | Report downloads are `Cache-Control: no-store`. Codes and temporary passwords are shown once and never stored in the browser. The existing shared-device sign-out and privacy screen is unchanged. | |

### Production and demonstration separation
- **Production** (`dungeon-404.vercel.app`): `DEMO_MODE` off, `ADMIN_PASSCODE` set, its own database, `AUTO_MIGRATE=false`. Demo accounts cannot sign in there (`passwordLoginAllowed`), and roster imports create non-demo accounts.
- **Demonstration / development**: a separate Vercel environment (preview or a dedicated dev subdomain) with `DEMO_MODE=true`, `DEMO_PASSCODE` set, and a **separate** database that holds only fictional data. It must never point at the production `DATABASE_URL`. `scripts/db.ts` already refuses the OASIS project.
- None of these settings were changed in this work. Changing production environment variables needs your approval (RELEASE_DOMAINS.md).

### District approvals to document before real students
1. The district's data-privacy agreement or approval for hosting student names and Bell Work responses with Vercel and Supabase (the region and the processors).
2. Approval to use Google Gemini through the district's Workspace for Education account. Only the exported XLSX is shared: pseudonymous S-numbers, no names, no codes. Confirm Gemini's district data terms (no training on student data) before the first real export.
3. Canvas: confirm that downloading and re-uploading gradebook CSVs by hand is allowed (no API integration is used).
4. Parent reports: confirm the district's rules for sending Bell Work responses home (format, and email or print).
5. Content filtering: ask IT to allow the production domain (and the dev subdomain, if used). Do not bypass filtering.
6. Record each approval's date, approver and scope in LAUNCH_READINESS.md.

### Remaining recommendations
- Enforce CSP after a clean console on physical iPads and Chromebooks; replace `'unsafe-inline'` with nonces first.
- District SSO (deferred) would replace access codes entirely.
- Teachers' own passwords have a minimum length but no breach check (an offline list was not added, to avoid new dependencies).

## Sprint 16 · launch candidate (`feature/launch-candidate`)

### Hosted read-only verification (14 Dec 2026)
Run through the Supabase connector with `SELECT` statements and the security advisor only; nothing was written.
- Migrations 001–004; Postgres 17.12; 77 accounts, **all demo** (admin and teacher are `demo.*`; 75 generated student names); 3 classrooms.
- RLS on every public table, 0 policies, **0 grants to `anon`/`authenticated`**. The advisor reports only INFO "RLS enabled, no policy" (39 tables), which is the intended design: the app connects server-side as the owner and the Data API stays closed.
- Vercel environment variables were listed by name and scope only; no value was decrypted.

### S16-1 · Shared database for Production and Previews
`DATABASE_URL` exists once for Production and once for Preview, created at the same moment, so they very probably hold the same value. With fictional data this is fine, and it lets the preview show the hosted demo. With real students it would let any preview build of any branch read and write their records. **Before real students:** a separate database used only by Production, with Previews kept on the demo database (runbook §9). Changing production environment variables needs approval; nothing was changed.

### S16-2 · Public repository
`gh api` reports the repository as public. A scan for connection strings with passwords, API keys, JWTs and passcode values found none. The hosted project reference and the runbook are visible, which is not a credential. Making the repository private is free and recommended before real use.

### S16-3 · Stale grades (fixed)
Previously a weekly grade approved before a student's revision stayed "approved" and could be exported to Canvas or printed in a family report. Now:
- the ledger marks the week stale and refuses re-approval until the revised days are re-approved;
- Canvas export reports `needs re-approval` and leaves the cell unchanged;
- reports print "Being re-reviewed by the teacher";
- Gemini bulk approval skips responses revised after export.

Tests: `tests/friday-grading.test.ts`, plus the browser run `scripts/friday-e2e.cjs`.

### S16-4 · Multilingual PDFs (fixed)
The PDF writer embeds bundled OFL Noto font subsets with a ToUnicode map, so text is preserved and stays searchable and copyable. Only fonts shipped in `assets/fonts/` are parsed, never user-supplied fonts. Unsupported characters are shown as `[U+XXXX]` with a visible note, never silently replaced. Tests: `tests/pdf-unicode.test.ts`.

### Unchanged by this sprint
Authentication, passcodes, demo restrictions, `AUTO_MIGRATE=false`, the inactive external scheduler, production environment variables and deployment protection.
