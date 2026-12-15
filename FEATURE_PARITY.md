# OASIS → Dungeon 404 Feature Parity Audit

**Reference reviewed:** `kylegoshorn/theoasis` at `main` commit `14f73e6` ("Log project help directly from students' saved seats").
The review was strictly read-only. Nothing was committed, deployed or changed in OASIS. Its database, environment and authentication were never touched. No real student records were read; every observation comes from source code, migrations and handoff documents.

**Compared against:** Dungeon 404, branch `feature/backend-stability` (art-branch commits plus Assignment 1).

**Status key**

| Mark | Meaning |
|---|---|
| ✅ **Parity** | Dungeon 404 does the same job with equivalent rules. |
| 🟡 **Partial** | The concept exists, but rules, data or workflow differ from OASIS. |
| ❌ **Missing** | Not present in Dungeon 404. |
| ➖ **Not applicable / intentionally different** | By design of the experiment, for example fictional data only or no self-registration. |

---

## Status as of Sprint 19 (`feature/classroom-readiness`)

The summary table below is the original audit (Assignment 2) and is kept as history. Since then:

| Area | Now |
|---|---|
| Curriculum question bank | ✅ Imported (Assignment 3) |
| Student awards / Hall of Fame | ✅ Weekly Awards and Hall of Legends (Sprint 12) |
| Grade-level leaderboards | ✅ Grade and classroom leaderboards (Sprint 12) |
| Student account management | ✅ Roster import, Student Management, orientation (Sprint 13); account security (Convergence H) |
| Class display (Bell Work, today's plan) | ✅ Lesson Library and classroom display (Sprint 11, integrated in the Convergence) |
| Bell Work, attendance, weekly grading, Canvas, family reports | ✅ Beyond OASIS (Convergence; Sprint 16: multilingual PDFs, stale-grade protection) |
| Mission Timer | ✅ Sprint 18 (`feature/curriculum-engine`): presets, custom time, pause/resume/extend/reset, server-stored timing, full-screen projector, H.A.L.L. lines, quiet mode and reduced motion. Needs migration 012 |
| Pacing guide / quarterly curriculum | ✅ Beyond OASIS, Sprint 18: workbook import with review, stable IDs, separate pacing for each class, Publish Display + Bell Work from the plan, quarterly dashboard, Boss alignment preview. Needs migration 011. See CURRICULUM_WORKFLOW.md |

| Daily teacher workspace | ✅ Sprint 19: **Today's Classroom** at `/teacher`. One screen for the remembered period: today's lesson → publish display + Bell Work → live completion and attendance → classroom phase → Mission Timer → quiet mode → mark complete; previous/next lessons. Replaces OASIS's separate board editor + teacher page. |
| Seating chart as a classroom tool | ✅ Sprint 19: from a seat, award XP, see today's Bell Work, set attendance, record project help (OASIS policy: 3 free, then a private 1-point deduction for Canvas; exempt; undo), open student info. OASIS's tap-to-award is kept as "quick XP". |
| Classroom display vs OASIS board | ✅ Sprint 19: `/display/lesson` keeps what made the OASIS board readable: a big title, a live school-time clock and date, coloured cards (Bell Work, today's plan, Success Looks Like, objective), text size control, full screen. It adds the Bell Work countdown, location announcements, reminders, the Mission Timer and teacher-controlled phases (Before class … Cleanup). OASIS's standards card appears only when the lesson has standards text. |
| Curriculum re-import | ✅ Sprint 19: reconcile a revised workbook into chosen class plans only, with preview and confirmation. |

On hosted, Phase 1 (migrations 005–070) was applied on 15 Dec 2026. Phase 2 (011, 012: curriculum engine and Mission Timer) awaits approval (ACTIVATION.md). No original OASIS, Miller Bell Work, Miller Derby or Miller Compass code was modified.

## Summary

| Area | Status | Notes |
|---|---|---|
| CFU / Live Check / Live Poll | ✅ Restored | Assignment 3: full bank, timers, moderation, XP and history. Uses polling instead of Realtime; visual redesign pending. |
| Curriculum question bank (115 lessons, 460 + 4 questions) | ❌ Missing | Assignment 3 imports it unchanged. |
| Weekly music video, ratings and reviews (Friday Throwback / Music Time Capsule) | ✅ Restored (Sprint 3 M2) as the Broadcast Room; live in production (migration 003 applied) | |
| Weekly XP CSV import | ✅ Restored (Sprint 3 M3) at `/teacher/xp-import`; live in production (migration 004 applied) | |
| Student awards (Weekly Awards / Hall of Fame) | 🟡 Partial | Dungeon 404 has achievements, but no titled weekly award with a custom XP bonus or homepage feed. |
| Grade-level leaderboards | 🟡 Partial | Only per-class rankings (opt-in). No grade Top 3, global High Five or teacher Top 10. |
| Actual classroom seating layout | 🟡 Partial | Same 26-seat shape and seat IDs. No 180° teacher view, landmarks or Home Screen app. |
| Student account management | 🟡 Partial | Create, reset code, deactivate and move exist. Missing: edit name/tag, permanent delete, weekly-XP exclusion, directory filters. |
| Project assistance tracking | ✅ / 🟡 | Same 3-free-then-1-point rule, logged from seats. Projects are Dungeon 404 objectives rather than OASIS assignments. |
| XP progression and keycard rules | ✅ Parity | Same 20 thresholds, +100 one-time keys and undoable ledger. Automatic Live Checkpoint XP (+2 / +5 / reflection +5 bonus) restored in Assignment 3. |
| Quarter lifecycle / week control / boss schedule | 🟡 Partial | Seasons and floors differ from the 9-week / boss-at-weeks-3, 6, 9 model. |
| Class display (bell work, today's plan, success criteria, standards) | ❌ Missing | The Dungeon 404 display shows floor, events, rankings and feed instead. |
| Mission Timer | ❌ Missing | |
| Registration / login / avatars | ➖ Different by design | |

---

## 1. CFU (Check for Understanding) and Live Check — ✅ Restored (Assignment 3; functional UI, redesign pending)

OASIS is the reference throughout: migrations `20261009*`, `20261028*`, `20261031*`, `20261101031236`; `src/lib/live/*`, `src/lib/cfu/model.ts`, `src/app/api/live`, `src/app/api/cfu-library`, `src/components/live/*`, `src/components/cfu/*`.

| OASIS capability | Dungeon 404 |
|---|---|
| **Ad-hoc Live Check / Live Poll.** Modes are `check` (scored) and `poll` (unscored). Kinds are multiple choice (2–6 distinct choices), True/False, short response and confidence (🟢/🟡/🔴). | ✅ |
| **One current activity per class period.** Either one question or one objective set. Launching a new one archives the previous one under a per-period advisory lock. | ✅ |
| **Timers enforced by the server clock.** Objective questions get 30 s, confidence 10 s, reflections 60 s and an objective set 90 s. Late submissions are rejected even if every browser disconnects. Reopen and reset start a fresh timer and keep the saved duration. | ✅ |
| **Immutable launch snapshot.** It copies the prompt, choices, key, thresholds, lesson metadata and private teacher notes. Bank edits never change launched content or history. | ✅ |
| **Randomized answers.** Choices are shuffled once per launch and the key is remapped by original position. The canonical answer text is stored, and scoring compares answer *content*, so "False" is always False. Shuffled order is stable across refresh, reopen and reset. | ✅ |
| **Response collection.** Each response is unique per question, round, student and attempt. *End* closes responses. *Reopen* increments the attempt so each student can replace an answer once. *Reset* increments the round. All rounds stay in history. | ✅ |
| **Launch roster snapshot.** Participation is counted against the launch roster. Accuracy uses submitted responses only, from each student's latest answer in the round. Non-responders never count as incorrect. | ✅ |
| **Understanding recommendation.** 🟢 READY TO MOVE ON is ≥ ready (default 80). 🟡 QUICK REVIEW is ≥ review (default 60). Anything lower is 🔴 RETEACH. It uses unrounded accuracy and shows nothing when there are 0 responses. Thresholds can be set per launch. | ✅ |
| **Close before reveal.** Results, keys and accuracy require the check to be closed *and* revealed (enforced on the server). Teachers keep a private preview. | ✅ |
| **Anonymous projector** (`/live-results/[id]`). An explicit allowlist DTO with no names, IDs or unapproved text. Before reveal it shows no keys. It follows the class's next question. | ✅ `/display/checkpoint?c=<class>` (staff only); follows the class's current activity |
| **Moderated reflections.** Short responses stay private. The teacher edits or redacts, then approves a card for the projector, and can remove or clear cards. A replaced answer removes its approved card. | ✅ |
| **XP rules (automatic, once per question across retries, reopen and reset).** +2 participation. +5 for a correct objective answer. Reflections earn +2, plus +5 if submitted within 60 s (7 total); a late reflection earns 2 XP until the teacher closes it. Receipts are stored in `live_xp_awards` and `live_correct_awards`. Correctness never appears on the public display. | ✅ |
| **Legacy optional "Award 5 XP to correct answers"** button for older questions. | ❌ (superseded by automatic XP) |
| **History.** Paginated past questions, a round selector and a per-student roster with responses and bonus status. | 🟡 Latest 20 per class with a round selector and per-student roster; no page controls yet (the server function supports paging) |
| **Realtime.** Only identity-free `live_signals` (period plus revision) are broadcast. Clients refetch an authorized snapshot. | 🟡 Polling instead: teacher and projector every 3 s, students every 4 s (`GET /api/checkpoint`), always returning the same authorized allowlist snapshot |
| **Student panel** on the home and profile pages. Shows the current question, a countdown, a saved-answer confirmation and Q1/Q2/Q3 navigation for sets. | ✅ “Live Checkpoint” panel on `/crawler` |

**Curriculum question bank (CFU Library)**

| OASIS capability | Dungeon 404 |
|---|---|
| `curriculum/OASIS_CFU_Question_Bank_All_Grades.json` (SHA-256 `b16facd4…04fe1`), with **115 lessons and 460 questions**. Grade 6 has 37 lessons, Grade 7 has 38 and Grade 8 has 40. Each lesson has 3 objective questions (MC/TF) plus 1 reflection. World groups are Boot Sector, Code Caverns and Nexus Heights. | ✅ |
| Grade → World → Lesson filtering. Preview, launch and edit per question. Quick launch for Q1, Q2, Q3, Reflection or the objective set. Selections are remembered locally. | 🟡 Grade comes from the class; world group and lesson are chosen with URL parameters rather than remembered in local storage. Per-question launch, objective-set launch, edit and preview all work |
| Teacher editing: prompt, options, key and type; archive/restore of questions and lessons; duplicate; add alternate or recheck questions. Optimistic conflict detection rejects stale edits. | ✅ |
| Append-only question revision history (`cfu_question_revisions`). | ✅ |
| **Private teaching points** (`teacher_notes`): label, phase, *When to use*, what students need first, purpose, bubble reference and per-answer diagnostics. A content edit flags `needs_review`, which the teacher acknowledges. Notes never reach students or the projector. | ✅ |
| Grade 8, Day 15 observation cards: hinge, recheck, "Painter · Find the condition" and "Painter · Two-action block", plus reviewed notes for Q1–Q4 (464 questions in total). | ✅ |
| The 115-item True/False wording revision (`curriculum/revisions/observation-tf-v2`). It is **pending content approval** in OASIS itself and is *not* part of the active bank. | ➖ Not imported (pending approval in OASIS) |

**Where it lives:** `db/migrations/002_live_checkpoint.sql`, `db/curriculum/` (byte-identical OASIS bank and Day 15 files, checksum-verified on import), `src/lib/cfu/{model,curriculum,server}.ts`, `src/app/actions/cfu.ts`, `src/app/api/checkpoint/route.ts`, `src/app/teacher/cfu/`, `src/app/display/checkpoint/`, `src/components/live-checkpoint.tsx`, tests in `tests/cfu.test.ts`.

**Naming for Dungeon 404:** students see **Live Checkpoint**. Teacher-facing academic text keeps **Check for Understanding (CFU)**.

---

## 2. Weekly music video, ratings and reviews — ✅ Restored as the Broadcast Room (Sprint 3 · Milestone 2)

OASIS reference: `20261002_friday_throwback.sql`, `src/app/my-oasis/*`, the *Music Time Capsule* section of `src/app/teacher/page.tsx`, and `src/app/teacher/music-reviews`.

- **Teacher:** enters Friday's song (title, artist, optional year, optional http(s) video URL). Opening voting closes any song already open; only one song per season can be open. The teacher can close voting. Past songs are kept per quarter ("Past Relics") with average rating and vote counts.
- **Student:** sees "Friday Throwback // Rate the Relic". Gives one rating (1–5 stars) plus an optional comment of up to 200 characters, once per song; it cannot be edited. The class average appears after voting.
- **Review page** (`/teacher/music-reviews?song=`): teacher only, 50 per page, showing real name, gamer tag, period, rating, comment and time.
- **Quarter archive** closes any open song.
- No XP is attached.

**Dungeon 404 (Sprint 3 · Milestone 2):** `/teacher/broadcast`, `/teacher/broadcast/[id]` and the "📻 The Broadcast Room" panel on `/crawler`. Code: `src/lib/broadcast.ts`, `src/app/actions/broadcast.ts`, `db/migrations/003_broadcast_room.sql`; tests: `tests/broadcast.test.ts`.

| OASIS rule | Dungeon 404 |
|---|---|
| Teacher enters title, artist, optional year, optional http(s) video link | ✅ Same validation (1–140 / 1900–2100 / http(s) ≤ 500). The video is shown **as a link only** (opens in a new tab), never embedded. Optional week number (defaults to the season's calendar week). |
| Opening a song closes any open song; one open song per season | ✅ Enforced by a season advisory lock **and** a unique partial index. |
| Close voting | ✅ Plus *reopen* (current season only; ratings already given stay final). |
| Publishing controls | ➕ Draft → published (visible, voting not open) → open → closed. Unused drafts can be deleted; anything that was live stays in the archive. Title/artist/year/link/week can be edited. |
| One final rating per student, 1–5, comment ≤ 200, no edits | ✅ Primary key `(song_id, student_id)`; duplicates are refused. |
| Only active students in the current season can vote | ✅ Active account + active class + song in the active season + song status `open`. |
| Comments are teacher-only; students see the class average and vote count | ✅ The student view never returns comments (tested). |
| Review page: teacher only, 50 per page, names, period, newest first | ✅ Plus filters (class, rating, status, written-only) and **private review management**: mark reviewed / hidden / new. Hidden reviews leave the list but still count. Teachers see only students in their own classes; admins see all. |
| Past songs with average and vote count ("Past Relics") | ✅ Archive across seasons with search (title/artist), filters (season, status, grade for the ratings), sort (newest, oldest, highest rated, most votes, title) and paging (25). |
| — | ➕ Statistics per song: overall, by grade and by class (votes, average, 1–5 counts) and a rating-distribution bar chart. |
| — | ➕ Optional moderated song suggestions (off by default): max 3 pending per student, never shown to other students, approval only creates a draft for the teacher. |
| Quarter archive closes the open song | ✅ Starting a new season closes the previous season's open song. |
| No XP | ✅ Ratings never touch XP (tested: XP unchanged after voting). |

Grade and class are snapshotted on each rating, so moving a student later does not rewrite past statistics. Demo data: 3 closed fictional-class songs with about 70% participation and short fictional comments.

**Hosted status:** migration 003 was applied to the Dungeon 404 database during Sprint 3 finalization and the feature is live in production. On a database without 003, the teacher page shows a "not activated" notice and the student panel stays hidden.

---

## 3. Weekly XP CSV import — ✅ Restored (Sprint 3 · Milestone 3)

OASIS reference: `20261118220112_weekly_xp_csv_import.sql`, `src/lib/xp-import/model.ts`, `src/components/teacher/weekly-xp-import.tsx`, `src/app/api/weekly-xp`.

- **CSV columns:** `oasis_id,xp,week_start,week_end[,keys_to_award]`.
  - Up to 500 rows and 256 KB.
  - IDs use the `NEMS-###` form.
  - XP is 0–500 per row.
  - The date range is 1–7 days, and every row must cover the same week.
  - Keys are `copper;jade;crystal`.
  - The parser is strict about quoting and rejects duplicate IDs.
- **Preview** (signed token with an expiry), with a status for every row:
  - ready;
  - no_change;
  - review (unknown ID);
  - inactive or other quarter;
  - excluded (the student is opted out with `include_in_weekly_xp`);
  - overlap with a week already posted.
  - Overlaps are also detected against legacy `xp_events` reasons named "Weekly XP YYYY-MM-DD to …".
- **Post:** one idempotent batch per `request_id`. Each award is unique per (season, student, week_start, week_end). Keys go through the normal one-time +100 bonus.
- **Receipt CSV:** BOM, CSV formula-injection escaping, before/after XP per student.
- **Per-student "include in weekly XP" toggle** in account management.

**Dungeon 404 (Sprint 3 · Milestone 3):** `/teacher/xp-import` (nav "Weekly XP Import"). Code: `src/lib/xp-import/model.ts` (parser and receipt, ported line for line), `src/lib/xp-import/server.ts` (preview/apply, ported from the two OASIS SQL functions), `src/app/actions/weekly-xp.ts`, `db/migrations/004_weekly_xp_import.sql`; tests: `tests/weekly-xp.test.ts` (the 5 OASIS model tests plus 8 database tests).

| OASIS rule | Dungeon 404 |
|---|---|
| Stable `NEMS-###` ID per student | ✅ New `students.student_code` (unique, `NEMS-` + 3–10 digits). Demo and new students get fictional IDs from NEMS-9001 up; teachers can change an ID to match their roster (audited, unique). |
| CSV format, limits, strict parser, BOM/CRLF, reordered columns | ✅ Identical. `student_code` is also accepted as the ID column name. |
| Preview statuses ready / no_change / review / inactive / excluded / already_posted | ✅ Identical. "Inactive" means an archived account or class (Dungeon has no per-quarter student rows). Rows that match no student **in the teacher's own classes** are `review`, and no name is shown. |
| Overlap detection, including legacy "Weekly XP YYYY-MM-DD to …" reasons | ✅ Identical. Undone (reversed) ledger entries are ignored. |
| Signed preview, 10-minute expiry | ✅ HMAC-SHA256 with a random key stored in the database (`app_secrets`), so no OASIS or Supabase credential is involved. |
| Posting: one batch per request id, replay returns the receipt, fresh preview must equal the reviewed preview, conflicts block, balances verified, all-or-nothing | ✅ Identical, in one database transaction with request and season advisory locks and student rows locked in a stable order. Tested with 3 concurrent connections: exactly one posting adds XP. |
| XP reason `Weekly XP <start> to <end> \| CSV import`; audit `xp.weekly_import` | ✅ Identical; ledger category `weekly_import`. |
| Keys: one-time bonus per key | ✅ Through Dungeon's `setKeycard` (configurable bonus, default +100 once per season, plus the keycard's loot box). |
| Receipt CSV (BOM, formula-injection escaping) and recent imports | ✅ Same columns. The receipt can be downloaded after posting and from the paged **Import history** (teachers see their own imports, admins see all). |
| Per-student "include in weekly XP" toggle | ✅ On the import page, with bulk include/exclude, scoped to the teacher's classes, audited. |
| — | ➕ "Template with my students' IDs" download and a recent imported-XP ledger view. |

**Hosted status:** migration 004 was applied to the Dungeon 404 database during Sprint 3 finalization and the feature is live in production. Hosted students received fictional IDs NEMS-9001 to NEMS-9075. On a database without 004, the page shows a "not activated" notice.

---

## 4. Student awards — 🟡 Partial

OASIS reference: `20260820_weekly_awards.sql`, the *STUDENT AWARDS* section of the teacher dashboard, and the homepage.

- **OASIS:**
  - `teacher_award_weekly` takes a title (2–60 chars, with suggestions such as "Explorer of the Week" and "Debugging Legend…"), an optional reason (≤ 220), an XP bonus (0–500) and a week label.
  - It writes the award, the XP event and the audit log atomically.
  - Awards appear in the homepage "Weekly Awards / Explorers of Note" feed using gamer tags only.
  - Archiving a quarter un-features them.
  - The dashboard counts this week's awards.
- **Dungeon 404:**
  - Teachers award catalogue **achievements** with an optional note. The catalogue is fixed, editable in the Content Studio.
  - Achievements carry XP or rewards as defined in their content.
  - The feed and announcer celebrate them.
- **Missing:**
  - free-text award titles;
  - a per-award custom XP bonus;
  - week labels;
  - a "featured this week" homepage/display feed;
  - un-featuring at quarter end.

---

## 5. Grade-level leaderboards — 🟡 Partial

OASIS reference: `src/lib/leaderboards/*`, `src/components/grade-leaderboards.tsx`, `src/components/teacher/top-ten.tsx`, `/api/leaderboards`, `/api/teacher-rankings`, `/api/display`.

- **OASIS:**
  - Rankings are computed per active quarter, excluding teachers and inactive accounts.
  - Grade is derived from period: P1–2 = 8th, P3–4 = 7th, P5–6 = 6th.
  - Ties sort by XP desc, then gamer tag, then user ID.
- **Public surfaces** (explicit allowlist: gamer tag, XP, level, grade, period, class, crest, avatar):
  - homepage **High Five** (top 5) plus ranks 6–10;
  - **Grade Top 3** for 8th, 7th and 6th;
  - the display's global auto-scrolling leaderboard plus the selected grade's Top 3.
- **Teacher only:** Top 10 overall and per grade, with real names and OASIS IDs.
- **Dungeon 404:**
  - Per-class ranking that is **off by default** and can be switched on per classroom. The student sees "You: #n of N"; the display shows the class's top crawlers.
  - This deliberate design choice (cosmetic, opt-in) is documented in the content guide.
  - There is no grade-level or school-wide board and no teacher Top 10 by grade.

---

## 6. Actual classroom seating layout — 🟡 Partial

OASIS reference: `src/lib/seating/model.ts`, `docs/quick-points.md`, `src/components/seating/*`, and seating migration `20261101130927`.

| OASIS | Dungeon 404 |
|---|---|
| 4×8 stored grid. Four groups of six desks (two across, three deep) plus a two-desk back pair: **26 seats**. Cells 24, 25 and 28–31 are floor space. | ✅ Same shape and seat indexes (`SEAT_LAYOUT` in `src/lib/access.ts`). |
| Teacher view rotated 180°: board/front and door at the bottom, teacher desk top right, back pair at the top. Display coordinates only; seat IDs are unchanged. Aisles and landmarks can't be tapped. | 🟡 Unrotated grid with a "FRONT OF ROOM · TEACHER DESK" label. No door or board landmarks. |
| Arrange mode (move/swap, no XP). Per teacher, period and quarter chart. Optimistic version check. Capacity notice; extra students wait in *Unassigned*. | ✅ Arrange and versioned save per classroom. Check the over-capacity handling. |
| Quick Points: tap a seat for 1/2/5/10 or custom (≤ 100) XP, with a UUID receipt per tap. Lost-reply-safe retry, a recent-receipts list and Undo. | ✅ Equivalent: seat taps use `awardXp` with `request_id` and undo. |
| iPad/iPhone **Home Screen web app** (manifest, Apple icon); a signed-out user returns to the chart through an allow-listed redirect. | ❌ |
| Log project help directly from seats. | ✅ `help-seats.tsx` (art branch). |
| `scripts/configure-classroom-seating.sql` applies the layout to all six period charts. | ➖ Demo seeds charts directly. |

---

## 7. Student account management — 🟡 Partial

| OASIS | Dungeon 404 |
|---|---|
| Self-registration while open. The student supplies real name, gamer tag (3–20 characters, banned-word filter, case-insensitive unique), period (grade derived automatically), class and avatar. The **lunch code** becomes a server-side HMAC-derived password, and an `NEMS-###` ID is issued. A registration open/close toggle and an auth hook block direct sign-ups. | ➖ Teacher creates fictional students (`createStudentAction`). There is no self-registration, intentionally: no real student accounts. |
| Login with gamer tag plus lunch code (3–10 digits). | 🟡 Crawler name plus a 4–10 digit access code. |
| Teacher edits real name, gamer tag, period/grade and class. | 🟡 Move between classes only. Crawler-name edits go through the identity tools; **no real-name or tag edit**. |
| Archive/restore (typed `ARCHIVE` confirmation; server re-verifies user ID plus OASIS ID). | ✅ Deactivate/reactivate (`setStudentActiveAction`). |
| **Permanent delete.** Typed `DELETE` plus the exact gamer tag; cascades live-check rows; audit keeps the OASIS ID and XP at deletion. | ❌ (deliberately avoided in the demo) |
| Weekly-XP inclusion toggle. | ✅ `/teacher/xp-import` → Student IDs and inclusion |
| Explorer Directory: period tabs, grade filter, search (real name, tag, OASIS ID, class, period), first/last-name sort with last-initial grouping, active/archived view; filters kept after actions. | 🟡 Class roster with search (name/crawler) and sort (name/XP/crawler). No archived view, ID search or grade-wide view. |
| Bulk XP (+10/+25/+50/−10/custom up to ±500), quick XP and per-student keys. | ✅ Bulk and quick XP with undo, plus keycards. |
| Reset access code. | ✅ `resetCodeAction` (OASIS has no equivalent: its lunch code is fixed). |

---

## 8. Project assistance tracking — ✅ Parity (structure differs)

- **OASIS:**
  - Teacher creates a *Project* assignment per grade.
  - A per-period roster logs help with idempotent event IDs.
  - **First 3 helps free; each additional help costs 1 project point.**
  - Undo marks the help undone rather than deleting it.
  - The student panel shows the meter, free helps left and the deduction.
  - Help can be logged from a saved seat; the server checks chart version and seat.
- **Dungeon 404:**
  - The same rule (`freeHelps: 3`, `deductionPerExtraHelp: 1`) on project objectives.
  - Idempotent `request_id`, undo, logging from seats and a student-facing view.
  - **Extras:** per-help exemption, per-student deduction override and "exempt all", plus help history.
- **Difference:** projects are Dungeon 404 *objectives* (floor-scoped), not free-standing assignments. Teachers create them in Objectives, not inline in the tracker.

---

## 9. XP progression and keycard rules — ✅ Parity

| Rule | OASIS | Dungeon 404 |
|---|---|---|
| Level thresholds | `0,45,90,…,1010,1090` (20 levels; XP continues past level 20) | ✅ Same defaults (`DEFAULT_CONFIG.levelThresholds`), configurable |
| XP floor | XP never below 0 | ✅ |
| Teacher XP range | ±500 per adjustment, bulk ≤ 200 students | 🟡 Custom XP ±100 by default (configurable); bulk ≤ 200 |
| Ledger and audit | `xp_events` plus `audit_log` | ✅ `xp_events` with `request_id`, undo, audit |
| Keys | Copper / Jade / Crystal; first award gives a **one-time +100 XP**; removing and re-awarding never repeats the bonus | ✅ Same (+100 once per season), plus a cosmetic loot box |
| Live Check XP | +2 participation, +5 correct, reflection +2/+5 | ✅ Same rules, once per question (category `checkpoint`) |
| Display events | Named XP and key celebrations on the display; no names for live-check participation | 🟡 Announcer feed; celebrations per class are opt-in |
| Boss schedule | Bosses at weeks 3, 6, 9 (Cipher Serpent, Firewall Titan, Glitch Warden); world = week band; a reveal-week popup runs Monday–Thursday | 🟡 Floors with bosses released and defeated by the teacher; no week-locked schedule or popup |

---

## 10. Teacher and student workflows

**Teacher (OASIS `/teacher`, tabs Overview / Display Settings / XP)**

| Workflow | OASIS | Dungeon 404 |
|---|---|---|
| Quarter control | Calendar start/end dates, archive (typed confirmation; deactivates students, clears display, closes registration and music), start next quarter (season key, Q1–4, dates) | 🟡 Seasons: create/activate/archive with carry-over options (a new season closes the open Broadcast Room song) |
| Week control | Weeks 1–9, "Start Week 1 Today", world derived from week | ❌ (floors replace weeks) |
| Boss reveal / hide all | Locked to the scheduled week; audit-logged | 🟡 Floor boss release/defeat |
| Class display content | Per grade: Bell Work, Today's Plan, Success Looks Like, Standards | ❌ |
| Live Check / CFU Library / History | Yes | ✅ `/teacher/cfu` |
| Music Time Capsule | Yes | ✅ `/teacher/broadcast` |
| Weekly XP import | Yes | ✅ `/teacher/xp-import` |
| Student awards | Yes | 🟡 achievements |
| Quick Points seating, project help | Yes | ✅ |
| Mission Timer (`/timer`) | Presets (Bell Work, Independent, Group, Quiz, Full Class, Quick Reset), custom timers saved locally (12), a paired "No Teacher Questions" countdown, start/pause both | ❌ |
| Audit trail | `audit_log` (no viewer page) | ✅ Audit page |
| Content authoring | — | ✅ Content Studio (Dungeon 404 extra) |

**Student (OASIS `/`, `/my-oasis`, `/my-oasis/avatar`)**

| Workflow | OASIS | Dungeon 404 |
|---|---|---|
| Profile: XP, level, keys, class crest | Yes | ✅ Crawler profile, level, keycards, race/class |
| Avatar editor | Fantasy/cyber avatar (sanitized JSON) | ✅ Painted race/class art plus equipment (different system) |
| Live Check panel | Yes | ✅ Live Checkpoint on `/crawler` |
| Rate the weekly song | Yes | ❌ |
| Project help meter | Yes | ✅ |
| Leaderboards and awards feed on the home page | Yes | 🟡 Class ranking (opt-in), system feed |
| Boss encounter popup | Reveal week, Monday–Thursday | ❌ |
| Loot boxes, inventory, codex, map | — | ✅ Dungeon 404 extras |

**Other OASIS items that are out of scope**
- `/greiner` (a separate classroom board for another teacher on another Supabase project) is unrelated to OASIS student data. It does not need porting.

---

## Recommended order after CFU

1. ~~**CFU / Live Checkpoint**~~ — restored in Assignment 3 (visual redesign by ChatGPT Work still to come).
2. **Class display content.** Bell Work, Today's Plan, Success Looks Like and Standards per grade. Small and used daily.
3. ~~**Weekly XP CSV import.**~~ — restored in Sprint 3 Milestone 3.
4. **Weekly awards** feed with custom title and bonus. This can reuse achievements as the storage layer.
5. **Grade leaderboards** (opt-in, gamer tag only) and a teacher Top 10.
6. ~~**Music Time Capsule.**~~ — restored in Sprint 3 Milestone 2 as the Broadcast Room.
7. **Mission Timer.**
8. **Seating polish:** 180° teacher view with landmarks and a Home Screen manifest.

**Known limitation of this audit:** OASIS behavior was taken from code, migrations and handoff notes, not from running OASIS. No OASIS deployment or database was accessed.

## Sprint 8 automation extension

The existing economy engine remains authoritative. Academic evaluation recognizes verified project/quiz completion and comparable linked recheck improvement using existing IDs. Cosmetic-only badges recognize completed scored CFU participation, cumulative canonical correct responses and perfect completed objective sets. Academic announcements stay private. Revocations block automatic re-award. Import receipts add actual box and achievement grant totals.

Two corporate incident sources have private cooldowns. Other incident sources and unsupported redemption claims remain deferred. Future calendar automation and Automation Center requirements are in AUTOMATION_PLAN.md. No scheduler, hosted migration or production merge is included.

## Sprint 9 calendar and encounter automation

Season Control adds nine adjustable instructional weeks, holidays, pause/resume, manual week override, pending-event dry runs and durable event history. Teacher/admin actions enforce existing grade permissions. Only administrators edit season-wide names and dates. Student week/world presentation uses the configured calendar, with the 20 XP levels kept independent.

Three scheduled world encounters reuse the original boss content. Automatic victory requires teacher-verified completion of every required encounter objective by every active student in the grade campaign. Manual confirmation and explicit holds are supported. Nine reusable story episodes use the existing H.A.L.L. queue. Completion summaries stay private to authorized staff.

Migration 005 and unattended scheduler activation require approval. The preview gives a safe unavailable message on the existing hosted schema. No hosted migration, production deployment, external scheduler activation or paid service is included. Optional remaining incident integrations are deferred.

## Sprint 10 parity and next sprint priorities

Implemented entry points: seating/quick XP, bulk XP and keycards (expand roster), student profiles, help/undo/exemptions, objectives, CFU, weekly import, Broadcast Room, projector and Automation Center. No fake enabled buttons for unfinished tools.

| Priority | Remaining tool | Implementation plan |
|---|---|---|
| P1 | Bell work / Typing.com reminders | Add teacher-authored grade display content, private edit / public allowlist, no automatic typing-completion claims |
| P1 | Mission timer / classroom countdowns | Shared persisted timer state and projector, accessible pause/reset, school-local deadlines |
| P1 | Seating refinements | Rotate teacher orientation, landmarks, inline keycard/help actions without mode navigation, capacity notice |
| P1 | Scheduler telemetry | Durable run heartbeat, outcome and error audit, distinguish external runs from teacher reconciliation |
| P2 | Weekly student awards | Custom reviewed title, week label, optional explicit XP, privacy-safe display |
| P2 | Student account management | Archived roster, ID search, safe edits and audited restore; preserve demo-only policy |
| P2 | Data export / backup | Staff-scoped CSV exports and admin restore rehearsal; no secrets or cross-class export |
| P3 | Grade leaderboards | Explicit opt-in, gamer tags only; no academic/help metadata |
| P3 | Student showcase | Teacher approval queue, moderation and limited projector fields |

Boss eligibility configuration is proposed in AUTOMATION_PLAN.md; it remains unimplemented pending rule approval. No new calendar engine or changes to the 464 curriculum questions, XP thresholds or help deductions.

## Sprint 12 audit — recognition, collection and leaderboards

Audited against OASIS (read-only): `supabase/migrations/20260820_weekly_awards.sql`, `teacher_award_weekly()`, `src/lib/leaderboards/model.ts`. Dungeon 404 base: `4e42c79` (`feature/premium-command-center`).

| Area | OASIS | Dungeon 404 before Sprint 12 | Gap closed in Sprint 12 |
|---|---|---|---|
| Weekly awards | Free-text title (2–60), detail (≤220), XP bonus 0–500, week label, featured flag; one SQL function updates XP + xp_events + audit | None. Teacher-only achievements and custom XP reasons only. Nav entry "Weekly Awards" had no destination | Category, custom title/detail, optional teacher-approved XP through the existing `awardXp` (idempotent `request_id`), multi-student grants, week label, drafts scheduled for a publish date, private notification, correction, revocation with XP reversal through `undoXp`, audit trail |
| Award corrections | None (delete only, XP stays) | n/a | Text correction in place with before/after audit; XP correction reverses the old event and grants the new amount once |
| Hall of fame | Featured awards feed on the homepage | None | Hall of Legends (classroom-scoped, gamer tags, teacher-enabled, per-award and per-student hiding) |
| Grade leaderboards | Grade from period; ties XP ▸ gamer tag ▸ id; public allowlist gamer tag, XP, level, grade, class; teacher Top 10 with real names | Per-class top 5 only, opt-in `rankings_enabled` (default off); teacher roster sorted by XP | Classroom / grade / school scopes each opt-in per class; weekly, season and lifetime periods; top-N only (never the bottom); personal progress panel; student opt-out |
| Showcase | Not in OASIS (Sprint 10 P3 plan) | Nav entry "Student Showcase" had no destination | Student submission queue, teacher approve/feature/edit/archive/remove, link allowlist, no uploads |
| Recommendations | None | Automation engine awards verified academic achievements privately | Weekly recommendation list from verified records, diverse evidence types, teacher confirmation required for every grant |
| Collection navigation | n/a | Codex tabs for achievements, titles, companions | Trophy shelf in the Hall linking existing Codex tabs, own awards and own featured work |

Rules carried forward: XP thresholds, level rewards, help deductions, music-rating policy and the economy are unchanged. Academic achievement categories (`Assignment completion`, `Academic improvement`) stay private and never appear in the Hall. Grades, missing work, attendance, help requests and discipline are never read by recognition code. The projector display is not modified.

### Sprint 12 outcome

§4 Student awards: ✅ Implemented on the preview branch (migration 050 pending approval). §5 Grade leaderboards: ✅ Implemented (opt-in, top-N, gamer tags). Student Showcase: ✅ Implemented (teacher-moderated, links only). Remaining: painted award art, projector presentation of awards (display owned by the Intelligent Classroom assignment), automatic weekly publish via an approved scheduler.

## Sprint 13 audit — enrollment, accounts and quarterly administration

Base: `feature/hall-of-legends` @ `29c2b4d`. OASIS reviewed read-only (`src/app/register/actions.ts`, `20260822_quarter_lifecycle_and_boss_schedule.sql`, `20261009174542_student_account_delete_cascade_live_checks.sql`).

| Capability | OASIS | Dungeon 404 before Sprint 13 | Sprint 13 |
|---|---|---|---|
| Account creation | Students self-register while registration is open (real name, gamer tag, period, lunch-code-derived password) | Teacher adds one student at a time (display name, crawler tag, 4–10 digit code). Always created with `is_demo=true` | Bulk roster import with dry-run preview; one-off add kept. New accounts take `is_demo` from the deployment's demo mode (fix, see SECURITY_AUDIT.md S13-1) |
| Authentication | Supabase Auth with synthetic e-mail | Own `app_users` + scrypt; student signs in with crawler tag + access code; 12 h sessions; rate limits | Unchanged. Import issues random 6-digit codes shown once on printable sign-in cards; only hashes stored |
| Classroom enrollment | `profiles.class_period`, grade derived from period | `students.classroom_id` (one current class) | Unchanged column; adds `enrollment_history` |
| Grade / period | Period → grade map | `classrooms.grade`, `period`, `campaign_grade` | Roster rows map (grade, period) → the importing teacher's classroom |
| Stable identifier | `oasis_id` (NEMS-###) | `students.student_code` (NEMS-####, unique), used by Weekly XP import | **Reused** as the roster identifier. No second identity system. Bare digits normalize to `NEMS-<digits>` |
| Returning students | New quarter = re-register; archive deactivates every profile | Deactivated account can be re-activated manually | Import recognizes inactive accounts by identifier and offers "returning" (reactivate, keep collection and history) |
| Transfers | Edit period | `moveStudentAction` (no history; clears seat) | Transfer tool and import transfers record enrollment history; cross-teacher moves need an admin |
| Password reset | Lunch code | Teacher sets a new code; sessions revoked | Unchanged; bulk "issue new codes" is out of scope |
| Deactivation | `is_active=false` | `app_users.active=false`; sessions revoked; rows kept | Same mechanism, plus reason and history in the management view; no delete path added |
| Archived students | Quarter archive deactivates all | No archive concept beyond `active` | Inactive = archived; searchable and restorable |
| Historical enrollment | None | None | `enrollment_history` (backfilled from current classroom) |
| Quarter lifecycle | `teacher_archive_quarter()` deactivates all profiles, un-features awards, clears class content | Admin "Start new season" archives the active season, creates floors, optionally copies objectives; when XP is not carried, resets **all** students' XP, level, keycards and floor | Wizard wraps the same function (extracted unchanged to `src/lib/season/rollover.ts`); read-only rollover preview first |
| Teacher / admin authorization | RLS + role checks | `assertClassroom`/`assertStudents`; admin sees all | Reused for every new action |

**Works already:** scoped teacher access, per-student codes, deactivate without deleting, stable student codes, idempotent XP, season archive with identity/collection carry-over.
**Missing (addressed this sprint):** bulk roster import, returning/transfer detection, enrollment history, a guided quarter setup, rollover preview, onboarding, searchable student management.
**Deferred (shared architecture):** student sign-in by school ID or SSO, district e-mail login, Canvas user sync. These touch authentication and the Intelligent Classroom Canvas work; interfaces are documented in PARALLEL_INTEGRATION.md.

### Sprint 13 delivered (branch `feature/crawler-intake`)

| Capability | Status | Where |
|---|---|---|
| Bulk roster import (CSV/XLSX), template, dry-run preview, ambiguous decisions, idempotent commit, receipts, audit | Implemented · locally verified · needs migration 060 on hosted | `/teacher/roster-import` |
| Quarterly Setup Wizard (9 steps), drafts, read-only rollover preview, explicit activation | Implemented · locally verified · admin only · needs 060 (calendars need 005) | `/teacher/quarter-setup` |
| Student Management (search/filter, transfer, deactivate/restore, returning review, enrollment history, orientation replay) | Implemented · locally verified | `/teacher/students` |
| New-crawler orientation (class confirmation, one-time safe gamer tag, identity, how it works, where to go; skippable) | Implemented · locally verified | `/crawler/welcome` |
| Enrollment history on every move/deactivation, including the existing student-page tools | Implemented · locally verified | `src/lib/intake/enrollment.ts` |
| S13-1 `is_demo` fix for teacher-created accounts | Fixed · tested | `src/app/actions/teacher.ts` |
| Student sign-in by school ID / SSO, district e-mail login, Canvas user sync | Deferred (shared auth; see PARALLEL_INTEGRATION.md) | — |
| Scheduled award publication | Designed only (AUTOMATION_PLAN.md) | — |

## Sprint 11 — Intelligent Classroom, A–C

Implemented reusable private Lesson Library, linked existing CFU records, per-class automatic/customized/manual draft and published display, five-second projector synchronization, Typing.com reminder, configurable ET schedules and date overrides, school-calendar holidays, roster-snapshotted Bell Work, server-timed original/revised responses, private seating attendance/recap, bulk presence/absence, corrections, check-ins, timing exceptions and linked individual makeup windows. Existing XP, help, CFU and quiet-mode tools remain available.

D–G remain unimplemented: weekly grading/XLSX/prompt, Gemini results review, Canvas export, permanent student profile histories, parent reports and Bell Work achievements. No fake controls or arbitrary point values. See BELL_WORK_WORKFLOW.md for exact current workflows and proposed export/import contracts. Next priority is D with policy and export-batch evidence before E/F/G.
