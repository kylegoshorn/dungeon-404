# Migration and deployment readiness · January release candidate

Branch: `feature/january-release-candidate`. Last updated: 21 December 2026 (allowlist finalized after the teacher confirmed the `011`–`014` activations).

**Status (21 Dec 2026, after the authorized read-only inspection):**
- **Migration numbering: CONFIRMED SAFE.** `080_student_pin_policy.sql`, `090_ascension_progression.sql` and `091_ascension_row_security.sql` are retained. None of the `08x` files, nor the old Ascension names, is recorded anywhere hosted.
- **Hosted baseline: 17 migrations, VERIFIED.** `001`–`014`, `050`, `060`, `070`. The read-only inspection found `011`–`014` recorded; the teacher then confirmed from the 15–16 December conversation records that they ran the Phase 2 activation (`011`+`012`, 16 Dec 00:18 UTC, total 15) and the Phase 3 activation (`013`+`014`, 16 Dec 00:20 UTC, total 17). Files, hashes and schema all match (§3a). `011`–`014` are preserved as already applied and are never run again.
- **`hosted-upgrade.sh` allowlist: FINALIZED (§8).** It applies exactly `015`, `016`, `080`, `090` and `091` on top of that baseline and refuses anything else. Rehearsed on isolated PostgreSQL 17 from the exact 17-file state: 28 checks passed, 0 failed. It has **not** been run against the hosted database.

No hosted write, migration or schema change was made. No student record, grade, credential, PIN or personal information was queried.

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

## 3a. Authorized read-only inspection (21 Dec 2026)

**Identity.**
- Supabase project `jlcadmjgqupqjjjfajma`: us-east-1, PostgreSQL 17, created 13 Dec 2026.
- Its dashboard name is the account default ("…'s Project"), not "Dungeon 404". Identity was established from four sources:
  - the ref pinned in `scripts/hosted-upgrade.sh`, `scripts/activate.sh` and every runbook;
  - Vercel `DATABASE_URL` created the same day;
  - the `AUTO_MIGRATE` note "Seeding done 2026-12-13";
  - its schema, which is the Dungeon 404 migration set.
- The only other project in the account is `miller-bell-work`. It was not queried. OASIS is not in this account and was not touched.

**Method.** Single read-only `select` statements through the Supabase connector:
- schema_migrations names and dates;
- `to_regclass` and `information_schema` checks;
- table counts and the row-security flag;
- whether the `settings` table carries a comment (the production marker), checked as `is not null` only.

Nothing else was read.

| Check | Result |
|---|---|
| `schema_migrations` where name ≥ `071` | **no rows** |
| `ascension_progress`, `ascension_events` | both **null** |
| `app_users.pin_six_digit_at`; index `app_users_pin_unknown` | **absent**; **absent** |
| Recorded migrations | **17**: `001`–`010` (13–15 Dec), **`011`, `012` (16 Dec 00:17 UTC), `013`, `014` (16 Dec 00:20 UTC)**, `050`, `060`, `070` |
| Schema vs history | Consistent. 85 public tables = 68 (Phase 1) + 7 (`011`) + 1 (`012`) + 1 (`013`) + 8 (`014`). `students.first_name`/`last_initial` present. `015`/`016` tables absent. No table without row security. No `ascension*` table. Nothing present but unrecorded. |
| Production marker on `settings` | **absent**: still the demo database, not converted to production |
| Repository files `011`–`014` | SHA-256 equal to the hashes pinned in `scripts/activate.sh` (`PHASE2_HASHES`, `PHASE3_HASHES`) |

**Production vs Preview.** Vercel holds two `DATABASE_URL` entries, one for Production and one for Preview. Both were created in the same action (identical creation timestamp) and never edited. That strongly indicates one shared database, as HANDOFF.md has recorded since Sprint 3. It cannot be proven without decrypting the values, which is not authorized. The teacher can confirm it in Vercel → Settings → Environment Variables, by comparing only the host part (`…jlcadmjgqupqjjjfajma…`) of the two values.

**Other persistent Dungeon 404 databases.**
- None found. The account holds two Supabase projects (Dungeon 404 and Miller Bell Work).
- The Vercel project has `DATABASE_URL` only for Production and Preview, with no Development entry.
- Local and CI databases are throwaway.

**Why `011`–`014` count as unexpected.** §5 expected `13` recorded migrations. `ACTIVATION.md` still says Phase 2 is "waiting for its own approval", and `docs/ACTIVATION_PHASE3.md` says Phase 3 is "not applied anywhere hosted". The timing (two separate transactions three minutes apart) matches `scripts/activate.sh phase2 migrate` followed by `phase3 migrate`, which verify those exact hashes. This is very likely the teacher's own activation, simply not recorded in the repository. It is still not something an agent observed or was told about.

**Effect on the plan.**
- The numbering decision is unaffected (first row of §6).
- The pending set from the hosted state is now exactly `015`, `016`, `080`, `090`, `091`.
- This set is verified on isolated PostgreSQL 16 and PGlite by `tests/migrations.test.ts`, case "hosted 21 Dec 2026 (17 files)": data, XP, accounts and credential hashes unchanged; a repeat run is a no-op.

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

Expected result if nothing new was applied: no rows from the first query, two `null` values, no column and `13` recorded. **Actual (21 Dec): no rows, two `null`, no column, `17` recorded (see §3a).**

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
* upgrade from the exact hosted state found on 21 Dec 2026 (17 files) — pending set asserted to be exactly `015`, `016`, `080`, `090`, `091`;
* upgrade from the unified cockpit schema (before `080`);
* upgrade from the authentication checkpoint (`080_student_pin_policy` applied).

Each upgrade preserves students, XP, accounts and password hashes, creates both Ascension tables and `pin_six_digit_at`, and a repeated run changes nothing. If the old Ascension name is recorded, migration is refused with nothing recorded.

`tests/ascension-integration.test.ts` (`D404_TEST_WITHOUT_ASCENSION=1` path) also confirms that XP awards, corrections and season resets keep working before the Ascension migrations exist (rollout safety).

## 8. hosted-upgrade.sh allowlist (finalized; not run against hosted)

The teacher confirmed the Phase 2 and Phase 3 activations on 21 Dec 2026, so the script now targets the verified 17-file baseline. Nothing was run against the hosted database.

**What the script checks before it connects (checkout):**
- SHA-256 (first 12 hex) of all 22 files: the 17 already applied (including `011` `750fe6685e9a`, `012` `6c7610173f76`, `013` `40e12b1b5438`, `014` `60ca07de3954`) and the five approved:
  - `015_bell_guidance_history.sql:6eafe1d6435a`
  - `016_non_bell_attendance.sql:9055ae5755c6`
  - `080_student_pin_policy.sql:f9b5b0ec1160`
  - `090_ascension_progression.sql:905d5fd550f0`
  - `091_ascension_row_security.sql:9a069567ab7a`
- No missing file and no extra file in `db/migrations` (an old `080_ascension_progression.sql` / `081_ascension_row_security.sql` is refused as an extra file).

**What `prepare` checks on the database (read-only, then on a local restored copy):**
- `schema_migrations` holds exactly the 17 baseline names; old Ascension names are refused.
- Only demo accounts exist.
- All 46 baseline tables exist (Phase 1's 29, `011`'s 7, `mission_timers`, `identity_policy`, the 8 `east_time_*` tables).
- None of the four new tables and no `pin_six_digit_at` column exists yet (an unrecorded manual object is refused).
- Every public table has RLS, `anon`/`authenticated` hold no grants and no policies exist.
- It takes its own backup, restores it locally, compares a per-table content fingerprint, then applies the five files to the restored copy and verifies the result.

**What `migrate` checks after the app's runner applies the files:**
- exactly 22 recorded, and the runner reports only the five files as applied;
- the 46 + 4 tables exist, all with RLS, no client grants and no policies;
- `app_users.pin_six_digit_at` and its index exist, set on 0 accounts (no PIN is assumed six digits);
- the account-security columns are present, and the number of forced password changes is the same as before the upgrade (unused East Time portal accounts keep theirs; none is added);
- an Ascension progress row exists for every student (the `090` backfill);
- every pre-existing table is identical, row by row (content fingerprint, excluding only the new column).

It refuses to run `migrate` without a fresh `prepare`, after a content-only edit, or a second time on a used prepare. Once upgraded, `prepare` refuses (the history is no longer the baseline). Read-only pre/post checks: `db/ops/rc-hosted-precheck.sql`, `db/ops/rc-hosted-postcheck.sql`.

**Rehearsal (`scripts/rehearse-hosted-upgrade.sh`, isolated PostgreSQL 17, 21 Dec 2026): 47 passed, 0 failed.**
- The stand-in was built the way hosted was: `001`–`013` state, fictional classroom history from the Phase 1 fixture pinned at `b38c650`, then `014`/`050`/`060`/`070` to the exact 17 files, with RLS on `schema_migrations` as on hosted.
- Checkout refusals: non-local test URL, edited `090`, edited already-applied `013`, extra `092`, missing `091`, old colliding filename.
- History refusals: 13-file history, recorded old Ascension name, unrecorded manual object, non-demo account; afterwards the stand-in still held its 17 records.
- East Time teacher portal accounts (hosted: 5, usernames from school e-mails, not `demo.`), created and disabled with the East Time code of `b38c650`: refused while enabled or signed in (also with an acknowledgement), refused while one is still enabled, refused without `ACK_EAST_TIME_PORTAL_ACCOUNTS` and with a wrong number, an acknowledgement refused where there are none, an unlinked staff account and a real (not `is_demo`) account still refused with an acknowledgement. With all five disabled and `ACK_EAST_TIME_PORTAL_ACCOUNTS=5`: prepare and migrate pass, every existing table is identical row by row, and `prod:convert` then removes the portal accounts, the East Time teacher entries and every demo account.
- Upgrade: exactly the five files applied; every existing table identical row by row; the 17 baseline rows of `schema_migrations` (name and `applied_at`) unchanged, so nothing already applied ran again; 22 recorded; `pin_six_digit_at` on 0 accounts; Ascension rows = students; the app runner then reports nothing pending; a reused prepare and a second prepare are refused.

## 9. Deployment safety in this branch

* `vercel.json` keeps the union of every earlier opt-out and adds `feature/january-release-candidate: false`. All eight are verified false by CI.
* No Vercel deployment, preview or promotion was created. No environment variable was changed.
* GitHub Actions use `postgres:16` service containers with fictional credentials, run under `env -i`, refuse a `DATABASE_URL`, `VERCEL*` variables or `.env` files, and build with `NEXT_TELEMETRY_DISABLED=1` and `DO_NOT_TRACK=1`.
