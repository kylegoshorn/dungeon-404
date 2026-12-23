# Hosted release instructions · January release candidate

> **Completed and superseded (23 Dec 2026):** the release-candidate upgrade and production conversion described here are done. Do not run these steps again. The January launch now needs only migrations 100–102 and the deployment: see `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`. Backups now live only in the encrypted vault, never in `~/dungeon404-backups`.

**Status (21 Dec 2026): prepared only. Nothing in this document has been executed.** Every step is run by the teacher on their own Mac, and only after explicit hosted-release authorization. Agents do not back up hosted data, migrate, deploy, promote, change environment variables or replace PINs.

Sources reviewed for this document:
- `docs/BACKUP_AND_RECOVERY.md` and `scripts/d404-backup.sh` (encrypted, restore-verified backup);
- `docs/HOSTED_UPGRADE_RUNBOOK.md`, `ACTIVATION.md`, `docs/ACTIVATION_PHASE3.md`, `scripts/hosted-upgrade.sh` and `scripts/activate.sh` (guarded migration);
- `docs/RELEASE_DOMAINS.md` and `docs/DEPLOYMENT.md` (domains);
- `docs/PRODUCTION_DATABASE_PLAN.md` (demo → production);
- `docs/release-candidate/ROLLBACK_AND_RECOVERY.md`.

## 0. Facts these steps depend on (read-only, 21 Dec 2026)

| Fact | Value |
|---|---|
| Hosted database | Supabase project `jlcadmjgqupqjjjfajma` (us-east-1, PostgreSQL 17). It is still the **demo** database: there is no production marker. |
| Recorded migrations | 17: `001`–`014`, `050`, `060`, `070` |
| Pending for the release candidate | `015_bell_guidance_history`, `016_non_bell_attendance`, `080_student_pin_policy`, `090_ascension_progression`, `091_ascension_row_security` (all additive) |
| Production site | `dungeon-404.vercel.app` = branch `main` at `bfc6ff4` (Sprint 3) |
| Testing site | `dungeon-404-staging.vercel.app` = branch `staging` at `096ced2` |
| Release candidate | Both `main` and `staging` are ancestors, so either can be **fast-forwarded** to the release candidate. No merge commit is needed. |
| Vercel variables | `DATABASE_URL` has separate Production and Preview entries, created in the same action and never edited. `AUTO_MIGRATE=false` and `DEMO_MODE=true` apply to both. |

**Migration script status:** `scripts/hosted-upgrade.sh` is finalized for this exact 17-file baseline (the teacher confirmed the 16 Dec Phase 2 and Phase 3 activations) and rehearsed on isolated PostgreSQL 17: 28 checks passed, 0 failed (`docs/MIGRATION_AND_DEPLOYMENT_READINESS.md` §8). It has not been run against the hosted database. Running it needs the teacher's own written approval.

## A. Verified encrypted backup (teacher's Mac, ≈ 5 minutes, outside class time)

One-time setup is `docs/BACKUP_AND_RECOVERY.md` §0:
- an encrypted APFS disk image `D404-Backups` mounted at `/Volumes/D404-Backups`;
- a private `.passphrase` file (mode 600), also kept in the password manager;
- PostgreSQL 17 client tools.

```
cd ~/dungeon-404 && git fetch origin && git checkout <approved release commit>
read -rs DATABASE_URL && export DATABASE_URL          # Supabase Session pooler string; typed, never saved
bash scripts/d404-backup.sh backup pre-release
```

1. **Success** ends with `BACKUP VERIFIED: d404_<date>_pre-release.dump.enc`. Behind that line, the helper:
   - wrote an AES-256 encrypted dump;
   - decrypted it;
   - restored it into a private throwaway PostgreSQL;
   - compared every table's row count and content checksum with the live database.
   
   Any other ending means there is **no backup**. Stop.
2. Prove the backup can be restored again, independently of that run:
   ```
   bash scripts/d404-backup.sh verify d404_<date>_pre-release.dump.enc
   bash scripts/d404-backup.sh list
   ```
   `verify` checks the checksum, decrypts, restores and compares with the fingerprint saved at backup time.
3. Keep this backup for at least 30 days. Never copy the decrypted dump outside the encrypted image. Never upload it anywhere.

## B. Apply the approved migrations (only after step A and a written approval)

Optional, recommended once on the Mac before the real run (local throwaway PostgreSQL only, never the hosted database):
```
bash scripts/rehearse-hosted-upgrade.sh     # must end: 47 passed, 0 failed
```

Then:

```
cd ~/dungeon-404 && git checkout <approved release commit>
bash scripts/hosted-upgrade.sh prepare      # verifies hashes, takes its own verified backup, restore-tests, rehearses locally
bash scripts/hosted-upgrade.sh migrate      # asks you to type  MIGRATE jlcadmjgqupqjjjfajma
```

- Success ends with `MIGRATION APPLIED AND VERIFIED (22 migrations)`. Any line starting `✘ STOPPED` means nothing further was done: keep the output and do not retry by hand.
- `prepare` refuses any history other than the 17 files, any non-demo account, and any object a pending file would create. If it refuses, stop and send the message to Claude.
- **East Time teacher portal accounts.** A portal account takes its username from the teacher's school e-mail, so it never starts with `demo.` and the account guard counts it (the read-only check on 21 Dec 2026 found 5). They are not migrated away or edited by the script; the production conversion (`npm run prod:convert`) removes them with every other demo record. To proceed with them present:
  1. As the demo teacher, disable each one in the app (East Time → Teams → Teachers → **Disable account**). This also signs them out.
  2. Run both commands with the exact number from the read-only assessment in front: `ACK_EAST_TIME_PORTAL_ACCOUNTS=5 bash scripts/hosted-upgrade.sh prepare` (and the same for `migrate`).
  The script still refuses if any account is not `is_demo`, if the number differs, if any portal account is enabled or has a session, or if any counted account is not linked from exactly one East Time teacher entry owned by a `demo.*` teacher or admin. Accounts already waiting for a first password change keep that state; the upgrade must not add any.

- Use **only** the app's runner, which the script calls as `npm run db:migrate`. Never use the Supabase dashboard's migration tool or `apply_migration`: those record history in a different table.
- All pending files run in **one transaction** under an advisory lock. A failure records nothing and changes nothing. If it fails: stop, keep the output, do not retry by hand.
- If `schema_migrations` ever records `080_ascension_progression.sql` or `081_ascension_row_security.sql`, the runner refuses before changing anything (`RENAMED_MIGRATIONS`). Follow the readiness document §6.
- Afterwards, run the read-only post-check:
  ```sql
  select count(*) from schema_migrations;                                  -- 22
  select to_regclass('public.ascension_progress'), to_regclass('public.ascension_events'),
         to_regclass('public.bell_guidance_revisions'), to_regclass('public.classroom_non_bell_attendance');  -- four names
  select count(*) from pg_tables where schemaname='public' and not rowsecurity;   -- 0
  ```
- `AUTO_MIGRATE` stays `false`. No other database setting changes.

## C. Deploy to the existing school-approved address (needs main-merge and deployment authorization)

The address IT allow-lists is **`dungeon-404.vercel.app`** (production, branch `main`). Do not create new domains or projects.

1. **Rehearsal build first (recommended):** fast-forward `staging` to the release commit:
   ```
   git push origin <release commit>:staging
   ```
   Vercel builds `dungeon-404-staging.vercel.app`. Check it on January 4 hardware before promoting.
2. **Production:** once authorized, fast-forward `main`, without a merge commit:
   ```
   git push origin <release commit>:main
   ```
   Vercel builds production. **Do not** promote preview deployments, and do not change deployment protection or environment variables in the same step.
3. Smoke test on the production address, in a private window on a school device:
   - sign-in page loads;
   - teacher sign-in works;
   - `/teacher/security` shows the PIN readiness banner (proves `080` is live);
   - a fictional crawler's character page shows Ascension (proves `090`/`091`);
   - no "Unavailable · migration … requires approval" notices.

**Before real students:** production and preview currently share the demo database. Real student information must not go into a demo database that previews can reach. The **production conversion** (`docs/PRODUCTION_DATABASE_PLAN.md` §5, steps 1–9) is therefore its own approval gate, and it comes before any real roster import. That conversion:
- removes the Preview database variables;
- rotates the database password;
- runs `npm run prod:plan` and then `prod:convert`;
- sets production-only variables.

## D. Staged six-digit PIN replacement (after `080` is live; before students sign in on January 5)

Real student PINs created by the current code are already six digits. Replacement is needed only for real accounts that the readiness banner lists, meaning legacy 4–5 digit PINs or PINs of unknown length.

1. Sign in as the teacher → **Sign-in Security** (`/teacher/security`), one class period at a time.
2. Read the banner: `Launch readiness: N of M real student accounts … still need a six-digit PIN`.
3. Click **Select PINs needing replacement (N)**, then **Replace with new 6-digit PINs (N)**, and confirm.
   - The old PINs stop working immediately.
   - Those students are signed out everywhere.
   - XP, characters, grades and work are unchanged.
4. The new PINs are shown **once**. Print them with **Print** for that period's sign-in cards, then click **Done (hide codes)**. Do not photograph or email them.
5. Repeat per period until the banner reads `all M real student accounts … have six-digit PINs`.
6. Do this outside class time on January 4. Never replace PINs during a class that is signing in.

Lockouts on launch day: on the same page, **Clear lockout** (with a reason) for the student. This was verified in Chromium and WebKit by `lockout-recovery-browser`.

## E. Recovering from a deployment failure

| Situation | Action |
|---|---|
| Build fails on Vercel | Nothing changes for users: the previous production deployment keeps serving. Fix forward only through a reviewed commit. |
| New deployment misbehaves | Vercel → Deployments → previous production deployment (`bfc6ff4` today) → **Instant Rollback**. The new migrations are additive, so old code ignores the new tables and columns. Data is untouched. |
| Migration fails | The runner already rolled back everything. Keep the error text and stop. Production keeps running the previous code. |
| Data integrity in doubt after release | Roll back the app first. Then follow `docs/BACKUP_AND_RECOVERY.md` §5: take a fresh verified backup of the current state, re-verify the chosen backup, and restore only with approval. Never use hand-written `drop` statements. |
| Supabase project paused (free tier, 7 idle days) | `docs/BACKUP_AND_RECOVERY.md` §4: resume from the dashboard. Data is kept for 90 days. |
| Class cannot sign in | Paper Bell Work for that period. Nothing is marked absent automatically (`ROLLBACK_AND_RECOVERY.md` §3). |
