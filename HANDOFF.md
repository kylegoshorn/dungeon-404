# HANDOFF — Dungeon 404

Running log for whoever picks this up next (Claude Code, ChatGPT Work, or the teacher).
Newest milestone first. Dungeon 404 is an independent experiment; **OASIS is read-only reference material and is never modified.**

## Branches
| Branch | Purpose |
|---|---|
| `main` | Deployed to production (`dungeon-404.vercel.app`). Do not merge into it without the teacher's approval. |
| `feature/recovered-crawler-art` | ChatGPT Work's painted-art integration (4 commits). Preserved unchanged. |
| `feature/backend-stability` | Built on top of the art branch: backend stability → feature-parity audit → CFU restoration (all three done). Every push gets a Vercel *preview* deployment. |

---

## Sprint 3 · Milestone 3 — Weekly XP CSV import (OASIS Weekly XP // CSV Import)

**Status: built and tested locally. Not active on the hosted database, because migration 004 needs your approval first.**

### What it does (`/teacher/xp-import`, new nav link "Weekly XP Import")
- **CSV upload**, in the same format as OASIS: `oasis_id,xp,week_start,week_end,keys_to_award` (keys optional; any column order; BOM/CRLF accepted; 500 rows / 256 KB).
  - Templates: blank, or pre-filled with your students' IDs.
- **Preview** of every row before anything is written: student, class, XP before and after, new keys, key bonus.
  - Each row gets a status: ready, no change, already posted, needs review, inactive, or excluded.
  - Duplicate IDs and mixed weeks are rejected.
  - A week overlapping one already posted needs review, including hand-entered "Weekly XP YYYY-MM-DD to YYYY-MM-DD" awards.
  - Any row needing review blocks posting.
- **Posting** requires a confirmation checkbox.
  - It runs as one all-or-nothing transaction, with an idempotent request id: retrying returns the original receipt and never adds twice.
  - The reviewed preview is HMAC-signed and valid for 10 minutes; if anything changed since, posting is refused.
  - Every resulting balance is verified.
  - XP reason: `Weekly XP <start> to <end> | CSV import`. Audit action: `xp.weekly_import`.
- **Optional keycard awards** through the normal keycard rules: one-time bonus per season plus the keycard's loot box.
- **Downloadable receipts**: immediately after posting, and later from the paged Import history.
- **XP history and audit**: a recent imported-XP ledger on the page. Full per-student history and Undo are on the student page. Every import, ID change and inclusion change is in Audit History.
- **Stable student IDs and exclusion controls**:
  - Every student has a unique `NEMS-###` ID; demo IDs start at NEMS-9001 and are fictional.
  - Teachers can edit IDs to match their roster and bulk include/exclude students.
  - Everything is scoped to the teacher's own classes (admins see all).

### Files
- `db/migrations/004_weekly_xp_import.sql`
- `src/lib/xp-import/{model,server}.ts`
- `src/app/actions/weekly-xp.ts`
- `src/app/teacher/xp-import/{page,client}.tsx`
- `tests/weekly-xp.test.ts` (13 tests)

### Migration 004: approval needed before it is applied to the hosted Dungeon 404 database
This migration is additive, but unlike 003 it **adds two columns to the existing `students` table**:
- `student_code text not null unique`, filled automatically from a new sequence `student_code_seq` starting at 9001. On hosted, this gives each existing (fictional) student an ID NEMS-9001, NEMS-9002, … in no particular order. No existing value changes.
- `include_in_weekly_xp boolean not null default true`.

It also creates:
- `weekly_xp_import_batches` and `weekly_xp_import_awards`;
- `app_secrets`, with one row: a random 244-bit preview-signing key generated inside the database and never shown or logged.

All three new tables get RLS enabled and `anon`/`authenticated` privileges revoked.

**What does not change:** XP, levels, keys, settings, users and classrooms. Adding the columns rewrites the `students` table once (75 rows, instant).

**How it would be applied:** the same verified procedure as 002. That means one transaction with the migration lock, then before/after checksums of XP totals, keys and settings, and of student rows with the new columns excluded. `AUTO_MIGRATE` stays `false`.

### Tests run
- `npm test`: **63/63** on PGlite and **63/63** on local Postgres 16, including 3 real concurrent connections posting the same week (exactly one succeeds). `tsc` is clean, and `next build` passes.
- Local browser run (Chromium, fictional data), with no console errors:
  - a duplicate-ID CSV is rejected;
  - an unmatched ID blocks posting;
  - excluding a student shows it as "excluded";
  - a CSV with BOM and reordered columns previews 2 ready / 2 skipped;
  - posting 165 XP and 1 jade key gives a receipt download whose rows match the database;
  - history and ledger rows appear, and the history receipt downloads;
  - re-uploading the same file gives "Nothing new to award";
  - a duplicate ID edit is refused, and a valid ID edit is saved;
  - a student who opens the page is redirected to `/crawler`.
- Not tested on the hosted preview, because the hosted database has no 004.

---

## Sprint 3 · Milestone 2 — The Broadcast Room (OASIS Friday Throwback / Music Time Capsule)

**Status: built and tested locally. Not active on the hosted database, because migration 003 needs your approval first.**

### What it does
- **Teacher, `/teacher/broadcast`** (new nav link "Broadcast Room"):
  - Add the song of the week (title, artist, year, week, video link) as a draft, published, or open for voting.
  - Controls: publish / unpublish / open voting / close voting / reopen / edit details / delete unused draft. Only one song can be open per season, and opening one closes the other.
  - Live statistics for any song: average, votes out of active students, a 1–5 distribution chart, and tables by grade and by class.
  - Historical archive across seasons: search, season/status/grade filters, five sort orders, 25 per page.
  - Moderated song suggestions (off by default) with an approve → draft / decline queue.
- **Teacher, `/teacher/broadcast/[id]`**: private reviews (name, crawler name, class, rating, note, time), 50 per page, filtered by class, rating, status or written-only. Mark reviewed / hidden / new. Teachers see only their own classes; admins see all.
- **Student, `/crawler`**: the "📻 The Broadcast Room" panel shows the song, year and video link (link only, never embedded).
  - One final 1–5 rating with an optional 200-character note that only teachers read; after voting, the class average and vote count.
  - Optional suggestion form when the teacher turns it on.
- **No XP for music ratings** (policy unchanged; tested).
- OASIS privacy rules kept: comments never reach students or the projector; only active students in the active season can vote; the student id always comes from the session.

### Files
- `db/migrations/003_broadcast_room.sql`
- `src/lib/broadcast.ts`
- `src/app/actions/broadcast.ts`
- `src/app/teacher/broadcast/{page,client}.tsx` and `src/app/teacher/broadcast/[id]/page.tsx`
- `src/components/broadcast/{panel,forms}.tsx`
- `src/components/rating-distribution.tsx`
- `tests/broadcast.test.ts` (9 tests)
- Seed: `seedBroadcast` in `src/lib/seed.ts`. On a fresh demo database it adds 3 closed songs with fictional ratings.
- A new season now closes the previous season's open song (`createSeasonAction`). The suggestion toggle is stored as `broadcastSuggestions` in the settings config.

**Note on commit d1ad9fd:** the Milestone 1 report commit accidentally also included the first versions of `003_broadcast_room.sql`, `src/lib/broadcast.ts` and `tests/broadcast.test.ts`, because untracked files were picked up. They had no runtime effect: nothing imported them, and the hosted database does not have 003. The Milestone 2 commit completes them. History was left as is rather than force-pushed.

### Migration 003: approval needed before it is applied to the hosted Dungeon 404 database
It only **adds**; it changes no existing table or row:
- 3 new tables:
  - `broadcast_songs`, with a unique partial index for one open song per season;
  - `broadcast_ratings`, with primary key (song, student), rating 1–5 and note ≤ 200;
  - `broadcast_suggestions`.
- 6 indexes and 1 foreign key between the new tables.
- Row-level security enabled on all three tables, and `anon`/`authenticated` privileges revoked (the same posture as 001/002: only the server connection reads them).
- No changes to students, XP, settings rows, users or classrooms. The suggestion toggle defaults to off with no settings write.
- The hosted database does not get the 3 demo songs. Seeding only runs on a fresh database; you would add real weekly songs yourself.
- How it would be applied: the same procedure as 002.
  - One transaction with the migration advisory lock, a guard that 003 isn't already recorded, then `insert into schema_migrations`.
  - Before/after checksums of students, XP totals and settings.
  - `AUTO_MIGRATE` stays `false`.

### Tests run
- `npm test`: **50/50** on PGlite and **50/50** on a local Postgres 16. `tsc` is clean, and `next build` passes.
- Local browser run (Chromium, local Postgres, demo mode, fictional data), with no console errors:
  - nav link; archive (3 seeded songs); search "blue" and "highest rated, 7th grade";
  - teacher adds and opens a song; a student rates 4★ with a note and sees the class average; the note is not visible to that student or to another student;
  - a suggestion is sent → approved into a draft; the review is hidden → it shows under the "hidden" filter;
  - voting closed; a student who opens `/teacher/broadcast` is redirected to `/crawler`.
- Not tested on the hosted preview, because the hosted database has no 003.

---

## Sprint 3 · Milestone 1 — Hosted CFU activated

### Vercel environment (verified without reading any secret value)
- `ADMIN_PASSCODE`, `DEMO_PASSCODE` and `DATABASE_URL` are stored as *sensitive* for Production and Preview.
- `AUTO_MIGRATE=false` and `DEMO_MODE=true` apply to Production and Preview.
- On the redeployed preview, the admin demo card is shown *with* a passcode field, which only happens when `ADMIN_PASSCODE` is at least 12 characters. Every demo card asks for the demo passcode, so `DEMO_PASSCODE` is set.

### Database (Supabase `jlcadmjgqupqjjjfajma`, the only connected project; OASIS is untouched)
- **Before:** only `001_dungeon_core.sql`; 75 students, total XP 29,279, 3,426 XP events. Checksums of `students` and `settings` were recorded.
- **Migration `002_live_checkpoint.sql`** was applied in one transaction, holding the same advisory lock the app uses for migrations. It first checks this is the Dungeon 404 database and that 002 isn't already applied. The applied schema (columns, constraints, indexes) matches the locally tested schema exactly.
- **RLS** is on for every public table, and `anon` / `authenticated` have no grants on any of them.
- **Existing data is unchanged:** the `students` and `settings` checksums and the XP totals match the before snapshot.
- **Curriculum:** 115 lessons (G6 37 / G7 38 / G8 40), 464 questions and 468 revision records. The content checksums match a reference import made locally with the same code.
  - The bank was imported by the deployed app itself (`ensureCurriculum`, new). The first staff visit to `/teacher/cfu` runs the tested `seedCurriculum` under the seed lock; it is repeat- and concurrency-safe (regression test).
  - It was not sent through the database tool, because pasting about 760 KB of SQL would have risked transcription errors.
- `AUTO_MIGRATE` is still `false`.

### Deployed test (preview `feature/backend-stability`, real browser)
- **CFU flow passed:**
  - Teacher launched the Q1–Q3 set; a student answered with a server countdown and earned +2/+5 XP.
  - The projector showed no answer key or teaching point, and the student got 404 on the teacher view.
  - End + reveal worked, with a private set result.
  - A reflection earned +7 XP; moderation reached the projector; history showed the checks.
- **Test footprint (fictional data only):**
  - One test student, `QuantumOtter42`, earned 2 + 7 + 7 + 7 XP.
  - 4 checks remain in that class's history.
  - The demo reset clears both.
- **Access protections:**
  - Wrong demo passcode and wrong administrator passcode are refused, on the demo cards and on the ordinary staff form.
  - Signed out, `/teacher/cfu` redirects to sign-in and `/api/checkpoint` returns 401.
- **Gap found and fixed (c111aa1):** ordinary sign-in accepted the README's published demo passwords (`demo.teacher` and student code `4040`), bypassing `DEMO_PASSCODE` and `DEMO_MODE`. Deployed demo accounts now sign in only through the demo cards. Real accounts and local development are unchanged. The fix was re-verified on the preview.
- ⚠️ **Production (`main`) still has that bypass until this branch is merged** with your approval. Production and preview share the database.

### New environment for this work
A personal "Dungeon 404" Claude cloud environment allows exactly one extra host: the branch's stable preview URL. It was created with your approval so the preview could be browser-tested.

---

## Milestone 3 — Check for Understanding restored (Assignment 3)

Teacher-facing name: **Check for Understanding** (`/teacher/cfu`). Student-facing name: **Live Checkpoint** (panel on `/crawler`). Projector: `/display/checkpoint?c=<class>`.
The OASIS implementation was the reference throughout; nothing in OASIS was changed.

### What exists now
- **Curriculum bank.** The OASIS bank (`db/curriculum/OASIS_CFU_Question_Bank_All_Grades.json`, byte-identical, SHA-256 checked on import) plus the Grade 8 Day 15 observation cards and reviewed notes. That is 460 bank questions + 4 observation cards, across 115 lessons (G6 37, G7 38, G8 40). The import is repeat-safe and never overwrites teacher edits.
- **Teacher page.** Class tabs → world group → lesson. Each question card shows the private *When to use* teaching point, the key and per-answer diagnostics. Per-question launch with understanding thresholds; launching Q1–Q3 as an objective set (90 s); editing with stale-edit conflict detection (content edits flag the teaching point for review); a teaching-point editor with *mark reviewed*; archive/restore of questions and lessons; + Recheck / + Alternate / + Extra; ad-hoc Live Check / Live Poll (MC, True/False, short, confidence); and history with a round selector.
- **Live control.** A private roster with each student's answer. Private preview of accuracy and the 🟢/🟡/🔴 recommendation. End, Reveal (only after ending), Hide, Reopen (new attempt), Reset (new round) and Archive, for one question or the whole set. Reflection moderation: edit, approve, update, remove and clear board cards.
- **Rules carried over from OASIS.** Server-clock timers (30 s objective / 10 s confidence / 60 s reflection / 90 s set). Choices are shuffled once per launch, and scoring uses answer *content*. XP is automatic and once per question: +2 participation, +5 correct, and +5 for a reflection within 60 s. Accuracy counts submitted answers only. The projector and student payloads come from an allowlist with no names, no IDs, no teaching points, and no key until the check is ended and revealed.
- **Tests.** `tests/cfu.test.ts` has 10 tests. The full suite is 39/39 on PGlite and 39/39 on real Postgres 16. An end-to-end browser run against Postgres covered launching a set, a student answering Q1–Q3, the projector showing no key or teaching point, end + reveal, a reflection with the +7 XP total, moderation reaching the projector, and history.

### ⚠️ Action needed before CFU works on Vercel
**Migration `002_live_checkpoint.sql` has NOT been applied to the Dungeon 404 Supabase database** (`jlcadmjgqupqjjjfajma`). Production and previews share that database and have `AUTO_MIGRATE=false`, so until it is applied, `/teacher/cfu` and `/api/checkpoint` will return errors on deployments. The rest of the app is unaffected.
To apply it once approved, run `DATABASE_URL=<Dungeon 404 URL> npm run db:setup` from a trusted machine. That command applies 002 under the migration lock and imports the curriculum. It is additive only: new tables, and no changes to existing ones.

### Known gaps (documented in `docs/LIMITATIONS.md` and `FEATURE_PARITY.md` §1)
- Polling (3–4 s) replaces OASIS Realtime.
- History shows the latest 20 rows per class, with no paging controls.
- Lesson selection is kept in the URL, not in local storage.
- The OASIS True/False wording revision is not imported, because it is pending approval in OASIS.
- The UI is deliberately plain; the visual redesign is for ChatGPT Work. The only navigation change is one sidebar link plus a "Checkpoint Projector" link.

---

## Milestone 2 — OASIS feature parity audit (Assignment 2)

- `FEATURE_PARITY.md` compares every OASIS feature (read-only review of `kylegoshorn/theoasis` @ `14f73e6`) with Dungeon 404, with status marks and a recommended build order.
- **Biggest gaps:** CFU / Live Check plus the 460-question curriculum bank (now Assignment 3), weekly XP CSV import, the music rating feature, class display content (bell work and so on), grade leaderboards, weekly awards, and the timer.
- **At parity:** XP thresholds, keycards and their +100 bonus, project-help rules, the 26-seat room layout, and quick points.
- OASIS was not modified in any way: no commits, no database access, no deployments.

---

## Milestone 1 — Backend stability (Assignment 1)

### What was wrong
The Vercel runtime-error history (7 days) showed three error groups on `/`:
1. `password authentication failed` — a wrong `DATABASE_URL` password (fixed by the teacher earlier; none since).
2. `settings_config_check` violation — postgres.js double-encoded jsonb parameters (fixed on `main` in 78651a5; none since).
3. `duplicate key … app_users_username_ci (demo.overseer)` — **two serverless instances cold-started together and both ran migrate + seed.** Reproduced locally against real Postgres 16: with the old code, 2 of 3 simultaneous boots crashed.

The security review also found that **anyone visiting the public site could become administrator**, through the one-click "Enter as Admin" demo card or the admin password published in the README. The admin can wipe the demo and change game rules.

### What changed
- **Concurrency-safe, repeatable migrations and seeding** (`src/lib/db.ts`, `src/lib/seed.ts`):
  - `migrate()` runs in one transaction holding `pg_advisory_xact_lock(404001)`. It applies only files missing from `schema_migrations`. A failed migration rolls back completely, so it can be fixed and rerun.
  - `ensureSeeded()` holds lock 404002, rechecks under the lock and seeds at most once.
  - `syncContent()` (`npm run db:content`) and **Reset demo** take the same seed lock.
  - Multi-statement SQL now goes through `exec` (the simple protocol) on both drivers.
- **Administrator gate** (`src/lib/access-policy.ts`, wired into `src/lib/auth.ts` and `src/app/actions/auth.ts`):
  - On a deployment, admin sign-in (password or demo switch) also requires `ADMIN_PASSCODE` (≥12 characters).
  - With no passcode configured, admin access is **disabled** and the admin demo card is hidden.
  - Admin sessions are bound to the current passcode through an `httpOnly` cookie, so changing or removing the passcode signs every admin out.
  - Locally (`npm run dev`, tests) nothing changes.
- **Demo login hardening:**
  - The rate limit is now checked *before* the passcode.
  - The passcode is compared in constant time.
  - The cookie stores a hash, not the passcode.
  - `DEMO_MODE` now defaults to **off on deployments**; production already sets `DEMO_MODE=true` explicitly.
- **Other sign-in fixes:** staff login is also rate-limited per username, and expired sessions are pruned occasionally.
- **`/api/health`** reports database connectivity, applied migrations and seeded status. It shows no secrets.
- **Docs:** README, docs/SECURITY.md, docs/DEPLOYMENT.md, docs/LIMITATIONS.md and .env.example.

### Verification
- `npx tsc --noEmit` passes.
- `npm test` passes 29/29 on PGlite, and 29/29 against local Postgres 16 (`TEST_DATABASE_URL=…`).
- New tests in `tests/stability.test.ts`:
  - concurrent first boots (3 separate connections on real Postgres) seed exactly once;
  - repeated migrate, seed and content sync are no-ops;
  - a failed migration rolls back and can be retried;
  - demo-mode defaults, admin gate, admin-session binding, and constant-time and hashed secrets.
- Browser end-to-end (Playwright, production build):
  - The local smoke, teacher, loot and authorization scripts pass.
  - In simulated deployment mode without `ADMIN_PASSCODE`: the admin card is hidden and admin password login is refused, while teacher and student demos work.
  - With `ADMIN_PASSCODE`: a wrong or missing passcode is refused; the correct one reaches `/teacher/admin`.
- Supabase (`jlcadmjgqupqjjjfajma`): connected, migration `001_dungeon_core.sql`, seeded, RLS on every table, no `anon`/`authenticated` grants, 0 non-demo accounts.

### Action needed from the teacher before or when merging
1. In Vercel → dungeon-404 → Settings → Environment Variables, add **`ADMIN_PASSCODE`** (12+ characters, Production + Preview). Until then, **admin access is disabled** on deployments running this branch. Teacher and student demos are unaffected.
2. Recommended: set **`DEMO_PASSCODE`** too, so random visitors can't use the demo switcher.
3. Keep `AUTO_MIGRATE=false` on Vercel. Preview deployments share the production database.

### Not changed or still open
- The demo passwords in README stay public by design (fictional demo). On deployments they no longer grant admin.
- Login rate limits are keyed by the first `x-forwarded-for` value (Vercel sets it). That is fine on Vercel but spoofable behind another proxy.
