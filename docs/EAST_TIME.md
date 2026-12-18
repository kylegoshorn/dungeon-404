# East Time Team Portal

Status (15 Dec 2026, `feature/east-time`): **built and tested on fictional data. Needs migration 014 (not applied anywhere hosted). Live email is off.**

A daily self-report form for East Time (study hall), a read-only portal for each academic team's four core teachers, and one short notification email per team per instructional day. It is deliberately simple: **no** attendance, Bell Work, Typing.com, XP, levels, characters, loot, achievements, grades, CFUs, seating, timers, check-ins, PDFs or analytics.

## Who sees what
| Person | Signs in at | Can |
|---|---|---|
| Mr. Goshorn (teacher/admin) | Staff login → **East Time Teams** (Grading & reports menu) | Create teams; add core teachers (name + school email) and assign Math / ELA / Science / Social Studies **at the team level**; create, reset, disable and enable each core teacher's account; add Computer Science students or create East Time-only students; remove students (past reports are kept); set instructional weekdays, holidays/cancelled days, report deadline, email time and copy-to-me; see today's submitted/missing list; simulate, send and retry notifications; mail settings. |
| Core team teacher (`team_teacher`) | `/east-time/login` (or Staff login) | **Read only**, and only the teams they are assigned to: date picker (history), counts, search, subject/progress filters, full responses with server timestamps, previous reports for one student. Every staff page, API and other team redirects or returns 403/404. Individual account, temporary password that must be changed at first sign-in. |
| East Time-only student | Main page → Crawler login, using the **sign-in name** + access code Mr. Goshorn gives them | Lands directly on today's form. No classroom, character or game record exists for them. |
| Student in CS and East Time | Normal crawler login | An **East Time** button in the crawler bar; a **Computer Science** button on the form. |

The portal says, on every page: *self-reported, not checked by a teacher; a missing report does not mean the student was absent or did no work.*

## The daily form
Seven questions (subjects multi-select; assignments; accomplishments; progress; needed assistance yes/no; requested and received; remaining work), a **Review** step, then **Submit final report**. One report per student per instructional date (database-unique), server timestamp, no edits afterwards. The form is open only on the team's instructional weekdays, not on listed holidays/cancelled days, and only until the report deadline (Indianapolis time).

## Privacy
Students: internal UUID, first name, last initial, sign-in name, hashed access code, team membership and their reports. No student email, surname, school ID, Canvas or SIS ID. Core teachers: name and school email (staff data, needed to address the notification), limited to the approved school domain. Emails contain **counts and a sign-in link only** — never a student name or answer. The link (`/east-time/portal?team=…&date=…`) carries no token; it requires sign-in and team authorization, and only that exact internal path is accepted as the post-sign-in destination.

Deleting a student account (`app_users`) removes their memberships and reports (cascade). The student-records CLI (`docs/STUDENT_DATA_RETENTION.md`) finds East Time-only accounts by their internal account ID and deletes their reports, memberships, account and sessions after the usual preview, confirmation phrase and verified backup. Removing a student from a team only deactivates them; past reports are kept until deletion. **Quarterly rollover stays manual:** East Time teams are not part of the Quarterly Setup wizard; update rosters by hand each quarter.

## Email: Google Apps Script MailApp (free, district approval required)
Pull model: a **15-minute time-based trigger** in Mr. Goshorn's school Google account checks Dungeon 404, receives due team summaries, sends them with MailApp **from his own account** ("Mr. Goshorn (Dungeon 404 East Time)"), and reports the result back. Dungeon 404 stores no Google credentials, runs no scheduler; the school script checks for due work. No paid service.

Security: every request is signed (HMAC-SHA256 over timestamp + single-use nonce + body) with a connection key generated in Dungeon 404 and kept in the database (`app_secrets`) and in the script's Script properties — no environment variable. Requests older than 5 minutes, replays, wrong signatures or altered bodies are refused. Recipients come only from the team's assigned teachers on the approved domain; nothing in the request can add an address (no open relay). `(team, date)` is unique, so a team gets at most one notification per day.

Statuses: **pending** (queued) → **claimed** (handed to Apps Script) → **sent** (*Gmail accepted the send request — inbox delivery is not confirmed*) or **failed** (MailApp error, e.g. quota). A claim with no result after 30 minutes becomes **uncertain** and is **never retried automatically**: check the Gmail Sent folder, then click *It was sent* or *It was not sent* (which allows Retry). **Retry** exists only for confirmed failures. The script checks `MailApp.getRemainingDailyQuota()` before each send and reports the remaining quota. **Simulate** shows the plain-text counts without sending. Email settings also includes a styled HTML preview using sample data. The script sends the HTML with a plain-text fallback.

Sending is off until **all** of: migration 014 applied; *district authorized* ticked with a note; approved domain set; *Live sending on* (not possible from a demonstration account); the team's *Daily email on*; connection key created and pasted into the script.

### Setup (after district approval)
1. Dungeon 404 → East Time Teams → **Email connection**: enter the school domain, tick the approval box, add a note (who approved, when), save. Click **Create connection key** and copy it (shown once).
2. In your **school** Google account open <https://script.google.com> → New project → name it *Dungeon 404 East Time*. Replace the code with `apps-script/EastTimeMailer.gs` from this repository (also linked in Email settings as `/east-time-mailer.txt`).
3. Project Settings → Script properties: `D404_URL` = your Dungeon 404 address (no trailing slash), `D404_KEY` = the key.
4. Select `installEastTimeTrigger` → **Run** once and accept the permissions (send email as you, connect to an external service). This verifies the signed connection and school account without sending email, then installs a single recurring check. The server respects the team's configured time, weekdays and holidays; Google trigger execution is approximate. Existing installations should replace the script and run this installer again.
5. Back in Dungeon 404 tick **Live sending on**, and on the team tick **Daily email on**.
6. Test: on an instructional day after the email time, select `sendEastTimeNotifications` → Run. The team's row should show *sent*. Manual **Send** and **Retry** in Dungeon 404 queue the email for the next run (approximately every 15 minutes, or click Run).

To stop: untick *Live sending on* (Dungeon 404 then hands nothing over), or delete the trigger in Apps Script. To rotate the key: *Replace connection key* and update `D404_KEY`.

## Migration 014 (`db/migrations/014_east_time.sql`)
Additive: eight new tables (RLS on, no anon access) and a widened `app_users.role` check that adds `team_teacher`. Nothing existing is changed or removed. **Not part of Phase 2** (still exactly 011 + 012) and independent of 013. Apply only with separate approval as **Phase 3** (013 + 014 together): `docs/ACTIVATION_PHASE3.md`. Production conversion refuses while it is pending and, once applied, empties all eight East Time tables, disables mail and rotates the mail key (tested in `tests/production-minimization.test.ts`).

## Tests
`tests/east-time.test.ts` (9 tests): East Time-only accounts and sign-in lookup; dual enrollment; submission, review rules and duplicates; deadlines, weekends, holidays; individual accounts, temporary passwords, read-only enforcement, cross-team refusal, disable/reset; portal day/history/missing/removal; safe post-sign-in destinations and exact email text; simulation with no student data; HMAC/expiry/replay/tampering, one email per team per day, failure → retry, uncertain handling, domain filter; static check for no PDF/XP/grade code and an additive migration. Browser walkthrough (desktop 1366×900 and iPad gen 7 portrait/landscape): set up team → 4 teachers → account → East Time-only student → simulate → student sign-in lands on the form → review → submit → reload shows final → emailed link while signed out → sign-in → forced password change → portal shows the full report; the core teacher is redirected away from `/teacher/*`, and `/api/checkpoint` returns 403.
