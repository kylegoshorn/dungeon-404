# Launch readiness: Dungeon 404

This is the checklist to finish before real students use Dungeon 404. Last updated in Sprint 13 (`feature/crawler-intake`).

**Production has not changed.** `main` and production are as they were. Nothing from Sprints 5–13 is merged, and the hosted database still has migrations 001–004 only.

## Status key

| Status | Meaning |
|---|---|
| **Implemented** | The code exists and its unit tests pass. |
| **Locally verified** | Exercised end to end on a local production build against local Postgres, with fictional data only. |
| **Hosted verified** | Checked on a Vercel deployment or the hosted Dungeon 404 database (read-only). |
| **Awaiting integration** | Depends on work in another branch, such as the Intelligent Classroom (ChatGPT Work) or earlier unmerged sprints. |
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
| Family reports policy | **Awaiting approval** | Reports exist (Bell Work Reports). Confirm with the district how Bell Work responses may be sent home (print, PDF, email). |
| Leaderboards and the Hall of Legends show gamer tags only | Implemented · Locally verified | Public surfaces are off by default. Real names appear only on teacher pages. |
| Student privacy settings | Implemented | Students can hide themselves from boards (Sprint 12). |
| Data retention and deletion policy | **Awaiting approval** | The app deactivates students; it never deletes them. Decide with the district how long records are kept after a student leaves, and who erases them on request. No erase tool exists yet; it would be a database task. |
| Privacy notice for families | **Awaiting approval** | Not written. The district usually provides the wording. |

### 2. Authentication and accounts

| Item | Status | Notes / what is left |
|---|---|---|
| Production authentication | Implemented · Hosted verified (Sprint 3) | Teachers sign in with a password, and the admin also needs `ADMIN_PASSCODE`. Signed-out visitors get 401 or are redirected (checked on hosted previews). |
| Demo restrictions | Implemented · Hosted verified | One-click demo cards require `DEMO_MODE=true` **and** `DEMO_PASSCODE`. Demo accounts cannot sign in with a password on a deployed site. |
| **Demo mode must be off for real students** | **Awaiting approval** | Student accounts made by the roster import or by *Create student* are flagged `is_demo` when the site runs with `DEMO_MODE=true`. On such a site, those students can only enter through the demo cards, and their sign-in codes are refused. This is deliberate (security finding S13-1). For a real launch, use a deployment with `DEMO_MODE` unset or `false`, so students sign in with their gamer tag and code. **Do not change the production environment variables without the teacher's approval.** |
| Student sign-in codes | Implemented · Locally verified | 6-digit codes are shown once on the printable cards and stored only as a hash. New and reset codes must be 6–10 digits and not a simple pattern. |
| Replacing legacy 4-digit codes | Implemented · Locally verified (needs migration 070) | Old codes keep working. *Sign-in Security* lists students seen using a short code; generate new 6-digit codes in bulk and print them once. |
| Lockout management | Implemented · Locally verified | *Sign-in Security* shows lockouts per class; teachers clear them with a reason (audited). |
| Teacher account recovery | Implemented · Locally verified | Administrator-only, audited, one-time temporary password, forced change at `/account`. |
| Content Studio permissions (S13-3) | Implemented · Locally verified | Teachers own their drafts; an administrator approves, publishes and retires shared content and rewards. **With one teacher, sign in as the administrator to publish.** |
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
| Lesson templates, schedules and rubrics from the Intelligent Classroom | **Awaiting integration** | The wizard has a marked integration point. It does nothing until ChatGPT Work's branch is merged and its interface is known. |
| Scheduled weekly awards | Design only | Documented in AUTOMATION_PLAN.md. No second scheduler was built, and the external scheduler stays inactive. |

### 5. Database

| Item | Status | Notes / what is left |
|---|---|---|
| Migration review | Locally verified · **Awaiting approval** | 005, 006, 050 and 060 have been rehearsed on local Postgres 16: fresh install, upgrade from the hosted state, repeat run, failure rollback and concurrent runs all pass (docs/MIGRATION_REHEARSAL.md). **Not applied to hosted.** |
| Migration order with the Intelligent Classroom | **Awaiting integration** | Work's migrations use 007–049 and sort before 050/060. Rehearse again with both sets of files before release. |
| `AUTO_MIGRATE` | Implemented | Stays `false`. Migrations run only from the teacher's own terminal (`npm run db:migrate`), and `scripts/db.ts` refuses the OASIS project. |
| Backup and restore | **Awaiting approval** · Not started on hosted | Before any hosted migration, confirm a recent Supabase backup or take a `pg_dump`, then do a test restore into a scratch database. The procedure is in MIGRATION_REHEARSAL.md §4. No restore has been tested on hosted. |
| Database security (RLS and Data API) | Implemented · Locally verified · Hosted verified for 001–004 | Every table has RLS enabled, and the `anon`/`authenticated` grants are revoked (060 revokes its own explicitly). After you apply 005–060, run the two verification queries in MIGRATION_REHEARSAL.md §4, step 5. |
| Security audit, Sprints 1–13 | Implemented | docs/SECURITY_AUDIT.md: 0 Critical, 1 High (fixed), 2 Medium (awaiting decisions), 4 Low, 2 Info. |
| Content-Security-Policy (S13-6) | Not started | Low priority. Add it after the art and embed sources are final. |

### 6. Devices and classroom testing

| Item | Status | Notes / what is left |
|---|---|---|
| Teacher desktop | Locally verified (Playwright, 1440×900) | Roster import, student management and the wizard: no horizontal overflow and no console errors. |
| iPad | Locally verified (Playwright iPad emulation) · **Not started on hardware** | Test on a real classroom iPad: Safari, the home-screen shortcut, the on-screen keyboard during sign-in, and the shared-device sign-out. |
| Projector / classroom display | Not started for Sprint 13 | The display belongs to the Intelligent Classroom (Work) and was not touched. Check readability from the back of the room after the merge. |
| Printable sign-in cards | Locally verified (print emulation) | Do a test print on the classroom printer and check that codes are readable and cards cut cleanly. |
| Reduced motion, quiet mode and the skip button in orientation | Implemented · Locally verified | |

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
| Vercel preview for Sprint 13 | See HANDOFF.md | A separate preview from `feature/crawler-intake`. It runs against the hosted database (001–004), so the new pages show "migration 060 required". |
| Merge order | **Awaiting approval** · **Awaiting integration** | Sprints 5–13 and the Work branches must be merged in the order in PARALLEL_INTEGRATION.md. Do not merge unfinished Work branches. |
| Production deploy | **Awaiting approval** | Not done. Merging into `main` deploys to production. |
| Production rollback | Implemented (process) · **Awaiting approval** | Roll back the **app** with Vercel *Instant Rollback* to the previous production deployment (recorded in HANDOFF.md). The migrations only add tables, so the old app keeps working on the newer schema, and the database does not need rolling back. Restore a backup only if data was damaged. |

## Before the first real class: the short list
1. District approval for student data (§1).
2. Decisions on S13-2 (code length) and S13-3 (Content Studio roles).
3. A real deployment with `DEMO_MODE` off, and real teacher accounts.
4. A backup, then hosted migrations 005, 006, 050 and 060 (rehearsed together with any Work migrations), then the security verification queries.
5. Real quarter dates and holidays through the wizard. Leave automation paused until you have reviewed it.
6. Test on a real iPad and the projector, and do a printer test of the sign-in cards.
7. Teacher training and the first-day run sheet.
