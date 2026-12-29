# Database upgrade for the calendar release candidate: migrations 100 to 105

**Status: rehearsed on local, fictional PostgreSQL 17 only. Nothing here has been run against the hosted database, and nothing here authorizes it.** This branch (`feature/calendar-upgrade-tooling`) adds only the upgrade tool, its rehearsal, a read-only check and this document. It changes no application code, no migration and no existing script. It needs its own independent acceptance.

## 1. Why a separate tool is needed

| Existing tool | With the calendar candidate |
|---|---|
| `scripts/hosted-upgrade-launch.sh` (January launch) | **Refuses** the candidate checkout: "unapproved migration file(s) present: 103…". That is safe, and it stays unchanged. It applies exactly 100 to 102 |
| `scripts/d404-backup.sh` (encrypted backup) | **Works unchanged.** It reads whatever tables exist. Rehearsed on a used 28-file database with 105 tables: backup, restore, row-by-row comparison |
| `scripts/d404-restore-gate.sh` (restore check) | **Works unchanged** |
| `scripts/hosted-upgrade-calendar.sh` | **New**, derived from the launch script with the same safeguards. It finds the starting point itself |

| Starting point | What it means | What the new tool applies |
|---|---|---|
| 22 files | converted production database, 100 to 102 not applied (the last recorded state) | 100 to 105 in one transaction |
| 25 files | the January fallback is live and used | 103 to 105 in one transaction |
| anything else | partial, unknown or already 28 | nothing; it stops with a specific message |

## 2. The six migrations

100, 101 and 102 are byte for byte the approved files. 103 and 104 are unchanged since the calendar branch `35d7549`. 105 is new.

| File | SHA-256 | Creates | Changes to existing objects | Needs |
|---|---|---|---|---|
| `100_student_registration.sql` | `9f6c7ae7ddf6e47dabb31bbe1be7a110f4993b4877771707ada639932b3c80ac` | 2 tables | one check on `enrollment_history` becomes wider | 091 |
| `101_academic_calendar.sql` | `b9e8b8bd27cbd28c10ba6e42a2af7740e115a035317c098ea02c5c3c9338a3ed` | 2 tables | none | 100 |
| `102_cookbook.sql` | `14ae44f0e40f4bea669b9f9ac1aabb61e3c5385defbd0563ab5788e496c45db5` | 5 tables | none | 101 |
| `103_school_day_scopes_and_school_years.sql` | `137bc5cec317304a31eedb0abc51d1218c0c3adb50fcbd274c21a46a19379b2b` | `academic_day_overrides`, `academic_school_years`, `academic_year_quarters` | none | 011 |
| `104_pacing_calendar.sql` | `5f9036b4ea8ad88042c0720560b46b5866f2e20ddb6f73191f02a6c7063613eb` | `pacing_calendar_changes`, `pacing_class_makeups` | none | 011 |
| `105_day_closures_and_class_makeups.sql` | `d16c5f41034a61dbab32cf90e3fb03549e567fce91fe8cddde626d81dba58ec1` | `bell_day_closures`, `bell_day_closure_rows` | two empty columns on `pacing_class_makeups` (`prepared_at`, `bell_session_id`), a table that 104 creates | 104 |

- Together: 16 new tables. The database grows from 89 tables (22 files) or 98 (25 files) to 105. No existing row is changed, moved or filled in.
- All new tables have row-level security on, no policies and no Data API grants, like every other table.
- Every file is recorded once in `schema_migrations`; the runner never runs one twice.

## 3. Procedure (only after separate, explicit authorization by the teacher)

Same order as `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`, with `scripts/hosted-upgrade-calendar.sh` in place of the launch script. The teacher runs every hosted step on their own Mac.

| Step | Command | Writes to the hosted database? |
|---|---|---|
| 1 | `production-preflight` | no |
| 2 | mount the encrypted vault, then `production-prepare` with `ACK_ACCOUNTS`: a new verified encrypted backup, then the whole upgrade, rollback and forward recovery on a private copy inside the vault | no |
| 3 | `production-migrate`, after typing the confirmation it asks for | **yes**, one transaction |
| 4 | `production-verify` | no |
| 5 | `rollback-check` | no |

- An independent read-only cross-check is `db/ops/calendar-preflight-readonly.sql`. The expected values are written at its end.
- A backup taken for the January launch cannot be reused: the receipt is bound to the number of files and to the current contents.
- Migrate first, then deploy the application. The older application works on the upgraded database.

## 4. What was rehearsed

`scripts/rehearse-hosted-upgrade-calendar.sh`, PostgreSQL 17.12, fictional data: **127 passed, 0 failed.**

- From 22 files and from 25 files with January data in use; every earlier table compared row by row.
- Interrupted before the commit (nothing applied, a new run continues) and after the commit (verified, not applied twice).
- Repeat runs refused; wrong confirmation, old or foreign backup, changed data, wrong vault, demo accounts, missing marker, partial histories: all refused without a change.
- Rollback in order, and forward again; refused rollbacks leave the data intact.
- Backup, restore and comparison of a used calendar database.
- **The January fallback on the upgraded database:** the unchanged code of `e614036bc4b8` passed 37 classroom test files (registration, Bell Work, approved times, all 295 preparation-order and 257 opening cases, calendar, pacing, Cookbook, grading, export, XP) on PostgreSQL 17 with 103 to 105 applied. It ignores the new tables.
- Independent migration probe, extended by 105: from the frozen January state forward, repeat, rollback 105, 104, 103, forward again; the contents of every earlier table stay identical, and a rollback with data is refused.

**Limit:** the rehearsal ran on Linux. Only macOS's report about the encrypted disk image was imitated. The first run on the teacher's Mac must therefore be the rehearsal, not the hosted upgrade.

## 5. If something goes wrong

1. **Application problem after the upgrade:** put the previous application back (Vercel Instant Rollback). Do not touch the database. The January fallback runs on the 28-file database and ignores the new tables. What it does not know until the calendar version returns:
   - days set Off, delayed or normal for one grade or one class (the bell times and lesson dates already written stay);
   - Bell Work that was taken back for an Off day. It is kept in `bell_day_closures` and returns only through the calendar version;
   - a makeup for one class only, if it is planned but not prepared yet.
2. **The migration stops:** it is one transaction. Run `production-migrate` again; it sees by itself whether nothing or everything was applied.
3. **The new tables must go, and are still empty:** `rollback-check` must say SAFE. Then `db/ops/rollback-105.sql`, `rollback-104.sql`, `rollback-103.sql`, and only if January data is also empty `rollback-100-102.sql`. In this order.
4. **The new tables hold data:** all rollback files refuse. Keep the tables, use step 1, correct the application and deploy it again.
5. **Restoring a backup** is the last resort. It loses everything students did since. Only with `scripts/d404-restore-gate.sh` passing first.
