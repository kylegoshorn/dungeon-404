# HANDOFF — Dungeon 404

Running log for whoever picks this up next (Claude Code, ChatGPT Work, or the teacher).
Newest milestone first. Dungeon 404 is an independent experiment; **OASIS is read-only reference material and is never modified.**

## Branches
| Branch | Purpose |
|---|---|
| `main` | Deployed to production (`dungeon-404.vercel.app`). Do not merge into it without the teacher's approval. |
| `feature/recovered-crawler-art` | ChatGPT Work's painted-art integration (4 commits). Preserved unchanged. |
| `feature/backend-stability` | Built on top of the art branch: backend stability → feature-parity audit → CFU restoration. Every push gets a Vercel *preview* deployment. |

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
