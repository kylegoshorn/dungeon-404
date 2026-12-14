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
