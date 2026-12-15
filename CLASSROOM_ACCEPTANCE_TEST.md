# Classroom acceptance test

A printable checklist for testing Dungeon 404 at school **before any real student uses it**. Use fictional demo accounts only. Plan for one class period: about 45 minutes with two adults, or a planning period alone.

**Legend:**
- 📱 = needs a **physical device** or room equipment. It can't be checked in an emulator, and none of these were checked by automated tests.
- 🖥 = automated tests already pass for this. Spot-check it once anyway.
- ☐ = write ✔, ✘ or n/a, plus a short note.

| | Detail |
|---|---|
| Date / room | |
| Tester(s) | |
| Address tested | `https://dungeon-404.vercel.app` or the approved testing address (docs/RELEASE_DOMAINS.md) |
| Release | commit shown in HANDOFF.md |
| Database state | `/api/health` → migrations listed: 001–004 only ☐ · all 13 (Phase 1, hosted since 15 Dec 2026) ☐ · all 15 (Phase 2: + 011, 012) ☐ |

If only 001–004 are listed, the Bell Work, grading and report checks show "Unavailable · migration … requires approval". Record them as **n/a (pending migration)**, not as failures.

## 1. Network and filter (do this first) 📱
| # | Check | Result |
|---|---|---|
| 1.1 | The address opens on the **student Wi-Fi** (not the staff network) on an iPad and a Chromebook. | ☐ |
| 1.2 | No filter warning or block page. Images, fonts and sounds load (no broken pictures). | ☐ |
| 1.3 | Preview links (`…-git-…vercel.app`) are expected to be blocked. **Don't** try to get around the filter. | ☐ |

## 2. Teacher desktop 📱
| # | Check | Result |
|---|---|---|
| 2.1 | Sign in as the teacher (demo). The Command Center loads in under 5 s. | ☐ |
| 2.2 | The navigation opens every group; no page shows an error. | ☐ |
| 2.3 | Browser zoom at 125% and 150%: still usable, no sideways scrolling. 🖥 (1440×900 checked) | ☐ |

## 3. Student iPad, Safari 📱
Use a real classroom iPad in Safari. The automated runs used Chromium with an iPad-sized screen, not Safari.

| # | Check | Result |
|---|---|---|
| 3.1 | Sign in with a printed fictional card (gamer tag + code). The on-screen keyboard doesn't cover the button. | ☐ |
| 3.2 | Orientation: confirm class, choose a gamer tag, skip, then resume later. | ☐ |
| 3.3 | Answer Bell Work, then revise it. The teacher's live view updates within ~10 s. | ☐ |
| 3.4 | Rotate portrait and landscape: nothing is cut off. | ☐ |
| 3.5 | "Add to Home Screen" icon opens the sign-in page (optional). | ☐ |
| 3.6 | Sound only plays after a tap. Quiet mode silences H.A.L.L. | ☐ |

## 4. Chromebook 📱
| # | Check | Result |
|---|---|---|
| 4.1 | Student sign-in, dashboard, inventory, leaderboards. | ☐ |
| 4.2 | Bell Work answer with a long paragraph (paste in ~300 words): saved in full. | ☐ |
| 4.3 | Keyboard only (Tab / Enter): you can reach and submit the Bell Work form. | ☐ |

## 5. Shared-device sign-out 📱
| # | Check | Result |
|---|---|---|
| 5.1 | Student A signs out. Student B picks up the **same** iPad: the sign-in screen shows, with no trace of A's name, gamer tag or answers. | ☐ |
| 5.2 | Press the Back button after signing out: no private page reappears. | ☐ |
| 5.3 | Leave a student signed in and close Safari. Reopen it and note whether it is still signed in, and whether that is acceptable for your room. | ☐ |

## 6. Bell Work deadline accuracy 📱
| # | Check | Result |
|---|---|---|
| 6.1 | Publish Bell Work with a deadline 3 minutes from now. The student timer matches the wall clock within a few seconds. | ☐ |
| 6.2 | Submit 30 s **before** the deadline: shows **on time**. | ☐ |
| 6.3 | Submit **after** the deadline: shows **late** (or closed, per your policy). No answer is lost. | ☐ |
| 6.4 | An iPad whose clock is set wrong (5 min fast) still gets the server's deadline. | ☐ |

## 7. Wi-Fi interruption and reconnection 📱
| # | Check | Result |
|---|---|---|
| 7.1 | Type an answer, turn on airplane mode, press Submit: a clear error appears, and the typed text is **still in the box**. | ☐ |
| 7.2 | Turn Wi-Fi back on and submit again: saved once (not twice). | ☐ |
| 7.3 | Drop the teacher laptop off Wi-Fi for 1 min during the live view: it recovers without signing out. | ☐ |

## 8. CFU participation (Live Checkpoint) 📱
| # | Check | Result |
|---|---|---|
| 8.1 | The teacher starts a checkpoint; 3+ devices join; the participation count matches. | ☐ |
| 8.2 | The projector view (`/display/checkpoint`) shows **no student names**. | ☐ |
| 8.3 | Answers arrive within ~5 s on school Wi-Fi with a full class connected. | ☐ |

## 9. Projector 📱
| # | Check | Result |
|---|---|---|
| 9.1 | `/display` and `/display/lesson` on the projector are readable from the **back row** (see also §17.7). | ☐ |
| 9.2 | Colors are distinguishable on the projector (status chips, rarity colors). | ☐ |
| 9.3 | No private data on screen (no grades, codes or real names). | ☐ |

## 10. Downloads (Excel / CSV / PDF) 📱 + 🖥
| # | Check | Result |
|---|---|---|
| 10.1 | The Gemini workbook (.xlsx) opens in **Excel** and **Google Sheets**. It contains S-numbers only, no names. 🖥 | ☐ |
| 10.2 | The Canvas CSV opens in Excel with no garbled accents. Import it into a **Canvas sandbox/test course only**, never a live course, before trusting it. 🖥 | ☐ |
| 10.3 | A roster import template downloads and reopens without changes. | ☐ |
| 10.4 | Downloads save on the school laptop (no blocked-download prompt). | ☐ |

## 11. Printing 📱
| # | Check | Result |
|---|---|---|
| 11.1 | Printable sign-in cards on the classroom printer: codes readable, cards cut cleanly, nothing on the page edges. | ☐ |
| 11.2 | One family report PDF printed: Spanish accents and Chinese characters print correctly (use the fictional sample). 🖥 (PDF text verified) | ☐ |
| 11.3 | A combined report prints each student on separate pages. | ☐ |

## 12. Family (parent) reports 📱 + 🖥
| # | Check | Result |
|---|---|---|
| 12.1 | A single-student PDF shows only that student. There is no private teacher guidance. 🖥 | ☐ |
| 12.2 | A response revised after the weekly approval shows "Being re-reviewed by the teacher", not an old grade. 🖥 | ☐ |
| 12.3 | Characters the bundled fonts don't cover (for example Arabic or Hindi) print as `[U+…]` codes, with a note at the top, never as `?`. Decide whether that is acceptable for your families. 🖥 | ☐ |
| 12.4 | Distribution follows the district rule (print / PDF / email). See docs/IT_TECHNICAL_SUMMARY.md. | ☐ |

## 13. Quiet mode and accessibility
| # | Check | Result |
|---|---|---|
| 13.1 | Teacher quiet mode: no H.A.L.L. sound on any student device in the class. 📱 | ☐ |
| 13.2 | Student reduced motion: animations stop. 🖥 | ☐ |
| 13.3 | Subtitles show for every H.A.L.L. line. | ☐ |

## 14. Student account recovery
| # | Check | Result |
|---|---|---|
| 14.1 | A student forgets their code. The teacher resets it on the student's page, and the new card prints. The old code no longer works. | ☐ |
| 14.2 | Eight wrong codes within 10 minutes lock the account. The teacher clears the lockout with a reason, and it appears in Audit History. | ☐ |
| 14.3 | A student can't open teacher pages (they are sent back to `/crawler`). 🖥 | ☐ |

## 16. Curriculum engine and Mission Timer (Sprint 18; needs migrations 011 + 012)
| # | Check | Result |
|---|---|---|
| 16.1 | Upload the real pacing workbook. The preview counts match the workbook: 6th 43 numbered, 7th 38, 8th 40, 121 in total; 44 instructional days. Write down any warnings. 🖥 (verified locally on the real file: 0 warnings) | ☐ |
| 16.2 | Re-upload the same file. The preview shows all rows unchanged and 0 new. 🖥 | ☐ |
| 16.3 | 7th grade, Feb 12: **LGI Room** is shown in large type on Today, the Command Center, the projector and the student iPad. 📱 | ☐ |
| 16.4 | Publish Display + Bell Work. The projector question matches the question on a student iPad. Teacher notes do not appear anywhere students can see. 📱 | ☐ |
| 16.5 | 6th grade, a Typing.com day: the display is published with no Bell Work, and no student shows as missing. 🖥 | ☐ |
| 16.6 | Postpone a lesson in one class. Another class of the same grade is unchanged. 🖥 | ☐ |
| 16.7 | Mission Timer: start 3 min on the teacher laptop, then refresh. The projector shows the same time (±1 s) in full screen and is readable from the back row. 📱 | ☐ |
| 16.8 | Mission Timer chime: it plays on the projector speakers only when it is enabled and quiet mode is off. In quiet mode it is silent. 📱 | ☐ |

## 17. Today's Classroom, seating chart and projector (Sprint 19; full use needs 011 + 012)
| # | Check | Result |
|---|---|---|
| 17.1 | Open `/teacher`. **Today's Classroom** shows the period you last used. Switch period; open Seating, then come back. The same period is still selected. 🖥 | ☐ |
| 17.2 | *Preview display* → *Publish Display + Bell Work to <class>*. The confirmation names the class and the on-time deadline in school time. 🖥 | ☐ |
| 17.3 | While 3 iPads submit, the Bell Work panel counts rise within 20 s (submitted / awaiting / late / absent). 📱 | ☐ |
| 17.4 | Classroom phase buttons: Before class → Bell Work → Instruction → Independent work → CFU → Project work → Cleanup. The projector follows within about 5 s each time; the Bell Work deadline and the Mission Timer do not change. 📱 | ☐ |
| 17.5 | *Mark complete…* shows which later dates move before you confirm. 🖥 | ☐ |
| 17.6 | Seating chart ▸ *Seat action: student tools* ▸ tap a student: award XP, set attendance, record help. On the 4th counted help, the private deduction shows 1 point; *Record exempt help* adds none; *Undo last help* reverts. Canvas and XP are not changed by help. 🖥 | ☐ |
| 17.7 | Projector from the **back row**: the Bell Work question, the countdown, the title, the objective and the location are readable. Try A+ / A− and full screen. 📱 | ☐ |
| 17.8 | Projector never shows names, grades, attendance, notes or accommodations, in any phase. 🖥 + 📱 | ☐ |
| 17.9 | 6th grade (Typing.com) shows "Typing.com" as the opening and no Bell Work countdown. 🖥 | ☐ |
| 17.10 | iPad (teacher): Today's Classroom fits the screen with no sideways scrolling, and the buttons are easy to tap. 📱 | ☐ |

## 18. Hosted acceptance plan (after **both** activation phases; fictional data only)

Run on `https://dungeon-404-staging.vercel.app` (demo database) with the demo teacher and fictional crawlers only. **None of these steps has been run on the hosted database.** Each row says whether it only reads (R) or creates or changes fictional records (M). The M rows need the separate approval below.

### 18A. One fictional classroom day (8th Grade · Period 1, plus one 6th-grade class)
| # | Step | R/M | Records touched |
|---|---|---|---|
| A1 | Upload the real pacing workbook; review; apply | M | curriculum_imports, curriculum_items, curriculum_quarters |
| A2 | Create a pacing plan for each of the 3 classes | M | pacing_plans, pacing_entries |
| A3 | Re-upload a revised copy (one added 6th-grade makeup day); reconcile into **one** 6th-grade class only | M | curriculum_items, pacing_entries (planned rows only), audit_log |
| A4 | Today's Classroom: preview → publish display + Bell Work (8th); publish display only (6th) | M | classroom_lessons, bell_sessions, bell_roster |
| A5 | Three demo crawlers submit on time, one late, one revises | M | bell_responses, bell_response_revisions |
| A6 | Attendance from the seating chart (absent, late arrival) | M | bell_attendance, audit_log |
| A7 | Phase changes through Cleanup; projector checked at each | M | audit_log only |
| A8 | Mission Timer start / pause / reset | M | mission_timers |
| A9 | Start a CFU; two crawlers answer; close it | M | live_questions, live_responses, xp (if awarded) |
| A10 | Project help: 4 requests for one crawler (one exempt), one undo | M | project_help |
| A11 | Award XP (+5 and −2) and undo one; a keycard unlock if reached | M | xp_events, inventory, loot_boxes |
| A12 | Mark the lesson complete | M | pacing_entries |
| A13 | Student orientation on a fresh demo crawler; shared-device sign-out | M | students (orientation flags), sessions |
| A14 | Teacher resets one crawler's sign-in code (account recovery) | M | students (code hash), audit_log |
| A15 | Cross-classroom authorization: teacher of class A tries a class-B URL; a crawler opens another crawler's page | R | none (expect refusal) |
| A16 | `/api/health`, projector privacy scan, Supabase advisor | R | none |

### 18B. One fictional instructional week
| # | Step | R/M | Records touched |
|---|---|---|---|
| B1 | Repeat A4–A12 on four more days, including one Wednesday and one two-hour-delay override | M | as A4–A12, classroom_schedules |
| B2 | Postpone one lesson in one class; insert a flex day; confirm the other class is unchanged | M | pacing_entries |
| B3 | Approve daily grades for each day; approve the week | M | bell_evaluations, bell_week_grades, grading_batches |
| B4 | Gemini workflow: export the Excel workbook; import the returned CSV (fictional) | M | grading_batches, bell_suggestions |
| B5 | Canvas CSV export; import it into a **test** Canvas course | M (Dungeon 404: canvas_exports) | canvas_exports; Canvas test course only |
| B6 | Parent PDF and ZIP reports for two crawlers; open them | R (downloads) | none |
| B7 | Achievements: award one teacher-confirmed achievement; confirm the 6 Bell Work achievements are still unpublished at 0 XP | M | achievements_earned |
| B8 | Weekly XP import (CSV) on a fictional file | M | weekly_xp_import_* , xp_events |
| B9 | End of week: dashboard pace for each class; reconciliation shows no pending proposals | R | none |

### 18C. Approval request (separate; not yet granted)

> I approve running the **M** steps of CLASSROOM_ACCEPTANCE_TEST.md §18A and §18B on the Dungeon 404 **demo** database (`jlcadmjgqupqjjjfajma`), through the staging site, with the demo teacher and fictional crawlers only. These steps add and change fictional records only. No migrations, no environment-variable changes, no production deployment. Before starting, take a verified backup with `bash scripts/d404-backup.sh backup pre-release` (docs/BACKUP_AND_RECOVERY.md) so the demo data can be restored.
>
> Signed / date: __________________

The R steps may be run at any time.

## 19. Final launch acceptance (final launch review, 15 Dec 2026)

Complete these after Phase 2. Most rows can be done on the **demo** database through staging with fictional crawlers. Rows marked ⛔ need the approval named in the row, and are never done just for practice. No step here uses real student information.

### 19A. Character appearance: boy/girl selection and changes 📱
| # | Check | Result |
|---|---|---|
| 19A.1 | A fresh fictional crawler's orientation offers **Boy** and **Girl** portraits with equal prominence. Neither is preselected. Choose one: the dashboard portrait matches. | ☐ |
| 19A.2 | **Character** page: change the appearance. The portrait updates everywhere it appears (dashboard, Character page) without signing out. | ☐ |
| 19A.3 | Another fictional crawler **skips** orientation without choosing: the standard default portrait shows, and the choice can be made later on the Character page. Nothing is inferred from the name. | ☐ |
| 19A.4 | All 30 races and classes can be chosen with either appearance. No option is locked, costs XP or is hidden by the choice. 🖥 (unit tests) | ☐ |
| 19A.5 | The choice never appears on the projector, leaderboards or teacher reports as "gender". The teacher sees it only as a portrait. | ☐ |
| 19A.6 | A combination without premium art shows the fallback portrait, never a broken image. 🖥 | ☐ |
| 19A.7 | Shared iPad: student A chooses Girl and signs out; student B signs in on the same iPad and sees **their own** appearance. | ☐ |

### 19B. Free-tier performance (docs/FREE_TIER_CAPACITY.md) 📱
| # | Check | Result |
|---|---|---|
| 19B.1 | Before launch, write down the Vercel **Usage** numbers (whole account): invocations, **Active CPU**, CDN requests, function storage, data transfer. Use the project filter to note Dungeon 404's share. | ☐ |
| 19B.2 | Run one full class period with demo crawlers on 5+ devices. Afterwards, Active CPU rose by roughly ≤ 1–2 min for that period. Note the number. | ☐ |
| 19B.3 | Student dashboard left open 2 min: about 5 requests/min (Safari ▸ Develop ▸ Network, or the Vercel logs). Hidden tab or locked iPad: none. | ☐ |
| 19B.4 | Projector: lesson display refreshes about every 8 s. The Mission Timer stays accurate to the second. | ☐ |
| 19B.5 | After week 1 of real use, Active CPU is under 1 h for the whole account. Otherwise apply the CPU levers (FREE_TIER_CAPACITY.md §4) **the same day**. | ☐ |
| 19B.6 | Old preview deployments you no longer need are deleted (all projects), and function storage is noted afterwards. | ☐ |

### 19C. Backup and recovery (docs/BACKUP_AND_RECOVERY.md) 📱 + 🖥
| # | Check | Result |
|---|---|---|
| 19C.1 | One-time setup done: encrypted image (`diskutil info` says Encrypted: Yes), `.passphrase` with `chmod 600`, both secrets in the password manager, FileVault on. | ☐ |
| 19C.2 | `bash scripts/d404-backup.sh backup pre-release` on the **demo** database ends with **BACKUP VERIFIED**. The image then holds only `.dump.enc`, `.sha256`, `.fp` and `.verified.json`, with no `.work-*` folder and no `.dump`. | ☐ |
| 19C.3 | `bash scripts/d404-backup.sh list` shows it. `verify <file>` re-verifies it. | ☐ |
| 19C.4 | The helper refuses when the image is not mounted. Eject the image and try: it prints `STOP: … not mounted`. | ☐ |
| 19C.5 | Fictional-data rehearsal passed: `scripts/rehearse-backup.sh` 42/42. It covers content change, damage, wrong passphrase, restore error, production isolation and no network port. 🖥 | ☐ |
| 19C.6 | Student deletion **preview** on the demo database (read-only) lists a demo crawler and the confirmation phrase. ⛔ Do **not** run `delete` on hosted data without a district request. | ☐ |
| 19C.7 | The district has confirmed the retention values (STUDENT_DATA_RETENTION.md §6), or the gap is recorded under "Accepted limitations". | ☐ |

### 19D. Production initialization and conversion (docs/PRODUCTION_DATABASE_PLAN.md) ⛔ separate approval
| # | Check | Result |
|---|---|---|
| 19D.1 | Phase 2 complete: `/api/health` lists 15 migrations. `npm run prod:check` runs (read-only). | ☐ |
| 19D.2 | `npm run prod:plan` (read-only) lists the demo rows that conversion would remove. Nothing changes. | ☐ |
| 19D.3 | ⛔ With the conversion approval: verified `pre-release` backup → Preview variables removed → password reset → `prod:convert` → production variables → redeploy (§5 steps 1–9). | ☐ |
| 19D.4 | Post-checks §9 all pass: 0 demo accounts; 0 students; RLS on every table; 0 Data API grants; 0 published Bell Work achievements; staff must change their passwords. | ☐ |
| 19D.5 | Sign in as the production teacher: you are sent to change your password, and no demo cards are shown. | ☐ |
| 19D.6 | First production backup verified (`weekly`). | ☐ |

### 19E. Historical preview database isolation ⛔ (after 19D.3)
| # | Check | Result |
|---|---|---|
| 19E.1 | Vercel ▸ Environment Variables: no `DATABASE_URL`, `DEMO_PASSCODE` or `ADMIN_PASSCODE` in **Preview** scope. | ☐ |
| 19E.2 | Open an **old** preview deployment from before the password reset, for example the character-customization preview. Its `/api/health` reports the database as unavailable, and signing in fails. That proves the old build's stored credentials are dead. | ☐ |
| 19E.3 | Open the current staging/preview URL: "Database not connected", and `/api/health` says `not configured`. | ☐ |
| 19E.4 | Optional, free: delete preview deployments you no longer need (also lowers function storage). | ☐ |
| 19E.5 | Production `/api/health`: connected, 15 migrations. | ☐ |

### 19F. Physical iPad testing 📱 (real classroom iPads, Safari, student Wi-Fi)
| # | Check | Result |
|---|---|---|
| 19F.1 | §1 and §3 completed on at least **two** classroom iPads, one older model. | ☐ |
| 19F.2 | Orientation including 19A.1 with the on-screen keyboard: nothing is covered, and the portrait choice is easy to tap. | ☐ |
| 19F.3 | Bell Work answer, then lock the iPad for 2 minutes and unlock it: the page refreshes, and no answer is lost. | ☐ |
| 19F.4 | Live Checkpoint appears on the iPad within about 5 s when the class is in "Check for understanding", and within 15 s otherwise. | ☐ |
| 19F.5 | Painted portraits and art load on the student Wi-Fi through the filter. Sound plays only after a tap. | ☐ |
| 19F.6 | Shared-device sign-out (§5) on the iPads used by different periods. | ☐ |
| 19F.7 | Teacher iPad: Today's Classroom and the seating chart are usable (§17.10). | ☐ |

## 20. Weekly Gemini CSV, local Canvas mapping, minimized names (fictional data only)
| # | Check | ✓ |
|---|---|---|
| 20.1 | Gemini CSV for 7th grade, two periods, one week: header is exactly the nine columns; one row per student per day; a revised answer shows only the latest text and time. | ☐ |
| 20.2 | Timestamps match the times shown in the app (Indianapolis time), including a week that crosses a daylight-saving change. | ☐ |
| 20.3 | An answer with a comma, quotes, an emoji and a line break opens correctly in a plain-text editor; Gemini reads it. | ☐ |
| 20.4 | A make-up turned in before its make-up deadline is On Time; after it, Late. Missing and excused days have no row. | ☐ |
| 20.5 | Choosing 6th grade explains that Typing.com is graded outside Dungeon 404. | ☐ |
| 20.6 | Two fictional students "Ana R." in the same period: the download is blocked and names them. | ☐ |
| 20.7 | Canvas mapping with a fictional Canvas gradebook: the page works with the Wi-Fi turned off after it loads (no network use); suggestions only for unique names; mapping JSON saves and reloads. | ☐ |
| 20.8 | Pasted Gemini table → approve grades (a 10, an 8.5 and an EX) → downloaded CSV has the five Canvas columns, the exact *Bell Work Week X (id)* header, the Points Possible row of 10, and only approved students; Canvas accepts the import in a sandbox course. | ☐ |
| 20.9 | After 013: roster template is `first_name,last_initial,grade,period,dungeon_id`; a file with a `last_name` or `email` column is refused; Add student accepts "Ana R." only. | ☐ |

## 21. East Time Team Portal (needs migration 014; fictional data only)
| # | Check | ✓ |
|---|---|---|
| 21.1 | Create a team, add four fictional core teachers on the approved domain, assign them to the four subjects. A non-school address is refused. | ☐ |
| 21.2 | Create an East Time-only student: they sign in on the main page and see the form immediately (no character creation). | ☐ |
| 21.3 | Add a Computer Science student: the crawler bar shows **East Time**, the form shows **Computer Science**. | ☐ |
| 21.4 | On an iPad: fill the form, Review, Edit, Review, Submit. Reload: "submitted … It is final"; a second submission is impossible. | ☐ |
| 21.5 | Add today as a holiday: the form says there is no East Time today. After the deadline the form is closed. | ☐ |
| 21.6 | Create a core teacher account: first sign-in forces a password change; the portal shows only their team; `/teacher` sends them back to the portal; another team's link shows "not assigned". | ☐ |
| 21.7 | Portal: change the date, search, filter by subject and progress, open a report, open "previous reports". The self-reported notice is visible. | ☐ |
| 21.8 | Disable the account: the teacher is signed out and cannot sign in; Reset issues a new temporary password. | ☐ |
| 21.9 | Simulate the notification: four recipients, counts and the link, no student names or answers. | ☐ |
| 21.10 | Signed out, open the emailed link: sign-in, then the team's report for that date. | ☐ |
| 21.11 | (After district approval only) Apps Script run: status *sent*; a second run sends nothing; a forced failure shows *failed* and Retry works. | ☐ |
| 21.12 | XP, level and inventory of a dual-enrolled student are unchanged after submitting. | ☐ |

## 15. Sign-off
| | |
|---|---|
| Failures to fix before launch | |
| Accepted limitations | |
| Teacher signature / date | |
| IT contact / date | |

Automated evidence: `docs/launch-candidate/FRIDAY_E2E_RESULTS.md`, `docs/convergence/E2E_RESULTS.md` and the test suite (HANDOFF.md).
