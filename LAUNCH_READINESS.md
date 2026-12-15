# Launch readiness: Dungeon 404

This is the checklist to finish before real students use Dungeon 404. Last updated in the **final launch safety review** (`feature/final-launch-readiness`, 15 Dec 2026), which adds: the backup helper, the student-deletion procedure, the capacity update with actual account usage, and final acceptance §19. Companion documents: `CLASSROOM_ACCEPTANCE_TEST.md` (school-day device checks), `docs/HOSTED_UPGRADE_RUNBOOK.md` (database upgrade), `docs/IT_TECHNICAL_SUMMARY.md` (district review), `docs/DEMO_SCENARIO.md` (hosted demonstration).

**Production has not changed.** `main` and production (`bfc6ff4`) are as they were. Staging is `096ced2` (Sprint 19, fast-forwarded with approval on 15 Dec 2026).

**Hosting is $0 recurring.** Dungeon 404 is not owned or funded by the district: the teacher runs it on free tiers (Vercel Hobby, Supabase Free) and pays nothing. The district is comfortable with it being used the same way as OASIS. The free-tier limits, the capacity estimates and the production-database plan are in `docs/FREE_TIER_CAPACITY.md`, `docs/PRODUCTION_DATABASE_PLAN.md` and `docs/BACKUP_AND_RECOVERY.md`. Nothing from Sprints 5–19 is merged.

**Hosted database: Phase 1 complete (Sprint 17 schema).** The teacher ran `scripts/activate.sh phase1 prepare` and `phase1 migrate` on 15 Dec 2026. The teacher reported:
- backup and restore verified;
- 9 approved migrations applied;
- 13 recorded, 29 new tables, RLS on;
- 0 Data API grants;
- 75/75 enrollment backfill;
- existing records and sign-ins unchanged;
- a repeat run applies nothing;
- `AUTO_MIGRATE` unchanged; no content sync.

**Read-only verification by Claude, 15 Dec 2026** (one read-only transaction plus the Supabase security advisor):
- `schema_migrations` lists exactly 001–010, 050, 060, 070 (13 files);
- 68 public tables, every one with RLS on;
- 0 `anon`/`authenticated` table grants;
- 75 students, 75 with enrollment history, 77 accounts (2 staff), 3 classrooms;
- no curriculum, pacing or Mission Timer tables yet (Phase 2 not applied);
- Bell Work sessions, responses, published lessons and week grades all 0;
- advisor shows only the expected "RLS enabled, no policy" notice.

**Phase 2 (011 + 012) is ready but not applied.** The revised helper rehearses Phase 2 over a fictional classroom with:
- a published lesson and Bell Work;
- on-time, late and revised answers;
- attendance;
- approved daily and weekly grades;
- XP and enrollment history.

It passes **26/26 on PostgreSQL 17** from a fresh clone of `feature/classroom-readiness` (ACTIVATION.md). Phase 2 waits for the teacher's approval.

**Launch target: January 5, 2027**, subject to:
- the acceptance test passing;
- confirmation of the applicable district student-data approvals.

The district has said it is comfortable with Dungeon 404. **IT allow-listing of the two addresses is still pending:**
- `https://dungeon-404.vercel.app`
- `https://dungeon-404-staging.vercel.app`

General district support is not treated as approval of each student-data workflow (rosters, Gemini, family reports, retention). Those rows stay **Awaiting approval** below until confirmed individually.

**Sprint 18 (`feature/curriculum-engine`, on staging at `576a381`).**
- What it adds: the quarterly curriculum engine and the Mission Timer, with two new additive migrations (011, 012) that are **not applied** anywhere hosted.
- Before using it with real classes:
  1. ✅ Real `Computer_Science_Pacing_Guide_Final.xlsx` verified locally: 43/38/40, 121 numbered, 44 days, 0 warnings. Re-upload it once the migrations are active.
  2. Configure 6th-grade bell times.
  3. Approve and run the separate 011/012 activation (the Sprint 17 upgrade is done): `bash scripts/activate.sh phase2 prepare`, then `phase2 migrate` ([ACTIVATION.md](ACTIVATION.md)).
  4. Complete the new acceptance checks 16.1–16.8.

## Status key

| Status | Meaning |
|---|---|
| **Implemented** | The code exists and its unit tests pass. |
| **Locally verified** | Exercised end to end on a local production build against local Postgres, with fictional data only. |
| **Hosted verified** | Checked on a Vercel deployment or the hosted Dungeon 404 database (read-only). |
| **Awaiting integration** | Depends on work in another branch. (Since the Convergence, the Intelligent Classroom and Sprints 5–13 are in one branch; no row is waiting on another branch now.) |
| **Awaiting approval** | Needs a decision or an action from the teacher or the district. Claude has not done it and will not do it alone. |

A row can carry more than one status. "Not started" means no one has done it yet.

## Checklist

### 1. District and privacy

| Item | Status | Notes / what is left |
|---|---|---|
| District approval to store student data | **Awaiting approval** | Dungeon 404 would store each student's name, grade, class period and, if supplied, a district student ID, a school email and a guardian contact. Get written approval from the district (data-privacy agreement / app vetting) **before you import a real roster.** Until then, use only fictional students. |
| Approval of the data processors | **Awaiting approval** | The processors are Vercel (hosting) and Supabase (database). Both must be on the district's approved list, or the district must accept them. |
| Data minimization | Implemented · Locally verified | The roster import needs only first name, last name, grade and period. ID, email and guardian contact are optional. Guardian contacts go in their own table (`student_contacts`), visible only to teachers in that classroom. |
| No student data sent to AI providers | Implemented | No feature calls an AI provider. H.A.L.L. lines are fixed, original text. The Gemini workflow is manual: the teacher uploads a pseudonymous workbook (S-numbers, no names) to the district's approved Gemini. |
| District approval of the Gemini grading workflow | **Awaiting approval** | Confirm Gemini under the district's Workspace for Education terms (no training on student data) before the first real export (docs/SECURITY_AUDIT.md, Convergence H). |
| Family reports policy | **Awaiting approval** | Reports exist (Bell Work Reports): preview, print, PDF, CSV, zip. PDFs now keep English, Spanish, Traditional and Simplified Chinese, accents, math symbols and code (Sprint 16, bundled Noto fonts). Confirm with the district how they may be sent home (print, PDF, email). |
| Leaderboards and the Hall of Legends show gamer tags only | Implemented · Locally verified | Public surfaces are off by default. Real names appear only on teacher pages. |
| Student privacy settings | Implemented | Students can hide themselves from boards (Sprint 12). |
| Data retention and deletion policy | Implemented (procedure) · Locally verified (fictional data) · **Awaiting approval** | The app deactivates students in normal use. District-required deletions use the administrator-only procedure in `docs/STUDENT_DATA_RETENTION.md`: verified backup, preview, typed confirmation, deletion, ledger, and a block on re-import and on restore. The district must approve the retention values in §6 of that document. No hosted record has been deleted. |
| Privacy notice for families | **Awaiting approval** | Not written. The district usually provides the wording. |
| Technical summary for IT | Implemented (document) · **Awaiting approval** | `docs/IT_TECHNICAL_SUMMARY.md` lists ten district decisions: Vercel, Supabase, student sign-in, Gemini, Canvas, family reports, retention/deletion, demo vs real-student isolation, allow-listing and the family notice. |
| Demo vs real-student database isolation | **Awaiting approval** · plan written | The current Supabase project stays the demo database. A separate production database that previews cannot reach: see `docs/PRODUCTION_DATABASE_PLAN.md` (options, ownership, environment separation, seeding, backups, retention, rollback, open cost and ownership questions). Nothing created. |
| Source code visibility | **Awaiting decision** | The repository is still **public** (no secrets or student data in it). Making it private was approved only if free and compatible. Not done, because on a free Vercel account private-repository deployments are expected to be blocked for commits not authored by the account owner, and Claude's commits use a separate author. That would stop staging and preview builds. Vercel's documentation could not be reached from this environment to confirm. Options are in HANDOFF (Sprint 17). |

### 2. Authentication and accounts

| Item | Status | Notes / what is left |
|---|---|---|
| Production authentication | Implemented · Hosted verified (Sprint 3) | Teachers sign in with a password, and the admin also needs `ADMIN_PASSCODE`. Signed-out visitors get 401 or are redirected (checked on hosted previews). |
| Demo restrictions | Implemented · Hosted verified | One-click demo cards require `DEMO_MODE=true` **and** `DEMO_PASSCODE`. Demo accounts cannot sign in with a password on a deployed site. |
| **Demo mode must be off for real students** | **Awaiting approval** | Student accounts made by the roster import or by *Create student* are flagged `is_demo` when the site runs with `DEMO_MODE=true`. On such a site, those students can only enter through the demo cards, and their sign-in codes are refused. This is deliberate (security finding S13-1). For a real launch, use a deployment with `DEMO_MODE` unset or `false`, so students sign in with their gamer tag and code. **Do not change the production environment variables without the teacher's approval.** |
| Student sign-in codes | Implemented · Locally verified | 6-digit codes are shown once on the printable cards and stored only as a hash. New and reset codes must be 6–10 digits and not a simple pattern. |
| Replacing legacy 4-digit codes | Implemented · Locally verified · on hosted: **Awaiting approval** (migration 070) | Old codes keep working. *Sign-in Security* lists students seen using a short code; generate new 6-digit codes in bulk and print them once. |
| Lockout management | Implemented · Locally verified | *Sign-in Security* shows lockouts per class; teachers clear them with a reason (audited). |
| Teacher account recovery | Implemented · Locally verified | Administrator-only, audited, one-time temporary password, forced change at `/account`. |
| Content Studio permissions (S13-3) | Implemented · Locally verified (Convergence H) | Teachers own their drafts; an administrator approves, publishes and retires shared content and rewards. **With one teacher, sign in as the administrator to publish.** |
| Teacher accounts | Not started | Create real teacher accounts for the classrooms and remove or retire the demo teachers once the real ones exist. |
| Account setup for students | Implemented · Locally verified | Roster import → printable sign-in cards → first sign-in → orientation (`/crawler/welcome`), where the student confirms their class and picks a generated gamer tag once. Students cannot type another student's name or join a class by code. |

### 3. Rosters

| Item | Status | Notes / what is left |
|---|---|---|
| Roster import (CSV / XLSX) with a dry-run preview | Implemented · Locally verified | See Teacher ▸ *Roster Import*. Nothing is written until you approve. Imports are idempotent: replaying one returns the same receipt. |
| Matching rules | Implemented · Locally verified | Students are matched by district ID or school email, **never by name alone**. Name-only look-alikes become "Needs decision" and are never merged automatically. |
| Roster preparation | **Awaiting approval** | Export from the student information system with the template's columns. Check the grade and period columns. Do the first real import only after district approval (§1). |
| Removing students missing from the file | Implemented · Locally verified | Off by default. If you turn it on, those students are **deactivated**, never deleted, and you can restore them. |
| Teacher student management | Implemented · Locally verified | Search and filter, transfer with history, deactivate and restore, replay orientation, review returning students. Code resets are on each student's page. Bulk deactivation requires typing `DEACTIVATE <n>`. |

### 4. Calendar and quarter setup

| Item | Status | Notes / what is left |
|---|---|---|
| Quarterly Setup Wizard | Implemented · Locally verified | Admin only. Nine steps, with a preview and a typed `START <NAME>` confirmation. It reuses Season Control, does **not** reset the current quarter, and does not delete collections or records. |
| Calendar setup | Implemented · Locally verified | The wizard writes one season calendar per selected grade, **paused** by default. Set the real start date, end date and holidays for the quarter before activating it. |
| Calendar on hosted | Available (migration 005 applied in Phase 1) | Set the real quarter in the wizard; calendars stay paused until reviewed. |
| Carryover and reset policy | **Awaiting approval** | No new carryover or reset rules were invented. The existing season rules (Sprint 9) apply. Decide whether returning students keep their cosmetics and titles; the wizard only reports what will happen. |
| Lesson templates, schedules and Bell Work from the Intelligent Classroom | Implemented · Locally verified (Convergence) | Integrated: Lesson Library, *Publish display + Bell Work*, attendance, grading. On hosted: needs migrations 007–010. |
| Scheduled weekly awards | Design only | Documented in AUTOMATION_PLAN.md. No second scheduler was built, and the external scheduler stays inactive. |

### 5. Database

| Item | Status | Notes / what is left |
|---|---|---|
| Migration review | Locally verified · **Hosted applied (Phase 1, 15 Dec 2026)** · Hosted verified (read-only) | 005–070 applied by the teacher with `activate.sh phase1`. Phase 2 (011, 012) rehearsed 26/26 on PG17 with real-looking classroom history; **awaiting approval**. |
| Migration order with the Intelligent Classroom | Locally verified | 007–010 sort before 050/060/070 and were rehearsed together. |
| `AUTO_MIGRATE` | Implemented | Stays `false`. Migrations run only from the teacher's own terminal (`npm run db:migrate`), and `scripts/db.ts` refuses the OASIS project. |
| Backup and restore | Locally verified · **Hosted verified by the teacher (Phase 1)** | `activate.sh` takes a `pg_dump`, restores it into local Postgres 17 and compares a content fingerprint before every phase. For routine backups use the new `scripts/d404-backup.sh`. It stops on any error and compares every table's contents. Its work files stay inside the encrypted image, and its throwaway database has no network port. Fictional-data rehearsal 42/42. |
| Free-tier capacity | Estimated · measured locally · **Watch Active CPU** | Actual account usage (last 30 days, all projects): 63K invocations, 1 h 12 m Active CPU, 80K CDN requests, 3.09 GB function storage, 564 MB transfer. Dungeon 404 typical projection: about 0.56M invocations and about 2.5–3 h Active CPU. Combined, about 3.7–4.2 h of the 4 h Active CPU limit. Levers without removing features are in `docs/FREE_TIER_CAPACITY.md` §0 and §4. |
| Database security (RLS and Data API) | Implemented · Locally verified · **Hosted verified for 001–070** | RLS on all 68 tables, no `anon`/`authenticated` grants, advisor shows only "RLS enabled, no policy" (read-only check, 15 Dec 2026). |
| Security audit, Sprints 1–16 | Implemented | docs/SECURITY_AUDIT.md: 0 Critical, 1 High (fixed), 2 Medium (addressed in Convergence H), 4 Low, 2 Info, plus Sprint 16 notes. |
| Content-Security-Policy (S13-6) | Implemented (report-only) | Enforce after it has been watched on real iPads. |

### 6. Devices and classroom testing

All physical-device checks are in **`CLASSROOM_ACCEPTANCE_TEST.md`** (marked 📱). None of them can be done in this environment.

| Item | Status | Notes / what is left |
|---|---|---|
| Teacher desktop | Locally verified (Playwright, 1440×900) | Friday grading workflow, all 11 steps (docs/launch-candidate/FRIDAY_E2E_RESULTS.md) |
| iPad / Safari | Locally verified (Chromium iPad emulation) · **Not started on hardware** | Acceptance test §3, §5–7 |
| Chromebook | **Not started** | Acceptance test §4 |
| Projector / classroom display | **Not started on hardware** | Acceptance test §8–9 |
| Printer (sign-in cards, family reports) | Locally verified (PDF text extraction) · **Not started on hardware** | Acceptance test §11 |
| Wi-Fi interruption, deadline accuracy | **Not started on hardware** | Acceptance test §6–7 |
| Reduced motion, quiet mode and the skip button in orientation | Implemented · Locally verified | |
| Pages before the hosted migrations | Locally verified | Every admin/teacher/student page crawled against a 001–004 database: "Unavailable · migration … requires approval", no crashes (tests/legacy_schema_browser.py) |

### 7. People and the first day

| Item | Status | Notes / what is left |
|---|---|---|
| First-day onboarding | Implemented · Locally verified | Hand out the cards. Students sign in, confirm their class, choose a gamer tag, learn how XP, keycards, achievements and objectives work, and find their activities. It takes about 3–5 minutes and can be skipped and resumed. |
| First-day run sheet | Not started | Suggested plan: a projector walkthrough with a demo crawler, cards handed out face down, a code reset for anyone stuck, and a check of the "orientation pending" chips in Student Management at the end. |
| Teacher training | Not started | Cover: Roster Import (preview → decisions → approve → print), Student Management, the Quarterly Setup Wizard, and how to reset a code on a student's page. A screen-recorded walkthrough is suggested. |
| Support contact and escalation | Not started | Decide who to call when sign-in fails on the first day. |

### 8. Release and rollback

| Item | Status | Notes / what is left |
|---|---|---|
| Launch-candidate preview | See HANDOFF.md | `feature/launch-candidate`. It runs against the hosted database (001–004), so newer pages show "Unavailable · migration … requires approval". |
| Stable testing address | Implemented · Hosted verified | `https://dungeon-404-staging.vercel.app` → branch `staging` (demo database, `DEMO_MODE=true`, `noindex`). Still to check: whether school devices see a Vercel login, and the IT allow-list. |
| Merge order | **Awaiting approval** | Everything is in one line now: `feature/convergence` → `feature/launch-candidate`. Merge only that, after the hosted migrations and the acceptance test, with approval. |
| Production deploy | **Awaiting approval** | Not done. Merging into `main` deploys to production. |
| Production rollback | Implemented (process) · **Awaiting approval** | Roll back the **app** with Vercel *Instant Rollback* to the previous production deployment (recorded in HANDOFF.md). The migrations only add tables, so the old app keeps working on the newer schema, and the database does not need rolling back. Restore a backup only if data was damaged. |


## Final classroom launch checklist (target Monday, January 5, 2027)

🤖 = done by automated tests or by Claude (locally or read-only hosted). 📱 = needs the teacher at school on real devices or accounts. ✅ done · ☐ open.

| # | Item | Who | Status |
|---|---|---|---|
| 1 | Database Phase 1 (Sprint 17 schema) applied, backup and restore verified | Teacher 📱 | ✅ 15 Dec 2026 (verified read-only by Claude) |
| 2 | Database Phase 2 (011, 012) approved, then `activate.sh phase2 prepare` and `phase2 migrate` | Teacher 📱 | ☐ helper ready: 26/26 rehearsal on PG17 🤖 |
| 3 | IT allow-listing of `dungeon-404.vercel.app` and `dungeon-404-staging.vercel.app` | District IT | ☐ pending |
| 4 | Staging opens in a private window on a school device, through the district filter, with no Vercel login prompt | Teacher 📱 | ☐ |
| 5 | Physical iPad + Safari: student sign-in, Bell Work, CFU, orientation (acceptance §3, §17.10) | Teacher 📱 | ☐ (iPad emulation passes 🤖) |
| 6 | Chromebook (acceptance §4) | Teacher 📱 | ☐ |
| 7 | Teacher computer: Today's Classroom, seating chart, grading (acceptance §2, §17) | Teacher 📱 | ☐ (desktop browser tests pass 🤖) |
| 8 | Projector readability from the back row, all classroom phases (acceptance §9, §17.7) | Teacher 📱 | ☐ (1920×1080 screenshots, no overflow, no private data 🤖) |
| 9 | Printer: sign-in cards and a family report (acceptance §11) | Teacher 📱 | ☐ (PDF text verified 🤖) |
| 10 | Bell Work timing against the classroom clock: opens 15 min before, due 3 min after, late until the end (acceptance §6) | Teacher 📱 | ☐ (rules tested for standard, Wednesday, delay, DST 🤖) |
| 11 | 6th-grade bell times entered by the teacher (none are invented) | Teacher | ☐ |
| 12 | Shared-device sign-out (acceptance §5) | Teacher 📱 | ☐ (automated 🤖) |
| 13 | Excel downloads open on the school computer (acceptance §10) | Teacher 📱 | ☐ |
| 14 | Canvas CSV imported into a **test** Canvas course | Teacher 📱 | ☐ |
| 15 | Parent PDF checked (languages, layout) | Teacher 📱 | ☐ (Unicode PDF tests 🤖) |
| 16 | Hosted acceptance §18 (fictional day and week), after its separate approval | Teacher + Claude | ☐ approval request in acceptance §18C |
| 17 | Production database: approve Option A + C (docs/PRODUCTION_DATABASE_PLAN.md). Remove `DATABASE_URL` from Preview, rotate the database password, then `npm run prod:convert` after a verified encrypted backup | Teacher | ☐ tools rehearsed 35/35 on PG17 🤖; the conversion refuses until Phase 2 is applied |
| 17a | Ask Vercel Support in writing whether teacher-funded classroom use fits Hobby ("non-commercial personal use") | Teacher | ☐ free alternatives are in the plan §2 |
| 17b | Backup helper set up on the Mac; first `bash scripts/d404-backup.sh backup pre-release` ends with BACKUP VERIFIED (docs/BACKUP_AND_RECOVERY.md; acceptance §19C) | Teacher | ☐ (rehearsal 42/42 🤖) |
| 17c | Friday usage check on Vercel and Supabase, **Active CPU first** (docs/FREE_TIER_CAPACITY.md §4; acceptance §19B) | Teacher | ☐ |
| 17d | Historical previews cannot reach the database after the password reset (acceptance §19E) | Teacher 📱 | ☐ after #17 |
| 17e | Character appearance on real iPads (acceptance §19A, §19F) | Teacher 📱 | ☐ (browser tests 22/22 🤖) |
| 17f | District approves the retention values (docs/STUDENT_DATA_RETENTION.md §6) | District | ☐ deletion procedure ready 🤖 |
| 18 | District student-data approval for the workflows actually used (rosters, Gemini, family reports, retention) | District | ☐ |
| 19 | Real rosters exported; sign-in cards printed | Teacher | ☐ after #17 and #18 |
| 20 | Quarterly curriculum import (real workbook) into production; plans created per class | Teacher | ☐ (real file verified locally 🤖) |
| 21 | Production release approval: the commit, environment variables (`DEMO_MODE` off), and the merge into `main` | Teacher | ☐ |

Automated evidence (HANDOFF.md):
- 213/213 tests (final launch review);
- backup and deletion rehearsal 42/42 on PG17 (fictional data);
- TypeScript clean;
- production build;
- PG17 activation rehearsal 26/26;
- PG17 production rehearsal 35/35 (backup, restore, conversion, empty init, seeding guards);
- desktop and iPad-emulation browser runs of Today's Classroom, the seating chart and the projector.

## Before the first real class: the short list
1. ✅ Phase 1 applied (15 Dec 2026). Approve and run Phase 2 (011 + 012 only) with `scripts/activate.sh` (ACTIVATION.md).
1a. Then, with its own separate approval, Phase 3 (013 identity minimization + 014 East Time) with `scripts/activate.sh phase3 …` (docs/ACTIVATION_PHASE3.md). Required before production conversion, which refuses while a migration is pending.
2. Run the hosted demonstration (`docs/DEMO_SCENARIO.md`) and the school-day acceptance test (`CLASSROOM_ACCEPTANCE_TEST.md`) with fictional accounts.
3. District decisions 1–10 in `docs/IT_TECHNICAL_SUMMARY.md`, including the IT allow-list request (docs/RELEASE_DOMAINS.md).
4. The production database per docs/PRODUCTION_DATABASE_PLAN.md (Option A conversion, previews without a database, credentials rotated, `DEMO_MODE` off, real staff accounts). Real data is never committed. The repository stays public for code only.
5. Real quarter dates and holidays through the wizard. Leave automation paused until you have reviewed it. East Time teams and their instructional days/holidays are set by hand each quarter (rollover stays manual by decision).
5a. East Time email: district approval of the Apps Script mailer and the approved domain before turning it on (docs/EAST_TIME.md). Until then it stays off; Simulate only.
6. Teacher training and the first-day run sheet.
