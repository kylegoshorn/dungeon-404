# Launch runbook: migrations 100–102 and the January release (teacher's Mac, Terminal)

**Status: prepared and rehearsed on throwaway local PostgreSQL 17 with fictional records only. Claude has not run any step against the hosted database or Vercel.**

Every hosted step is run by Mr. Goshorn on his own Mac, in this order, after explicit authorization. Stop at the first ✘ or `STOP:` line and send that message to Claude. Do not improvise a workaround.

> **December 29, 2026: the approved version is `e614036bc4b8281ca91621ba7288e48c8c59d66d`** (`docs/launch/acceptance/README.md`). Same three migrations, same scripts. The short version with your approvals is `docs/launch/9_PRODUCTION_PREPARATION.md`. **Not authorized yet.**
>
> **Still valid for `feature/premium-art-and-collections` and `feature/art-production-and-launch-polish`** (short checklist: `docs/launch/9_PRODUCTION_PREPARATION.md`). `feature/final-classroom-rpg-experience` and both later branches add **no migration**: 100–102 are still the only files to apply, with the same hashes. **Any earlier `production-prepare` run, backup receipt or preparation note made for an earlier commit (`b8ba79e`, `b6bdb15`, `96b1a1a`, `7319cb1`, `9f1722b` or `afcb4cb`) must be repeated from the new commit** (steps 1–4); receipts also expire after 24 hours. Production migration and deployment are not authorized yet.

## What production looks like today
Facts as of 23 Dec 2026, from earlier read-only checks and the teacher's account of what was done:
- **Project:** `jlcadmjgqupqjjjfajma`. The OASIS project `atizmtqwmhjtdhqqduya` is refused everywhere.
- **Conversion done:** the 22-file release-candidate upgrade and `npm run prod:convert` are **done**. The settings table carries the `dungeon404:production` marker. Production holds legitimate teacher and administrator accounts.
- **Migrations:** **22** recorded, exactly the files of the approved baseline `ab6e745`: 001–016, 050, 060, 070, 080, 090, 091. Not every number from 001 to 099 exists.
- **Pending:** migrations **100, 101 and 102** are not applied. They are additive: 9 new empty tables plus one constraint that only gets wider.
- **Quarantine:** the pre-conversion quarantine in `/Volumes/D404-Backups/pre-conversion-quarantine/` is **never** read, restored, moved or deleted by anything here. It waits for the January 12 disposal procedure.
- **Never again:** do not repeat `prod:convert`. Do not reset, reseed or restore production as part of this release.

### Exact files (full SHA-256; `shasum -a 256 db/migrations/<file>`)
| File | SHA-256 |
|---|---|
| `100_student_registration.sql` | `9f6c7ae7ddf6e47dabb31bbe1be7a110f4993b4877771707ada639932b3c80ac` |
| `101_academic_calendar.sql` | `b9e8b8bd27cbd28c10ba6e42a2af7740e115a035317c098ea02c5c3c9338a3ed` |
| `102_cookbook.sql` | `14ae44f0e40f4bea669b9f9ac1aabb61e3c5385defbd0563ab5788e496c45db5` |

- The independent review quoted 100 as `9f6c7ae7ddf647dab…`. That is a transcription slip with a dropped `e`. The value above is the file's actual hash, unchanged since `4794779`.
- The 22 applied files are pinned by full hash in `scripts/hosted-upgrade-launch.sh` and are byte-identical to `ab6e745`.
- The approved 22-file history (names joined by commas) hashes to `ea99f8adfeaf548549ccea5ccce1861b20b6c31b5e48fa1d87fc1ad4a1940278`.

## Before you start (once)
- PostgreSQL **17** client tools: `brew install postgresql@17`, then `export PATH="$(brew --prefix)/opt/postgresql@17/bin:$(brew --prefix)/opt/node@22/bin:$PATH"`. Check that `pg_dump --version` says 17.
- Node 22 (`brew install node@22`). The line above also puts it first; `node --version` must say v22.
- The encrypted image `~/Documents/D404-Backups.dmg` (AES-256), with `.passphrase` inside at mode 600. See `docs/BACKUP_AND_RECOVERY.md` §0. The scripts refuse any other location; to use one, set `D404_VAULT_IMAGE`.
- A quiet window: no class signed in. Suggested: Saturday Jan 2 or Sunday Jan 3, 2027.
- Open a **new** Terminal window and keep it for the whole run. Never paste the connection string into a file, a note or chat.

```bash
cd ~/dungeon-404 && git restore docs/character-phase-2/review-bundle.json public/art-studio.js public/art-studio.css
git fetch origin
C=e614036bc4b8281ca91621ba7288e48c8c59d66d
git checkout --detach $C
git status --short
npm ci
```
`C` is the independently approved commit of December 29, 2026; the later commands use it as `$C`. `git status --short` must print nothing.

No command on this page has a `# note` after it, on purpose: the Mac's Terminal does not treat pasted `#` as a note.

## 1. Read-only verification
Nothing in this step can write. Every query runs inside a READ ONLY transaction, which PostgreSQL itself enforces.

```bash
bash scripts/hosted-upgrade-launch.sh production-preflight
```
1. At the hidden prompt, paste the Supabase **Session pooler** connection string (Connect ▸ Session pooler, port 5432).
2. Expect `PREFLIGHT PASSED` and these lines:
   - 22 files, with each file's full hash checked;
   - the project is exactly `jlcadmjgqupqjjjfajma`;
   - the production marker is present;
   - 0 demo accounts and 0 unknown roles;
   - at least one active administrator and one active teacher;
   - none of the 9 new tables exist;
   - RLS is on everywhere, with 0 Data API grants.
3. The last line prints the exact counts by role, for example:
   `ACK_ACCOUNTS="admin=1 teacher=1 team_teacher=0 student=0"`.
   Check that the counts match what you know. If they don't, **stop**.

**Independent cross-check** (plain SQL, no script):
```bash
read -rs DATABASE_URL && export DATABASE_URL
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f db/ops/launch-preflight-readonly.sql
unset DATABASE_URL
```
Paste the same connection string at the first line; nothing is shown.

Expected values:

| Check | Expected value |
|---|---|
| `migrations_recorded` | 22 |
| `migrations_sha256` | `ea99f8adfeaf548549ccea5ccce1861b20b6c31b5e48fa1d87fc1ad4a1940278` |
| `launch_files_recorded` | 0 |
| `production_marker` | `dungeon404:production` |
| `demo_accounts` | 0 |
| `unknown_roles` | 0 |
| `launch_tables_present` | 0 |
| `tables_without_rls` | 0 |
| `data_api_grants` | 0 |

`accounts_by_role` must equal the `ACK_ACCOUNTS` value from the preflight.

| The preflight says | Meaning | Do |
|---|---|---|
| `already recorded (25 files)` | 100–102 are already applied | Skip to step 7 (`production-verify`) |
| `still at the 17-file baseline` | the RC upgrade is missing | Stop. That contradicts what was done; tell Claude |
| `only part of 100–102 is recorded` / `not exactly the 22 release-candidate files` | the history is unexpected | Stop and tell Claude |
| `marker … is missing` / `fictional demo account(s)` | not the converted production database | Stop and tell Claude |

## 2. Mount and verify the vault
```bash
open ~/Documents/D404-Backups.dmg
```
Enter the image password and wait until `/Volumes/D404-Backups` appears. Then:
```bash
bash scripts/d404-backup.sh vault-check
```
- Expect: `VAULT OK: /Volumes/D404-Backups is mounted from D404-Backups.dmg, encrypted, and the passphrase file is private.`
- The check refuses each of these:
  - an ordinary folder with that name;
  - a symbolic link;
  - an unmounted image;
  - a volume `diskutil` does not report as encrypted;
  - a volume attached from any other image;
  - a passphrase file that is not mode 600;
  - any non-Mac computer.

## 3. Fresh encrypted backup, and 4. restore verification
`production-prepare` does both. It is read-only on production.

```bash
ACK_ACCOUNTS="<exact value from step 1>" bash scripts/hosted-upgrade-launch.sh production-prepare
```
It does the following, in order:
1. Repeats every step-1 check, and records a row-by-row fingerprint of every table and a listing hash of the quarantine.
2. Runs `scripts/d404-backup.sh backup pre-release`. The encrypted dump, its checksum, the fingerprint and a receipt are kept in the vault. Before the receipt is written, the backup is decrypted, restored into a private PostgreSQL inside the vault (no network port, Unix socket only), and **every table's contents** are matched against production.
3. Checks the receipt:
   - status `verified`;
   - the database `supabase:jlcadmjgqupqjjjfajma`;
   - 22 migrations with the approved history hash;
   - the production marker present;
   - the encrypted file's SHA-256;
   - under 24 hours old;
   - production's **current** contents equal to the backup's.
4. **Restore rehearsal:** restores the backup again into a second private copy inside the vault, then on that copy:
   - checks that it is identical;
   - applies 100–102;
   - runs the post-checks;
   - repeats the run (nothing applied);
   - checks rollback safety, rolls back, and checks the copy is identical again;
   - applies forward again.
   Then it deletes the copy.
5. Checks that the quarantine listing is unchanged, and writes the run record `PREPARED` in `/Volumes/D404-Backups/launch-upgrade/run-…/`.

Expect `PREPARE PASSED`.
- Nothing is written outside the vault: no `~/dungeon404-backups`, no `/tmp` dumps, no plaintext dump left anywhere.
- `bash scripts/d404-backup.sh list` shows the new `d404_<date>_pre-release` receipt.

## 5. Explicit authorization
Do not continue until:
- the independent review of the exact commit is accepted (done December 29, 2026, for `e614036bc4b8281ca91621ba7288e48c8c59d66d`);
- you have authorized the migration in writing (a note to yourself with the date, the approved commit and the `ACK_ACCOUNTS` value is enough);
- nobody is signed in.

`production-migrate` must run **within 24 hours** of the prepare. Otherwise, repeat step 3.

## 6. Apply only the required migrations
```bash
ACK_ACCOUNTS="<same value>" bash scripts/hosted-upgrade-launch.sh production-migrate
```
1. It refuses if any of these is true:
   - the prepare is missing, older than 24 hours, already used, or made in fictional mode;
   - the receipt no longer matches;
   - production changed since the backup;
   - the account counts changed;
   - the quarantine listing changed.
2. It asks you to type **`MIGRATE jlcadmjgqupqjjjfajma`**. Anything else stops it with nothing applied.
3. It applies exactly `100`, `101` and `102` with the app's own runner, in **one transaction** under the migration lock.
4. Expect `LAUNCH MIGRATION APPLIED AND VERIFIED (25 migrations)`.

**If it is interrupted** (Wi-Fi drops, the lid closes, Ctrl-C), run the same command again:
- If the transaction never committed, production is still at 22 files and unchanged. The script says `interrupted before its transaction committed` and continues safely.
- If it committed, the script verifies the result and says `Nothing was re-applied`.
- Any other state stops the script with nothing done.

## 7. Integrity and security checks
```bash
bash scripts/hosted-upgrade-launch.sh production-verify
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f db/ops/launch-preflight-readonly.sql
```
- **`production-verify`:** 25 files; 50 earlier tables plus 9 new ones; RLS on; 0 grants; 0 policies; the widened check validated; the marker present; account counts unchanged.
- **The SQL cross-check** (after `read -rs DATABASE_URL && export DATABASE_URL` as in step 1): `migrations_recorded 25`, `launch_files_recorded 3`, `launch_tables_present 9`; everything else as in step 1.

`migrate` itself has already checked that **every earlier table is identical row by row**, credentials included.

## 8. Safe acceptance before students (no fictional data in production)
- Do **not** assume staging has its own database. Vercel's Preview and Production deployments may share the production `DATABASE_URL`.
- **Never create fictional accounts, classes, Bell Work or XP on the hosted site.**
- **All fictional and functional acceptance happens locally,** in the Mac sandbox with physical iPads on your home Wi-Fi (`LOCAL_ACCEPTANCE_MAC_IPAD.md`). It uses its own embedded database in `./.rehearsal` and refuses to start if `DATABASE_URL` is set.
- **On the hosted site, after step 9, run a read-only smoke check only,** with your real teacher account (5 minutes):
  1. sign in;
  2. open Morning Setup, Teach Live, Cookbook and Academic Calendar;
  3. on Enrollment, confirm every class shows **LOCKED**;
  4. open the projector view.

  Do not award XP, change seats, enroll anyone or start a CFU. Signing in records only a session.

## 9. Controlled deployment
These commands are fast-forward only; never create a merge commit. Wait for Vercel **Ready** after each one.
```bash
git fetch origin
git merge-base --is-ancestor origin/main $C && echo "fast-forward OK"
```
It must print `fast-forward OK`. If it does not, stop. Then the production build:
```bash
git push origin $C:main
```
Optional before it: `git push origin $C:staging` builds the staging site (see step 8 about its database).

- No new Vercel variable is needed.
- `AUTO_MIGRATE` stays `false`.
- `LOCAL_PGLITE_DIR` and `FAKE_NOW` are local-only and must never be added to Vercel.

Then run the step-8 smoke check on https://dungeon-404.vercel.app.

## 10. App rollback and database forward recovery
| Problem | Do | Data effect |
|---|---|---|
| The new app misbehaves | Vercel ▸ Deployments ▸ the previous production deployment ▸ **Instant Rollback** (`ab6e745`). The old app works on the upgraded schema: it never reads the 9 new tables, and the changed check is only wider. | None |
| A migrate step stopped | Read step 6. One transaction, so nothing partial. Run the same command again, or send the message to Claude. | None |
| The 22-file schema must come back | First `bash scripts/hosted-upgrade-launch.sh rollback-check` (read-only). Only if it says **SAFE**: `psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f db/ops/rollback-100-102.sql`. If it says **UNSAFE** (exit 3), classroom data now lives in the new tables. Do not roll back; use forward recovery (fix and redeploy). | Drops only the 9 **empty** tables and restores one check |
| Data must be restored | Last resort, and only with Claude's help: the verified encrypted backup (`docs/BACKUP_AND_RECOVERY.md` §4). `scripts/d404-restore-gate.sh <backup>.dump.enc` must pass first. It refuses the quarantine, a backup without a receipt or fingerprint, an unconverted backup, and backups older than a recorded student deletion. | Back to the backup moment |

Unmount the vault when done: `hdiutil detach /Volumes/D404-Backups`.

## How this was rehearsed
`scripts/rehearse-hosted-upgrade-launch.sh` runs on throwaway PostgreSQL 17, with fictional records only. Latest result: see `docs/premium-experience/FINAL_CORRECTIONS.md`.
1. It builds a production-shaped stand-in: the 22 files written by the code of each era, then converted by the **`ab6e745`** `prod:convert` with fictional staff and post-conversion fictional students.
2. It runs every command in this runbook against the stand-in, plus each refusal:
   - wrong project, OASIS, missing marker;
   - 17, partial, extra, hand-made and 25-file histories;
   - demo accounts back, no administrator, a missing or wrong `ACK_ACCOUNTS`;
   - plain-folder, symlinked, unmounted, unencrypted and wrong-image vaults;
   - tampered receipts (target, migrations, marker, status, age, encrypted bytes);
   - data changed after the backup;
   - wrong confirmation;
   - an interrupted migrate (process killed while waiting on the migration lock);
   - a committed-then-interrupted migrate;
   - an unsafe rollback;
   - the restore gate.
3. On Linux CI, the vault is a real mounted volume and only macOS's encryption report is emulated. On a Mac, the rehearsal creates and attaches a real AES-256 image.
