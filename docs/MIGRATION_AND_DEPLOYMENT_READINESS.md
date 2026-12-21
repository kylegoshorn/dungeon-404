# Migration and deployment readiness · January release candidate

Branch: `feature/january-release-candidate`. Last updated: 21 December 2026.

**Status: migration numbering and hosted release readiness are BLOCKED** until an authorized read-only check of the persistent database's migration history is done. Everything below was done on isolated, throwaway PostgreSQL 16 and PGlite only. This work did not access or change any hosted database.

## 1. Filename collision found during integration

| Source checkpoint | File | Purpose |
|---|---|---|
| Authentication `b59c065` | `080_student_pin_policy.sql` | Six-digit PIN policy columns (`app_users.pin_six_digit_at`) |
| Ascension `1806d75` | `080_ascension_progression.sql` | `ascension_progress`, `ascension_events` |
| Ascension `1806d75` | `081_ascension_row_security.sql` | Row security for the two Ascension tables |

The runner (`src/lib/db.ts → migrate`) applies files in lexical order and records each **full filename** in `schema_migrations`. Two `080_` files would still both run, but in an order that depends on the filename, which makes upgrades order-dependent. The integration plan reserves `090`/`091` for Ascension.

## 2. What the release candidate does (provisional)

* The Ascension files were renamed with `git mv` to `090_ascension_progression.sql` and `091_ascension_row_security.sql`. Their content is unchanged byte for byte.
* `080_student_pin_policy.sql` keeps its name.
* `src/lib/db.ts` exports `RENAMED_MIGRATIONS`. Before it applies anything, `migrate()` checks whether `schema_migrations` already records `080_ascension_progression.sql` or `081_ascension_row_security.sql`. If either is recorded, it **stops with an error and changes nothing**, so the database is never upgraded under a guessed name. Section 6 explains what to do then.
* No applied migration was renamed. No migration content changed, and no migration is destructive.

## 3. Evidence about persistent databases (no new access)

| Database | Evidence | Applied set (as recorded in evidence) |
|---|---|---|
| Hosted Supabase project used by Vercel Production **and** Preview (one shared `DATABASE_URL`) | `docs/HOSTED_UPGRADE_RUNBOOK.md` read-only checks (14 Dec) and the staging Phase 1 record (15 Dec, re-verified: 13 migrations, 68 tables with row security) | `001`–`010`, `050`, `060`, `070` |
| Same | Vercel project setting `AUTO_MIGRATE=false` for Production and Preview (plain value, last changed about 13 Dec, before any Ascension or authentication preview existed). Preview deployments do not migrate when `AUTO_MIGRATE` is not `true`. | Indirect: Ascension and authentication previews could not have applied `080`/`081` |
| Local and CI databases | Throwaway; recreated on every run | Not persistent |

**Conclusion:** the evidence strongly suggests that neither `080_ascension_progression.sql`, `081_ascension_row_security.sql` nor `080_student_pin_policy.sql` has been applied to any persistent database. However, this has **not been directly verified** after 15 December. A teacher or an administrator could have run a migration by hand. Until the query below is run with authorization, the numbering stays provisional.

## 4. Databases that require inspection

1. The hosted Supabase database behind the Vercel `DATABASE_URL` (Production and Preview share it).
2. Any other persistent or shared demo database that a preview, staging or demo deployment has pointed at since 15 December, if one exists. None is known.

## 5. Exact read-only queries (run only with separate authorization)

All of these are read-only. Run them in a read-only session, for example the Supabase SQL editor with `begin read only; … rollback;`:

```sql
begin read only;
select name, applied_at from schema_migrations where name >= '071' order by name;
select to_regclass('public.ascension_progress') as ascension_progress,
       to_regclass('public.ascension_events')   as ascension_events;
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'app_users' and column_name = 'pin_six_digit_at';
select count(*) as recorded from schema_migrations;
rollback;
```

Expected result if nothing new was applied: no rows from the first query, two `null` values, no column and `13` recorded.

## 6. Decision table after inspection

| Finding | Action |
|---|---|
| None of the three `08x` files recorded, tables and column absent | Keep `090`/`091`. Then update `scripts/hosted-upgrade.sh` (allowlist, checksums and table assertions) for `080_student_pin_policy`, `090` and `091` in a separate reviewed commit. |
| `080_ascension_progression.sql` and/or `081_ascension_row_security.sql` recorded | Do not rename applied files. Restore the original filenames for the applied Ascension files, remove them from `RENAMED_MIGRATIONS`, and move only `080_student_pin_policy.sql` to an unused, later number if it is unapplied. Then repeat the upgrade tests. |
| `080_student_pin_policy.sql` recorded | Keep its name (unchanged in this branch). |
| Tables or column present but **not** recorded | Stop. Something ran by hand. Compare the schema with the file content before deciding anything. |

## 7. Isolated verification already done

`tests/migrations.test.ts` (PGlite and PostgreSQL 16):

* fresh install of all 22 files in order (the last four are `070`, `080_student_pin_policy`, `090`, `091`);
* upgrade from the hosted `001`–`004` baseline;
* upgrade from the hosted Phase 1 set (13 files);
* upgrade from the unified cockpit schema (before `080`);
* upgrade from the authentication checkpoint (`080_student_pin_policy` applied).

Each upgrade preserves students, XP, accounts and password hashes, creates both Ascension tables and `pin_six_digit_at`, and a repeated run changes nothing. If the old Ascension name is recorded, migration is refused with nothing recorded.

`tests/ascension-integration.test.ts` (`D404_TEST_WITHOUT_ASCENSION=1` path) also confirms that XP awards, corrections and season resets keep working before the Ascension migrations exist (rollout safety).

## 8. hosted-upgrade.sh allowlist

**Not updated on purpose.** `APPROVED` still ends at `070_account_security.sql`. Following `docs/PROMPT_D_INTEGRATION_PLAN.md`, checksums are added only after the migration plan is verified, so that a provisional filename can never be approved. On this branch the script therefore **stops at its hash check** ("unapproved migration file(s) present") before connecting to anything, so it cannot apply `080`/`090`/`091` by accident.

## 9. Deployment safety in this branch

* `vercel.json` keeps the union of every earlier opt-out and adds `feature/january-release-candidate: false`. All eight are verified false by CI.
* No Vercel deployment, preview or promotion was created. No environment variable was changed.
* GitHub Actions use `postgres:16` service containers with fictional credentials, run under `env -i`, refuse a `DATABASE_URL`, `VERCEL*` variables or `.env` files, and build with `NEXT_TELEMETRY_DISABLED=1` and `DO_NOT_TRACK=1`.
