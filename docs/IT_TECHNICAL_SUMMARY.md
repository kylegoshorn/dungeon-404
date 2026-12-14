# Dungeon 404: technical summary for school IT

**For:** district IT, data privacy and curriculum reviewers. **From:** the classroom teacher.
**Status:** demonstration only. **No real student data has been entered.** Every account in the hosted database is fictional (verified 14 Dec 2026: 77 demo accounts, 0 real ones).

## What it is
Dungeon 404 is a classroom web app for middle-school computer science (grades 6–8, about 150 students a quarter). It provides daily Bell Work, check-for-understanding questions, attendance notes, weekly grading support, and a game layer (XP, achievements, cosmetic loot, leaderboards by gamer tag). It runs in a browser. Nothing is installed on student devices.

## Architecture
| Part | Service | Where | Notes |
|---|---|---|---|
| Web app (Next.js) | **Vercel** (no paid features in use) | Functions in `iad1` (Washington DC, US) | HTTPS only. One production address: `https://dungeon-404.vercel.app` |
| Database (PostgreSQL 17) | **Supabase**, Free plan | `us-east-1` (US) | The app connects server-side only. The Supabase Data API is closed: row-level security is on for every table, and there are no grants to public API roles |
| Fonts for PDF reports | Bundled in the app (Noto, SIL Open Font License) | — | No font or PDF service is called |
| AI | **None.** The app calls no AI service | — | See "Gemini" below |
| Analytics, ads, trackers | None | — | No third-party scripts |

Source code: a **public** GitHub repository owned by the teacher (no secrets or student data in it; making it private is free and recommended before real use). Paid services: none.

## Data stored
| Data | Required? | Who can see it |
|---|---|---|
| Student first and last name, grade, class period | yes | Teacher and administrator only. Never shown to other students or on the projector |
| Generated gamer tag (e.g. "HyperRaptor15") | yes | Classmates (leaderboards); students can hide themselves |
| District student ID, school email, Canvas ID | optional | Teacher and administrator |
| Guardian contact | optional | Teachers of that class only (separate table) |
| Bell Work answers, revisions, attendance, CFU answers, teacher grades and comments | yes, for those features | Teacher; the student sees their own |
| Sign-in code / password | yes | Stored only as a **scrypt hash**; codes are shown once, on printable cards |
| Audit log of staff actions | automatic | Administrator |

There are no photos, no location, no camera or microphone access (blocked by `Permissions-Policy`), and no free-text messaging between students.

## Authentication
- **Students:** gamer tag + 6–10 digit code from a printed card. Eight wrong tries in 10 minutes lock the account; the teacher clears it with a recorded reason.
- **Teachers:** username + password. **Administrator:** password plus a separate administrator passcode.
- **Sessions:** 12-hour, HttpOnly cookies, Secure, SameSite (Strict for the admin binding). Signing out on a shared iPad clears the session.
- No Google/Microsoft single sign-on yet. It could be added if the district requires it.
- **Demo mode:** one-click demo cards need a passcode kept only in the hosting settings. A real-student deployment must run with demo mode **off** (separate deployment; see "Isolation").

## Decisions needed from the district
| # | Topic | What we need | Current state |
|---|---|---|---|
| 1 | **Vercel hosting** | Approval of Vercel as a processor, or an alternative host | The teacher's own Vercel team. A district may require its own account or a data-processing agreement |
| 2 | **Supabase storage** | Approval of Supabase as the database processor; confirm US region is acceptable | Free plan, US-East. No downloadable automatic backups; the teacher takes manual `pg_dump` backups |
| 3 | **Student authentication** | Accept printed codes, or require district SSO | Printed codes, hashed, with lockout |
| 4 | **Gemini grading** | Confirm the teacher may use the **district's Google Workspace for Education Gemini** (under the district's terms, not a personal account) | The app only produces a workbook with **S-numbers instead of names**. The teacher uploads it to Gemini by hand, and pastes the suggestions back. No grade is published automatically; every grade is approved by the teacher |
| 5 | **Canvas exports** | Confirm a teacher-downloaded CSV, uploaded by the teacher into Canvas, is acceptable | Download only. The app has no Canvas connection or token |
| 6 | **Family reports** | Which channels are allowed (print, PDF, email from district account) | PDFs and CSVs are generated on demand and audited. The app sends no email |
| 7 | **Retention and deletion** | How long records are kept after a student leaves, and who erases them on request | Students are deactivated, never auto-deleted. Erasure is currently a database task done on request. A retention rule can be added once the district sets one |
| 8 | **Demo vs real-student isolation** | Approve a separate database for real students | Today one demo database serves production and test previews. Real students would go in a **separate, district-approved database**, used only by the production deployment; test builds keep the demo database. Nothing will be created until approved (docs/HOSTED_UPGRADE_RUNBOOK.md §9) |
| 9 | **Network allow-listing** | Allow `dungeon-404.vercel.app`; optionally one fixed testing address | docs/RELEASE_DOMAINS.md. We are not asking for `*.vercel.app` and will not bypass the filter |
| 10 | **Family notice** | District wording for families | Not written yet |

## Security summary
- Row-level security on all tables, and no public API grants (checked on hosted). Supabase advisor: informational notices only.
- Security headers: `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`. A Content-Security-Policy runs in report-only mode.
- Role checks on every server action and download. Students get 401/redirect on teacher pages and downloads (automated tests).
- Secrets live in Vercel environment settings only. Database migrations are applied by hand after a backup, never automatically.
- Full audit: `docs/SECURITY_AUDIT.md`. Known limitations: `docs/LIMITATIONS.md`, `LAUNCH_READINESS.md`.

## What happens before any real student is added
1. District approvals 1–10 above.
2. A separate real-student database and deployment, with demo mode off.
3. The classroom acceptance test on real iPads, Chromebooks, the projector and the printer (`CLASSROOM_ACCEPTANCE_TEST.md`).
4. Only then, a roster import, with a preview the teacher approves before anything is written.

Contact: the classroom teacher.
