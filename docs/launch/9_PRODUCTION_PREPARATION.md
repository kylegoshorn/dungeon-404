# Page 9: Release runbook for Kyle

**Not authorized yet.** The engineering approval of December 29 is not permission to do any of this. Each checkpoint needs your written approval on [page 10](10_WRITTEN_APPROVALS.md) first.

Nobody has run any of this on the live database or Vercel. It was rehearsed only on throwaway databases with fictional people. The migration files and the scripts are unchanged since then.

**Version: `e614036bc4b8281ca91621ba7288e48c8c59d66d`, and no other.**

Suggested time: Saturday, January 2 or Sunday, January 3, with nobody signed in. One Terminal window from start to end. Every step says what you must see. **If you see anything else, stop and send Claude the message.** Never paste a database address or a password into the chat.

This version adds **no migration**. Only 100, 101 and 102 are waiting. Reasons and details: `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md` in the project.

## You need
```text
[x] Independent approval of one exact commit: e614036bc4b8281ca91621ba7288e48c8c59d66d (December 29)
[ ] Mac and iPad checks done, nothing serious open (pages 1, 2 and 3)
[ ] Page 10 at hand, to write down each approval
[ ] The password of D404-Backups.dmg
[ ] The Supabase Session pooler connection string (Supabase > Connect > Session pooler, port 5432)
[ ] PostgreSQL 17 and Node 22, once: brew install postgresql@17 node@22
```

## 1. Get ready
Open a new Terminal window and paste all of it:
```bash
C=e614036bc4b8281ca91621ba7288e48c8c59d66d
export PATH="$(brew --prefix)/opt/postgresql@17/bin:$(brew --prefix)/opt/node@22/bin:$PATH"
cd ~/dungeon-404 && git restore docs/character-phase-2/review-bundle.json public/art-studio.js public/art-studio.css
git fetch origin && git checkout --detach $C && git status --short && npm ci
git rev-parse HEAD; pg_dump --version; node --version
```
**You must see:** `e614036bc4b8281ca91621ba7288e48c8c59d66d`, `17.` and `v22.` No changed files are listed. (The Mac check rewrites three helper files; the `git restore` line puts exactly those back.)

## 2. Look at the live database (changes nothing)
> **Approval 1 on page 10 must be written first.** It covers steps 2 and 3.

```bash
bash scripts/hosted-upgrade-launch.sh production-preflight
```
Paste the connection string at the hidden prompt.
**You must see:** `PREFLIGHT PASSED`, and a line like `ACK_ACCOUNTS="admin=1 teacher=1 team_teacher=0 student=0"`.

> **Checkpoint A. Are these the accounts you expect?** If not, stop. If yes, type `export `, then that line, exactly:
> `export ACK_ACCOUNTS="admin=… teacher=… team_teacher=… student=…"`

## 3. Open the vault, back up, and test the backup (the live database is only read)
```bash
open ~/Documents/D404-Backups.dmg
```
Enter the image password and wait for the disk to appear. Then:
```bash
bash scripts/d404-backup.sh vault-check && bash scripts/hosted-upgrade-launch.sh production-prepare
```
**You must see:** `VAULT OK`, then `PREPARE PASSED`. This makes the encrypted backup, restores it, compares every table, and rehearses the migration, the rollback and the recovery on a private copy.

It is valid for **24 hours** and only for this commit. A preparation made for an earlier commit (for example `9f1722b` or `afcb4cb`) does not count.

## 4. The migration (changes the live database)
> **Checkpoint B: approval 2 on page 10 must be written first.** Nobody is signed in.
```bash
bash scripts/hosted-upgrade-launch.sh production-migrate
```
It asks you to type `MIGRATE jlcadmjgqupqjjjfajma`. Anything else cancels.
**You must see:** `LAUNCH MIGRATION APPLIED AND VERIFIED (25 migrations)`.
```bash
bash scripts/hosted-upgrade-launch.sh production-verify
```
**You must see:** no `✘` and no `STOP:`.

## 5. The new version (changes the live site)
> **Checkpoint C: approval 3 on page 10 must be written first.**
```bash
git fetch origin && git merge-base --is-ancestor origin/main $C && echo "fast-forward OK"
```
**You must see:** `fast-forward OK`. Only then:
```bash
git push origin $C:main
```
Wait until Vercel says **Ready**. Change no Vercel setting; `AUTO_MIGRATE` stays `false`.

## 6. Look, then close
```text
[ ] Sign in with your real teacher account
[ ] Morning Setup, Teach Live, Cookbook and Academic Calendar open
[ ] Student Enrollment: every class says LOCKED
[ ] Projector opens
[ ] Change nothing: no XP, no test students, no Live Checkpoint
```
```bash
hdiutil detach /Volumes/D404-Backups
```

## Stop, and what to do then
| You see | It means | Do |
|---|---|---|
| Any `✘` or `STOP:` in steps 1–3 | Nothing was changed | Send Claude the message |
| Step 4 was interrupted (Wi-Fi, lid closed) | All or nothing: never half done | Run the same command again |
| `already recorded (25 files)` in step 2 | The migration is already in | Run `production-verify`, then step 5 |
| No `fast-forward OK` | `main` has something this version lacks | Do not push. Ask Claude |
| The live site misbehaves after step 5 | The database is fine | Vercel > Deployments > previous version > **Instant Rollback** |
| Data looks wrong | | Change nothing, note the time, ask Claude. Never restore a backup alone |

- Going back to the old **website** needs no database change: the old version works with the new tables.
- Going back to the old **database** is only for the time before students use it, and only when `bash scripts/hosted-upgrade-launch.sh rollback-check` says **SAFE**. Ask Claude first.
- The folder `pre-conversion-quarantine` in the vault is never opened, moved or deleted here. The scripts refuse to restore from it.

Miller Bell Work is a separate decision with its own preparation. Nothing here approves it. Never do both in one Terminal window.
