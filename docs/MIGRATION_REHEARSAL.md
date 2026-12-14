# Migration rehearsal and release procedure

**Status:** rehearsed locally only. **Nothing has been applied to the hosted database.** Hosted Supabase still has 001–004. `AUTO_MIGRATE` stays `false`, and the external season scheduler stays inactive.

## 1. Inventory and ordering

| File | Adds | Depends on | Hosted |
|---|---|---|---|
| 001_dungeon_core | Core schema; RLS on all tables; Data API revoke | — | applied |
| 002_live_checkpoint | Live Checkpoint (CFU) | 001 | applied |
| 003_broadcast_room | Broadcast Room | 001 | applied |
| 004_weekly_xp_import | `student_code`, weekly XP import, `app_secrets` | 001 | applied |
| 005_season_automation | `season_calendars`, `season_deliveries` | 001 | **pending** |
| 006_classroom_quiet | `classroom_presentation` | 001 | **pending** |
| 007_lesson_library | Lesson Library, classroom display, schedules | 001 | **pending** |
| 008_bell_work | Bell Work sessions, roster snapshots, responses and revisions | 007 | **pending** |
| 009_bell_attendance | Attendance, check-ins, makeups, technical problems, recap | 008 | **pending** |
| 010_bell_grading | Grading policies, evaluations, weekly grades, review flags, Gemini batches/suggestions, Canvas export log | 008, 009 | **pending** (Convergence) |
| 050_hall_of_legends | Recognition, awards, showcase | 001 | **pending** |
| 060_crawler_intake | Enrollment history, contacts, roster imports, quarter plans | 001, 004 (`student_code`) | **pending** |
| 070_account_security | `app_users`: `short_code_seen_at`, `must_change_password`, `credential_changed_at` (3 columns, no rewrite of existing rows) | 001 | **pending** (Convergence) |

**Reserved ID blocks:**
- 007–049: Intelligent Classroom / Bell Work (ChatGPT Work).
- 050–059: recognition.
- 060–069: crawler intake.
- 070–079: account security.

Applied files are never renamed. The runner (`migrate()` in `src/lib/db.ts`) applies files in filename order, records each by name in `schema_migrations`, and serializes concurrent runs with an advisory lock.

All pending migrations are **additive**: they only create tables, indexes and (070) nullable/defaulted columns. 060 also backfills one `initial` enrollment row per existing student. None of them update or delete existing rows.

## 2. Rehearsal results (local Postgres 16, fictional data)

Command: `REHEARSAL_DATABASE_URL=postgres://postgres@127.0.0.1:5499/postgres node --experimental-strip-types scripts/rehearse-migrations.ts`. The script refuses any host other than localhost. Each scenario runs in a throwaway database that simulates Supabase's `anon`/`authenticated` default grants.

| Scenario | Result |
|---|---|
| Fresh install (001→060 + seed) | PASS · 8 migrations · 75 fictional students · RLS on every table, 0 Data API grants |
| Upgrade from hosted state: 001–004 + seed → 005/006 → 050 → 060 | PASS · students, XP events, inventory, achievements, lifetime XP and student codes identical before/after · 75 enrollments backfilled · repeat run applied 0 · RLS/grants clean |
| Repeat execution | PASS · 0 files applied on the second run |
| Failed migration (a 069 file errors midway) | PASS · the whole pending batch (060 + the bad file) rolled back; no half-made tables; after removing the bad file, the next run applied 060 |
| Concurrent runs | PASS · 8 + 0 applications; the lock serialized them |
| Full test suite on real Postgres (`TEST_DATABASE_URL`) | PASS · 141/141 |

The same checks run on every `npm test` in embedded Postgres (`tests/migrations.test.ts`).

### Convergence re-run (all 13 migrations, `feature/convergence`)

| Scenario | Result |
|---|---|
| Fresh install (001→070 + seed) | PASS · 13 migrations · 75 fictional students · RLS on every table, 0 Data API grants |
| Upgrade from hosted state: 001–004 + seed → 006 → 009 → 010 → 050 → 060 → 070 | PASS · students, XP events, inventory, achievements, lifetime XP and student codes identical · 75 enrollments backfilled · repeat run 0 · RLS/grants clean |
| Failed migration (a 069 file errors after 050) | PASS · the pending batch (060 + 070 + bad file) rolled back; the fixed run applied 060 and 070 |
| **Bell Work history** (new): Bell Work at 009 with responses, a revision, an absence, one student moved and one deactivated → upgrade to 070 | PASS · checksum of every response (text, times, revision, status, deadline) unchanged · roster, revision and attendance counts unchanged · grading works on the old records, and moved/deactivated students stay in their original class's ledger · repeat 0 · RLS/grants clean |
| **Backup and rollback** (new): `pg_dump -Fc` before the upgrade, `pg_restore` into a new database | PASS · restored database is the 009 state (no 010 tables) with an identical Bell Work checksum |
| Concurrent runs | PASS · 13 + 0 |
| Full test suite on real Postgres (`TEST_DATABASE_URL`) | PASS · 168/168 |

### Launch-candidate re-run (Sprint 16, 14 Dec 2026)

| Scenario | Result |
|---|---|
| `scripts/rehearse-migrations.ts` (fresh, staged upgrade, failure, Bell Work history plus backup/restore, concurrent) | 5/5 PASS |
| Runbook dress rehearsal on a 001–004 copy: `db/ops/hosted-precheck.sql` → `pg_dump -Fc` → `pg_restore` → `npm run db:migrate` → `db/ops/hosted-postcheck.sql` → `npm run db:content` → `db/ops/rollback-schema-to-004.sql` → re-migrate | PASS. 9 files in 0.3 s; counts and md5 checksums of students and XP identical throughout; security 0/0/0/0; rollback returned to 001–004 and re-migration succeeded |

The hosted procedure now lives in **docs/HOSTED_UPGRADE_RUNBOOK.md**, which supersedes §4 below. Hosted is Postgres 17.12; these rehearsals ran on 16.

## 3. Important behaviors and rollback limits
- **One transaction per run.** If any file fails, *every* file pending in that run is rolled back, including earlier ones that succeeded. This is safe: nothing is half-applied. Fix the file and run again.
- **No down-migrations.** Rollback means restoring a backup. The pending files are additive, so the app code of the previous release keeps working against the newer schema. Rolling back the *app* is therefore safe without rolling back the database.
- **Order constraint:** 060 needs 004. Applying 060 before 005/006/050 also works, since there is no cross-dependency, but follow filename order.
- **Backfill:** 060 records every current student's class as their first enrollment. Students created later by the demo seed get that row lazily, the first time they are moved or deactivated.
- **Intelligent Classroom:** 007–010 sort before 050/060/070 and were rehearsed together (above). 010 needs 008 and 009. 070 is independent of the others.
- **Bell Work achievements** are inserted by the app (status `review`), not by a migration, so a demo reset or a new install keeps them.

## 4. Release procedure (for when you approve hosted migrations)
1. **Approve** the list: 005, 006, 007, 008, 009, 010, 050, 060, 070 (all rehearsed together).
2. **Back up first.** On Supabase, confirm a recent automatic backup exists, or take a manual backup or `pg_dump` and keep it outside the project. Note the time.
3. **Rehearse on a copy.** Restore the backup into a local or branch database, run `scripts/rehearse-migrations.ts`-style checks or `npm run db:migrate` there, and open the app against it.
4. **Apply on hosted** in a quiet window with `npm run db:migrate` (`scripts/db.ts`, which refuses the OASIS project) using the Dungeon 404 connection string *from your own terminal*. Do **not** turn on `AUTO_MIGRATE`.
5. **Verify** with read-only checks:
   - `select name from schema_migrations order by name;`
   - Security (should return no rows for each query):
     ```sql
     select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='public' and c.relkind='r' and relname<>'schema_migrations' and not relrowsecurity;
     select table_name, grantee from information_schema.role_table_grants
       where table_schema='public' and grantee in ('anon','authenticated');
     ```
   - `/api/health` lists the new migrations, and the new pages load.
6. **Keep the external scheduler off.** In-app automation stays paused until a teacher unpauses it in Season Control (AUTOMATION_PLAN.md).
7. **If something fails:** the run rolled back on its own (§3). Leave the app as it is, since it degrades gracefully when tables are missing, and investigate. Restore the backup only if data was damaged, which these additive migrations cannot do.
