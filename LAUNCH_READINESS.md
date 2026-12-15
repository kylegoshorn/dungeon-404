# Launch readiness: Dungeon 404

This is the checklist to finish before real students use Dungeon 404. Last updated in Sprint 17, Activation (`feature/launch-candidate` / `staging`). Companion documents: `CLASSROOM_ACCEPTANCE_TEST.md` (school-day device checks), `docs/HOSTED_UPGRADE_RUNBOOK.md` (database upgrade), `docs/IT_TECHNICAL_SUMMARY.md` (district review), `docs/DEMO_SCENARIO.md` (hosted demonstration).

**Production has not changed.** `main` and production are as they were. Nothing from Sprints 5–16 is merged, and the hosted database still has migrations 001–004 only (re-verified read-only on 14 Dec 2026: 77 fictional demo accounts, 0 real).

**Sprint 18 (`feature/curriculum-engine`, preview only; not on staging).**
- What it adds: the quarterly curriculum engine and the Mission Timer, with two new additive migrations (011, 012) that are **not applied** anywhere hosted.
- Before using it with real classes:
  1. ✅ Real `Computer_Science_Pacing_Guide_Final.xlsx` verified locally: 43/38/40, 121 numbered, 44 days, 0 warnings. Re-upload it once the migrations are active.
  2. Configure 6th-grade bell times.
  3. Approve and run the separate 011/012 activation **after** the Sprint 17 upgrade: `bash scripts/activate.sh phase2 prepare`, then `phase2 migrate` ([ACTIVATION.md](ACTIVATION.md)).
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
| Data retention and deletion policy | **Awaiting approval** | The app deactivates students; it never deletes them. Decide with the district how long records are kept after a student leaves, and who erases them on request. No erase tool exists yet; it would be a database task. |
| Privacy notice for families | **Awaiting approval** | Not written. The district usually provides the wording. |
| Technical summary for IT | Implemented (document) · **Awaiting approval** | `docs/IT_TECHNICAL_SUMMARY.md` lists ten district decisions: Vercel, Supabase, student sign-in, Gemini, Canvas, family reports, retention/deletion, demo vs real-student isolation, allow-listing and the family notice. |
| Demo vs real-student database isolation | **Awaiting approval** | Today Production and every Preview most likely share the one demo database (same creation time of the variables; values not read). Real students need a separate, district-approved database used only by Production (runbook §9). |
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
| Calendar on hosted | Awaiting approval | Needs migration 005 on hosted (§5). Without it, the wizard still starts the season but skips the calendars. |
| Carryover and reset policy | **Awaiting approval** | No new carryover or reset rules were invented. The existing season rules (Sprint 9) apply. Decide whether returning students keep their cosmetics and titles; the wizard only reports what will happen. |
| Lesson templates, schedules and Bell Work from the Intelligent Classroom | Implemented · Locally verified (Convergence) | Integrated: Lesson Library, *Publish display + Bell Work*, attendance, grading. On hosted: needs migrations 007–010. |
| Scheduled weekly awards | Design only | Documented in AUTOMATION_PLAN.md. No second scheduler was built, and the external scheduler stays inactive. |

### 5. Database

| Item | Status | Notes / what is left |
|---|---|---|
| Migration review | Locally verified · Hosted verified (read-only) · **Approved (conditional)** | Teacher approved 005–070 for the demo project, subject to a verified backup and restore. Waiting for the teacher to run `scripts/hosted-upgrade.sh prepare` (backup, local restore, fingerprint match, rehearsal) and then `migrate`. |
| Migration order with the Intelligent Classroom | Locally verified | 007–010 sort before 050/060/070 and were rehearsed together. |
| `AUTO_MIGRATE` | Implemented | Stays `false`. Migrations run only from the teacher's own terminal (`npm run db:migrate`), and `scripts/db.ts` refuses the OASIS project. |
| Backup and restore | Locally verified · **Awaiting approval** on hosted | Runbook §4–5: `pg_dump` 17+ from the teacher's computer through the Session pooler, restore into a local Postgres 17, compare counts and checksums. The Free plan's automatic backups are not downloadable; no paid plan needed. |
| Database security (RLS and Data API) | Implemented · Locally verified · Hosted verified for 001–004 | RLS on every table, no `anon`/`authenticated` grants (re-checked 14 Dec 2026; Supabase advisor shows INFO-level "RLS enabled, no policy" only, which is intended). After the upgrade run `db/ops/hosted-postcheck.sql`. |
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

## Before the first real class: the short list
1. Approve and apply the hosted migrations, following `docs/HOSTED_UPGRADE_RUNBOOK.md` (backup → restore check → migrate → post-check).
2. Run the hosted demonstration (`docs/DEMO_SCENARIO.md`) and the school-day acceptance test (`CLASSROOM_ACCEPTANCE_TEST.md`) with fictional accounts.
3. District decisions 1–10 in `docs/IT_TECHNICAL_SUMMARY.md`, including the IT allow-list request (docs/RELEASE_DOMAINS.md).
4. A separate real-student database and deployment with `DEMO_MODE` off; real teacher accounts; the repository made private.
5. Real quarter dates and holidays through the wizard. Leave automation paused until you have reviewed it.
6. Teacher training and the first-day run sheet.
