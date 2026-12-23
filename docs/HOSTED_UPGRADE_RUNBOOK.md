# Hosted database upgrade runbook (005 → 070)

> **Historical (superseded for the January launch, 23 Dec 2026):** production has since been upgraded to 22 migrations and converted (`prod:convert`). This runbook and the earlier activation steps must **not** be run again. The only remaining database change is 100–102, with `scripts/hosted-upgrade-launch.sh` in production mode: see `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`.
>
> **Sprint 19 note:** the simplest way to run this runbook is `bash scripts/activate.sh phase1 prepare`, then `phase1 migrate`, from any checkout. It checks out `181190b` into its own folder and runs this unchanged script from there. See [ACTIVATION.md](../ACTIVATION.md).
>
> **Sprint 18 note:** `staging` now includes migrations 011 and 012, which `hosted-upgrade.sh` does not approve. Run this runbook from commit `181190b`, for example with `git fetch origin && git checkout 181190b`, not from `staging` or `feature/curriculum-engine`. The script refuses those on purpose.

**Status: prepared, not applied.** Nothing in this document has been run against the hosted database. Every step that writes to it waits for the teacher's explicit approval. `AUTO_MIGRATE` stays `false`.

Applies to: Dungeon 404 Supabase project `jlcadmjgqupqjjjfajma` (us-east-1). It never applies to the OASIS project; `scripts/db.ts` refuses that project's connection string.

## 1. Verified hosted state (read-only checks, 14 Dec 2026)

Every check was a `SELECT`, run through the Supabase connector, plus the Supabase security advisor. Nothing was written.

| Check | Result |
|---|---|
| Server | PostgreSQL 17.12 |
| `schema_migrations` | 001, 002, 003, 004 only |
| Accounts | 77: 1 admin and 1 teacher, both `demo.*` usernames, plus 75 students. **0 non-demo staff accounts** |
| Students | 75 in 3 classrooms. Every name is a generated fantasy pair (e.g. "Tennyson Kettlecrank"); none fits another pattern |
| Pending-migration tables | none exist (no partial manual run) |
| Row-level security | enabled on every public table; 0 policies; **0 grants** to the Data API roles `anon`/`authenticated` |
| Supabase security advisor | 39 × "RLS enabled, no policy" (INFO). This is intended: the app connects as the database owner and the Data API is closed |
| Size | 16 MB; 85 audit rows, last activity 14 Dec 2026 02:27 UTC |
| Extensions | plpgsql, pg_stat_statements, uuid-ossp, pgcrypto, supabase_vault (Supabase defaults) |

**Conclusion:** the hosted database contains fictional demo accounts only.

**Vercel environment variables** (names and scopes only; no values were read or decrypted):
- `DATABASE_URL`, `ADMIN_PASSCODE` and `DEMO_PASSCODE` each exist once for Production and once for Preview. They were created together, so Production and every Preview **probably share this one database**.
- `DEMO_MODE=true` and `AUTO_MIGRATE=false` in both scopes.

## 2. Exactly what would be applied

All nine files are applied in one transaction, in filename order, from the `feature/launch-candidate` commit named in the approval request.

| File | sha256 (first 12) | What it changes on existing tables |
|---|---|---|
| 005_season_automation.sql | `45241b51b25d` | none (new tables reference `seasons`, `app_users`) |
| 006_classroom_quiet.sql | `c0d86b0c135a` | none (references `classrooms`) |
| 007_lesson_library.sql | `920a7f8f32ad` | none (references `classrooms`, `cfu_lessons`, `app_users`) |
| 008_bell_work.sql | `6f15c97e8bcd` | none (references `classrooms`, `seasons`, `students`) |
| 009_bell_attendance.sql | `5c022f278f58` | alters only tables created by 008 |
| 010_bell_grading.sql | `0e49a6d01948` | none (references `students`, `seasons`, `classrooms`) |
| 050_hall_of_legends.sql | `a4247b276b27` | none (references `students`, `xp_events`, `classrooms`) |
| 060_crawler_intake.sql | `c41a7aadb777` | **inserts** one `initial` enrollment row per existing student (75) |
| 070_account_security.sql | `087a416d058d` | **alters `app_users`**: 3 columns (`must_change_password` defaults to `false`) and 1 index |

The approval should name these hashes. Check them on the machine that runs the migration:

```bash
sha256sum db/migrations/0{05,06,07,08,09,10,50,60,70}_*.sql | cut -c1-12
```

The upgrade creates 29 tables, all with RLS on and Data API access revoked.

## 3. Risks: "additive" is not the same as "harmless"

| Risk | Why it matters here | Mitigation |
|---|---|---|
| **Table locks** | Adding a foreign key takes a SHARE ROW EXCLUSIVE lock on the referenced table (`app_users`, `students`, `classrooms`, `seasons`, `xp_events`, `cfu_lessons`). It blocks writes to that table until the transaction commits. 070 takes an ACCESS EXCLUSIVE lock on `app_users`, which also blocks reads, including every login. | Run in a quiet window with no class in session. Locally the whole run takes **0.3 s**; hosted, with network round trips, expect a few seconds. |
| **Lock waits** | If a long query is holding a lock (for example, a teacher's open export), the migration queues behind it, and new logins queue behind the migration. | Quiet window; demo only. If the run is still waiting after 60 s, press Ctrl-C. The transaction then rolls back completely. |
| **Shared Production/Preview database** | Production (`main`, older code) runs on the same database while it is upgraded, and keeps running on it afterwards. | Rehearsed: the old code ignores new tables and columns. Production does not need a redeploy. |
| **All-or-nothing batch** | One failing file rolls back all nine. | Intended. Nothing is half-applied. Fix, then rerun. |
| **No down-migrations** | Rolling back the schema destroys whatever the new features stored. | Back up first (§4). Prefer an app-only rollback (§8). |
| **Backfill** | 060 writes 75 rows. A second run is a no-op: the runner skips recorded files. | Post-check §7.5 compares the counts. |
| **Version gap** | The local rehearsal ran on Postgres 16; hosted is 17.12. | The migrations use plain DDL that behaves the same in 16 and 17. The restore test of a real hosted backup (§5) is the 17-specific check. |
| **Wrong tool** | The Supabase dashboard's migration tool and the connector's `apply_migration` record history in a different table. The app would then try to apply the files again and fail. | Use only `npm run db:migrate` (§6), which writes `schema_migrations`. |
| **Connection string** | Supabase's direct connection is IPv6-only unless you buy the paid IPv4 add-on. | Use the **Session pooler** string (port 5432) from the dashboard's Connect button. Do not buy the add-on. |
| **Secrets** | The connection string is a password. | Paste it only into your own terminal, never into chat, a file in the repo or a ticket. Clear it with `unset DATABASE_URL` afterwards. |

## 3a. One guarded script for §4–7 (Sprint 17)

`scripts/hosted-upgrade.sh` runs the whole procedure, with the same checks, and stops at the first mismatch:
- `prepare` is read-only on hosted. It runs the pre-check, then `pg_dump`. It restores the backup into a temporary local PostgreSQL 17 cluster that only listens on 127.0.0.1, compares a fingerprint, rehearses the nine migrations on the copy, runs the post-check, and confirms a repeat run applies nothing.
- `migrate` requires a successful `prepare` from the last 24 hours, and hosted data unchanged since that backup. You must type `MIGRATE jlcadmjgqupqjjjfajma` to continue. It then runs `npm run db:migrate` (the app's runner) and checks everything in §7 on hosted.

The fingerprint covers counts and md5 checksums of students, XP, inventory, achievements, live responses, content and the accounts themselves (including password hashes, so existing sign-ins keep working).

The connection string is entered at a hidden prompt, and the script refuses any project other than `jlcadmjgqupqjjjfajma` (and the OASIS project by name). It never prints or saves the string. Files go to `~/dungeon404-backups/run-*` with owner-only permissions. The script never runs `db:content` and never changes `AUTO_MIGRATE`.

Tested end to end on PostgreSQL 17.12 against a 001–004 stand-in database. Both phases passed, and the guards stopped on: data changed after the backup, the wrong project, and the OASIS project.

## 4. Backup procedure (the teacher, on a trusted computer)

The Supabase Free plan's automatic backups cannot be downloaded or restored to a point in time. Don't upgrade the plan for this; take your own backup.

1. Install a Postgres client of **version 17 or newer**, matching the hosted server. `pg_dump` refuses a newer server. On a Mac: `brew install libpq`.
2. In Supabase, open **Connect → Session pooler** and copy the connection string. Put it into the terminal only:
   ```bash
   read -rs DATABASE_URL && export DATABASE_URL   # paste, press Enter; nothing is echoed
   ```
3. Run the read-only pre-check and keep the output with the backup:
   ```bash
   psql "$DATABASE_URL" -X -A -F' ' -f db/ops/hosted-precheck.sql > precheck-$(date +%F).txt
   ```
   Expected: 001–004 only, `non_demo_users 0`, no new tables, no 070 columns, `tables_without_rls 0`, `data_api_grants 0`.
4. Take the backup:
   ```bash
   pg_dump "$DATABASE_URL" -Fc --no-owner --no-privileges --schema=public -f dungeon404-$(date +%F-%H%M).dump
   pg_restore -l dungeon404-*.dump | grep -c "TABLE DATA"    # expect 39
   ```
5. Keep the file off the repo and out of shared folders. It contains password hashes for demo accounts.

## 5. Restore verification (before migrating)

A backup only counts once it has been restored. Restore it into a **local** Postgres 17 database (Postgres.app or Docker `postgres:17`). Don't restore into a second Supabase project.

```bash
createdb d404restore
pg_restore --no-owner --no-privileges -d d404restore dungeon404-*.dump
psql -d d404restore -X -A -F' ' -f db/ops/hosted-precheck.sql > restore-check.txt
diff <(sed -n '/^t count/,$p' precheck-*.txt) <(sed -n '/^t count/,$p' restore-check.txt) && echo "restore matches"
```

Optional and recommended: rehearse on the restored copy with the real data shape.

```bash
DATABASE_URL=postgres://localhost/d404restore npm run db:migrate
psql -d d404restore -f db/ops/hosted-postcheck.sql
```

## 6. Migration execution (only after written approval)

1. Pick a quiet window, outside class hours.
2. Check out the approved commit and confirm the hashes (§2). Run `npm ci`.
3. In the same terminal as §4 (`DATABASE_URL` set, never `AUTO_MIGRATE`):
   ```bash
   npm run db:migrate
   ```
   Expected output: `Applied migrations: 005_season_automation.sql, …, 070_account_security.sql`. Running it a second time prints `(none pending)`.
4. Run `npm run db:content`. It adds any missing library entries and never overwrites existing ones.
5. Run `unset DATABASE_URL`.

## 7. Security verification and post-migration acceptance

Run `psql "$DATABASE_URL" -X -A -F' ' -f db/ops/hosted-postcheck.sql` and compare with the pre-check:

1. `schema_migrations` lists all 13 files.
2. `tables_without_rls`, `data_api_grants`, `policies` and `security_definer_functions` are all **0**.
3. `new_tables` is **29**.
4. The three `app_users` columns exist, and `forced_password_changes` is **0**: no account was locked out.
5. `open_enrollments` equals `students` (75).
6. Row counts **and** both md5 checksums are identical to the pre-check.

Also rerun the Supabase security advisor. Expect only INFO-level "RLS enabled, no policy" findings, now for 68 tables.

**Application acceptance**, on the launch-candidate preview (`docs/DEMO_SCENARIO.md` has the full walkthrough):
- `/api/health` returns `ok: true` and lists all 13 migrations.
- Admin, teacher and student demo sign-ins work. Pages that showed "Unavailable · migration … requires approval" now load: Bell Work, attendance, grading, Gemini, Canvas, reports, Lesson Library, quarter setup, roster import, recognition, season control.
- Production (`dungeon-404.vercel.app`) still loads, and demo sign-in still works there.
- Season Control shows automation **paused**. The external scheduler stays off.

## 8. Rollback plan

| Situation | Action |
|---|---|
| The migration errors | Nothing to do: the transaction rolled back by itself. The pre-check output is still valid. Report the error. |
| The new preview misbehaves after a successful migration | **App-only rollback:** keep using production or the previous preview (`feature/convergence`). Both run against the upgraded schema (rehearsed). No database change is needed. |
| Data damaged (not expected: the files only add) | Restore the §4 backup into the hosted project. Only the teacher does this, from their terminal, after a decision: `pg_restore --clean --if-exists --no-owner --no-privileges -d "$DATABASE_URL" backup.dump`. Then rerun the pre-check and compare. |
| A deliberate decision to return the schema to 004 | `db/ops/rollback-schema-to-004.sql`: one transaction, drops the 29 tables and 3 columns, and removes the 9 `schema_migrations` rows. **It permanently deletes data stored in the new features.** Tested locally: it returns to 001–004 with identical student/XP checksums, and a re-migration afterwards succeeds. |

## 9. Separating demo data from real classrooms, without buying anything

The current arrangement (one database for Production and every Preview, `DEMO_MODE=true`) is right for a demo. It is **not acceptable for real students**: every preview build of every branch could read and write their records.

| Option | Cost | Notes |
|---|---|---|
| **A. Keep `jlcadmjgqupqjjjfajma` as the demo database forever** | free | Recommended for testing, acceptance and IT reviews. Never put real students in it. |
| **B. A separate, district-owned database for real students** | free tier, or district-provided | Supabase's free tier allows a limited number of active projects (currently two per account). This organization's two are taken (`miller-bell-work` and this project), so a third needs a district-owned Supabase account, a district Postgres, or a paid plan. A district-owned account is better for ownership, retention and offboarding anyway. Must not be created without district approval (`docs/IT_TECHNICAL_SUMMARY.md`). |
| **C. Separate Vercel environment scopes** | free | Give Production its own `DATABASE_URL` (the real-student database). Previews keep the demo database. Previews then can never touch student records. This is a production environment-variable change and needs approval when the time comes. |
| D. A schema or table prefix in one database | free | Not recommended: one leaked connection string exposes both. |

Recommended path: A now; B + C together, only after district approval, with `DEMO_MODE` off for the real-student deployment.

## 10. Local dress rehearsal of this runbook (14 Dec 2026, Postgres 16)

| Step | Result |
|---|---|
| Built a 001–004 database with 75 fictional students (`scripts/legacy-schema-db.ts`) | 77 users, 0 non-demo |
| `hosted-precheck.sql` | 001–004 · no new tables · RLS/grants 0 |
| `pg_dump -Fc` → `pg_restore` into a second database | 39 table-data entries; identical row counts and checksums |
| `npm run db:migrate` | 9 files applied in 0.3 s; a second run applied none |
| `hosted-postcheck.sql` | 13 migrations · 29 new tables · security 0/0/0/0 · 0 forced password changes · 75/75 enrollments · counts and checksums identical |
| `npm run db:content` | OK |
| `rollback-schema-to-004.sql` | back to 001–004 · checksums identical · re-migration applied 9 |
| `scripts/rehearse-migrations.ts` (fresh, upgrade, failure, Bell Work history plus backup restore, concurrent) | 5/5 PASS |

## 11. Approval request

> Approve applying migrations 005, 006, 007, 008, 009, 010, 050, 060 and 070 (hashes in §2, from commit `<final launch-candidate commit>`) to the Dungeon 404 Supabase project `jlcadmjgqupqjjjfajma`. The teacher runs it from their own terminal, after a verified backup (§4–5), in a quiet window, using `npm run db:migrate`, and follows it with the read-only post-check (§7). `AUTO_MIGRATE` stays `false`. No other database configuration changes.

Until that approval, the hosted app keeps showing "Unavailable · migration … requires approval" for the new features. The legacy-schema crawl (`tests/legacy_schema_browser.py`) verifies that no page crashes in that state.
