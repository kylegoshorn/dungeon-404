# Security and privacy audit · Sprints 1–13

Branch `feature/crawler-intake` · December 2026. Scope: the Dungeon 404 application and its migrations, reviewed locally.

**Method.** Code review of every server action, route handler, page guard and migration, plus automated tests. Tests ran against isolated local databases only: embedded PGlite and a throwaway local Postgres 16. All accounts were fictional. No hosted database was read or written, no real student data was used, and no production setting was changed.

## Summary by severity

| ID | Severity | Area | Status |
|---|---|---|---|
| S13-1 | **High** (launch blocker) | Account creation | **Fixed** in this sprint |
| S13-2 | Medium | Student sign-in code strength | Recommendation (needs teacher-workflow decision) |
| S13-3 | Medium | Content Studio is editable by every teacher | Recommendation (shared architecture) |
| S13-4 | Low | Per-name login lockout can be triggered by a classmate | Recommendation |
| S13-5 | Low | Data API grants on Supabase rely on default privileges | **Fixed** for 060; verification query provided for hosted |
| S13-6 | Low | No Content-Security-Policy header | Recommendation |
| S13-7 | Low | `/api/health` lists applied migration names publicly | Accepted (used for release checks); documented |
| S13-8 | Info | Teacher layout runs season reconciliation on page views | Documented in AUTOMATION_PLAN.md |
| S13-9 | Info | Rate limits key on `x-forwarded-for` | Accepted on Vercel (header set by the platform) |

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
