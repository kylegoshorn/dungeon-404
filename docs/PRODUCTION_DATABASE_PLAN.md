# Production database plan (zero-cost)

**Status (15 Dec 2026): plan and local rehearsal only.**
- Nothing hosted has been created, converted, rotated or changed.
- Every step marked ⛔ waits for the teacher's explicit approval.

**Budget:** $0/month, paid by the teacher personally.
- The district is comfortable with use "in the same manner" as OASIS.
- The district does not own or fund the app.

**Out of scope:**
- No paid tiers, no domain purchase, no paid add-ons.
- No extra accounts to get around provider limits.
- No changes to Miller Bell Work, OASIS, Miller Derby or Miller Compass.

Capacity estimates and monitoring are in [FREE_TIER_CAPACITY.md](FREE_TIER_CAPACITY.md). Backups are in [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md).

## 1. The constraint that decides the design

The teacher's Supabase account already has **two active Free projects**: *Dungeon 404* (`jlcadmjgqupqjjjfajma`) and *Miller Bell Work*. Two is the Free plan's limit.

A separate free production project in Supabase would therefore need one of three things. All three are ruled out:
- pausing Miller Bell Work, which must not be touched;
- a paid plan, which is not $0;
- a second account, which is circumvention and not allowed.

So **the existing Dungeon 404 project must become production** (Option A), or a different free provider is needed (Option B).

## 2. Verified free-tier facts (provider docs, read 15 Dec 2026; re-check the live pages before launch)

| | Supabase Free | Vercel Hobby | Neon Free (Option B candidate) |
|---|---|---|---|
| Size / usage | 500 MB database per project (**read-only** above it); 5 GB uncached egress | 1M function invocations, 1M edge requests, 4 h Active CPU, 100 GB transfer per month | 100 projects; 100 CU-h compute per project per month; storage per project quoted as 0.5–1 GB (sources disagree: verify) |
| Inactivity | **Paused after 7 days** of low activity. Warning email about a week before. Resume from the dashboard within **90 days**; data kept. | none | Compute scales to zero after 5 min and resumes on the next query; the data is not paused. |
| Backups | **None on Free** (daily backups start at Pro). Supabase advises free projects to export regularly. | n/a | Short restore history on Free (verify) |
| Billing risk | none: Free cannot be billed | none: Hobby cannot be billed; over-limit features **pause** for up to 30 days | none on Free |
| Terms | Free plan; student-data suitability is a district question | **"Non-commercial personal use only"**; the commercial definition includes gain by "a paid employee" | New account and processor; needs district acceptance |

**Action before launch (free):**
- Email Vercel Support from the Hobby account.
- Describe the use: a teacher's personally funded, no-revenue classroom tool for their own students.
- Ask for written confirmation that Hobby is acceptable.

The documentation does not settle it, and community threads about education use show no official ruling.

If Vercel says no, these are the free alternatives to evaluate. **No accounts are to be created without approval.** Each needs a hosting adapter, not database changes:
- Netlify Free;
- Cloudflare Workers Free with the OpenNext adapter.

## 3. Options compared

| | **A. Existing Supabase project becomes production** | B. Another free hosted PostgreSQL (e.g. Neon) | C. Local development plus limited staging |
|---|---|---|---|
| Cost | $0 | $0 | $0 |
| New accounts | none | **one new provider account (approval)** | none |
| Compatibility | identical; it is the tested engine | standard PostgreSQL; the app needs only `DATABASE_URL`, and migrations already handle missing Supabase roles | identical (PostgreSQL 17 on the Mac, or the embedded database) |
| Weak points | 7-day pause during long breaks; no platform backups (our `pg_dump` routine covers it); staging loses its hosted demo database | another processor for the district; small free storage (enough); history and backups need verification | staging shows an explicit **"Database not connected"** page, never another database |
| Effort | small: one rehearsed command (35/35 local checks) | medium: account, restore, verification, district paperwork | small: delete one Preview variable |

## 4. Recommendation: **A + C**; B only as an optional later addition

1. **Before conversion**, finish all hosted acceptance testing on today's fictional data: Phase 2, then CLASSROOM_ACCEPTANCE_TEST.md §18.
2. **Convert the existing project to production** (§5). This is the only $0 path that needs no new account.
3. **Staging and previews then run without a database** (Option C): the app shows "Database not connected" and never falls back to anything else. Development and regression testing use local PostgreSQL 17 on the Mac. All 200 automated tests already run without a hosted database.
4. **Optional, approval only:** if hosted fictional staging is needed again, a Neon Free project could be a fictional-only staging database. Production stays on Supabase.

## 5. Option A conversion procedure (rehearsed locally; run only with explicit approval)

| # | Step | Who | How |
|---|---|---|---|
| 0 | Phase 2 (011 + 012) and then, with its own approval, Phase 3 (013 + 014, `docs/ACTIVATION_PHASE3.md`) applied by the activation helper (17 migrations, so the conversion produces a minimized database); hosted acceptance complete; release commit chosen | Teacher | ACTIVATION.md; CLASSROOM_ACCEPTANCE_TEST.md §18. The conversion **refuses while any migration is pending**. It never applies schema changes to an existing database itself. |
| 1 | **Verified demo backup** | Teacher (Mac) | BACKUP_AND_RECOVERY.md §1–§2, label `pre-release`. Keep it for 30 days. |
| 2 ⛔ | **Remove database access from every non-production deployment** | Teacher (Vercel) | Settings ▸ Environment Variables: delete the **Preview** `DATABASE_URL`, `DEMO_PASSCODE` and `ADMIN_PASSCODE`, and untick *Preview* on `DEMO_MODE`. Staging and previews show "Database not connected" after their next build. Older builds still hold the old password, which step 3 invalidates. |
| 3 ⛔ | **Rotate the database password** | Teacher (Supabase) | Project Settings ▸ Database ▸ **Reset database password**. Generate a password and store it only in a password manager. Every old connection string stops working at once, including those in historical preview builds. |
| 4 ⛔ | **Clean production state** | Teacher (Mac) | Run `npm run prod:plan` first (read-only): it lists every table and row count that will be removed. Then run `npm run prod:convert` with `DEMO_MODE=false`, `CONFIRM="CONVERT jlcadmjgqupqjjjfajma"` and the four `INIT_…` names (§7). |
| 5 | Schema installed and verified | (tool) | All 15 migrations kept. RLS is forced on every table, the migration ledger included, and Data API grants are revoked. The tool refuses to finish otherwise. |
| 6 | Required content only | (tool) | Settings row, content library, CFU curriculum. No seasons, classes or students. The 6 Bell Work achievements stay unpublished at 0 XP with no reward. |
| 7 | Production-only accounts | (tool) | One administrator and one teacher, `is_demo=false`, scrypt-hashed temporary passwords shown once, change required at first sign-in. All demo accounts and sessions are removed. |
| 8 ⛔ | **Production variables** | Teacher (Vercel) | *Production scope only*: `DATABASE_URL` (new password, Transaction pooler, port 6543); `DEMO_MODE=false`; `AUTO_MIGRATE=false`; a **new** `ADMIN_PASSCODE` of 20+ random characters. `DEMO_PASSCODE` **deleted**. |
| 9 ⛔ | Production deployment | Teacher | Redeploy production, or fast-forward `main` to the approved commit. Then run §9. |
| 10 | Future development and testing | Everyone | Local PostgreSQL 17 or the embedded database. Never production. |

**Session secrets:**
- Sign-in sessions are random tokens stored only as SHA-256 hashes. The conversion deletes them all.
- With 013 + 014 applied, conversion also removes the legacy-identity opt-out (`identity_policy`), all East Time teams, teachers, members, reports and notifications, disables East Time mail and rotates its HMAC key. The structured-name columns and the `team_teacher` role remain for real use (`tests/production-minimization.test.ts`).
- The administrator cookie is bound to `ADMIN_PASSCODE`, so a new passcode ends every admin session.
- The Weekly XP preview signing key (`app_secrets`) is regenerated.
- The app has no other secret.

## 6. What the production tool refuses (all tested)

`npm run prod:*` (`scripts/production-db.ts`, `src/lib/production.ts`) refuses to proceed when any of the following holds:
- no `DATABASE_URL`;
- the OASIS project;
- `DEMO_MODE` not explicitly `false`;
- `AUTO_MIGRATE=true`;
- the wrong confirmation phrase;
- any real (non-demo) account present during a conversion;
- a conversion while any migration is still pending (Phase 2 must be applied first, by the activation helper);
- a database already marked production;
- `init` on a database that is not empty;
- usernames that are invalid, start with `demo`, or are the same for admin and teacher.

**Marker and permanent guards:**
- On success the database gets a **production marker**: a comment on the `settings` table. Settings edits do not remove it, and backups and restores carry it.
- From then on, `seedAll`, `wipeAll`, the admin's *Reset demo*, `db:seed` and `db:setup` refuse or do nothing on that database and on any restored copy.

The same guards also stop fictional seeding on any database that holds even one real account.

## 7. Empty-database initialization (new project, disaster recovery, or Option B)

```bash
export DEMO_MODE=false INIT_ADMIN_USERNAME=… INIT_ADMIN_NAME="…" INIT_TEACHER_USERNAME=… INIT_TEACHER_NAME="…"
read -rs DATABASE_URL && export DATABASE_URL     # paste the Session pooler string; nothing is echoed or stored
npm run prod:init
```

The command:
- applies all migrations;
- inserts the default settings;
- loads the content library and curriculum;
- creates the two accounts with change-at-first-sign-in;
- regenerates server secrets;
- locks down the Data API;
- marks the database production.

Re-running it is safe: it only adds missing library entries and creates no accounts.

Afterwards:
- Store the two temporary passwords (shown once) in a password manager.
- Then run `clear && history -c`.

Rehearsed on PostgreSQL 17 (`scripts/rehearse-production.sh`):
- 15 migrations, 1 settings row, library loaded;
- 0 students, classes, seasons and demo accounts;
- RLS on every table, 0 Data API grants;
- a second run creates nothing.

## 8. Credential rotation procedure (no credential values appear anywhere)

Run it at conversion (§5 steps 3 and 8), whenever a credential may have been seen, and at least once a year.

1. Back up and verify (BACKUP_AND_RECOVERY.md).
2. **Supabase database password:** Project Settings ▸ Database ▸ Reset database password ▸ generate ▸ copy straight into the password manager.
3. **Vercel:** edit `DATABASE_URL`, **Production scope only**, with the new pooler string. Confirm Preview has no `DATABASE_URL`.
4. **Admin passcode:** `openssl rand -base64 24`, then set `ADMIN_PASSCODE` (Production only). All admin sessions end.
5. **Redeploy production.** Environment changes apply only to new deployments.
6. **Passwords:**
   - Teacher and administrator change their own on *Account*.
   - Student codes: *Security ▸ Replace codes* when needed. They are shown once and stored hashed.
7. **Check:**
   - `/api/health` reports connected;
   - an older preview build can no longer reach the database;
   - the Supabase security advisor shows only "RLS enabled, no policy".
8. Write the **date** of the rotation in HANDOFF.md, never the values.

The app does not use Supabase API keys or the JWT secret. It connects server-side only, and the Data API exposes no table. Rotating those is optional.

The assistant's Supabase and Vercel connectors have account-level access. After conversion, decide whether to keep them connected. The standing rules already forbid using them to change production.

## 9. Post-checks after conversion or initialization (read-only)

1. `npm run prod:check` should show:
   - `"marked": true`;
   - 15 migrations;
   - `demoAccounts: 0`, `students: 0`;
   - `tablesWithoutRls: []`, `dataApiGrants: 0`;
   - `publishedBellAchievements: 0`;
   - both staff accounts with `mustChange: true`.
2. Supabase ▸ Advisors ▸ Security shows only "RLS enabled, no policy".
3. Production `/api/health` reports `connected` with 15 migrations. A preview or staging URL shows **Database not connected**, and its `/api/health` says `not configured`.
4. Sign in as the teacher: you are sent to *Account* to change the password, and the sign-in page shows no demo cards.
5. Take the first production backup and verify it.

## 10. Production security checklist (before real enrollment)

| Requirement | How it is met | Evidence |
|---|---|---|
| Previews cannot access real records | No Preview `DATABASE_URL`, plus password rotation (§5 steps 2–3). "Database not connected" page; no fallback to another database. | Unit test; hosted check §9.3 after conversion |
| Old credentials invalidated | Password reset; all sessions deleted; new `ADMIN_PASSCODE`; app secret regenerated | Rehearsal 35/35; hosted check §8.7 |
| Authentication stays enabled | Unchanged: rate limits, lockouts, admin passcode gate, demo accounts blocked from password sign-in on deployments | 199 tests pass |
| No real data in GitHub | `.gitignore` now blocks dumps, exports, `.xlsx`/`.xls`, `backups/` and `exports/`; the real pacing workbook stays outside the repository | `git ls-files` shows none |
| Private teacher information protected | Real names and notes appear only on staff pages; the projector renders public fields only | Sprint 19 leak checks |
| Sign-in codes hashed | scrypt (N = 16384); shown once | Tests and the rehearsal hash check |
| Database access server-side only | No Supabase client keys in the app; no public database variables | Code review |
| RLS and restricted Data API | The tool enforces and verifies RLS on every table and 0 `anon`/`authenticated` grants | Rehearsal; hosted advisor today: INFO only |
| Production secrets isolated | Production-scoped variables only; Preview has none after §5 step 2 | Hosted check §9.3 |
| Per-student deletion | Administrator-only CLI with preview, typed confirmation, verified-backup requirement, re-import and restore protection (STUDENT_DATA_RETENTION.md) | 5 unit tests; backup rehearsal 42/42 (fictional data) |
| **Still open** | District approval of the student-data workflow and the retention values (STUDENT_DATA_RETENTION.md §6); Vercel's written Hobby answer (§2) | — |

## 11. Retention and deletion

- Retention defaults and the backup schedule are in BACKUP_AND_RECOVERY.md §6. The district must confirm the period.
- The app deactivates students in normal use. District-required deletions follow **STUDENT_DATA_RETENTION.md**, administrator only. The procedure is: verified backup (receipt under 24 h old, same database), read-only preview, typed confirmation phrase, a single transaction, a hashed ledger, and an import block on the deleted ID.

## 12. Rollback

- **App:** Vercel Instant Rollback to the previous production deployment (recorded in HANDOFF.md).
- **Conversion:**
  - Before real students exist, the project can return to the demo by restoring the step 1 backup. This needs approval; see BACKUP_AND_RECOVERY.md §5.
  - After real students exist, never restore the demo over it.
- **Migrations:** additive. `db/ops/rollback-curriculum-011-012.sql` removes 011/012 tables only while they are empty.

## 13. Open questions

1. Vercel's written answer on Hobby for this use (§2).
2. District confirmation of the retention period and of who handles deletion requests.
3. Whether the repository should become private before real use. It holds no real data either way.
4. Later, and only with approval: whether a Neon Free fictional staging database is wanted (§4.4).
