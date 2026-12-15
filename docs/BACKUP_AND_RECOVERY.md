# Backup and recovery (free, on the teacher's Mac)

**Cost: $0.** This guide uses only tools that are already free on the Mac:
- PostgreSQL 17 client tools (`pg_dump`, `pg_restore`, `psql`);
- `openssl`, which comes with macOS;
- `shasum`;
- an encrypted disk image created with Disk Utility.

It needs no paid backup service and no extra account.

**Why this matters:** the Supabase Free plan **takes no backups at all**. Daily backups start at Pro. Supabase's own documentation tells free projects to "regularly export their data … and maintain off-site backups".

**Your `pg_dump` files are therefore the only backups.**

This procedure was rehearsed end to end on throwaway local PostgreSQL 17 databases by `scripts/rehearse-production.sh`:
- encrypted dump;
- checksum;
- wrong-passphrase refusal;
- restore;
- table-by-table comparison.

Result: 35/35.

## 0. One-time setup

1. **PostgreSQL 17 tools.** `brew install postgresql@17`, then `export PATH="/opt/homebrew/opt/postgresql@17/bin:$PATH"`.
   - Check with `pg_dump --version`. It must say **17**.
   - An older `pg_dump` refuses a newer server.
2. **Encrypted backup folder.**
   - In Disk Utility, choose ▸ *File ▸ New Image ▸ Blank Image*.
   - Name it `D404-Backups`, size 2 GB, format APFS, encryption **256-bit AES**.
   - Choose a strong password and store it in your password manager.
   - Mount it before each backup. It appears at `/Volumes/D404-Backups`.
   - Unmount it afterwards.
3. **Backup passphrase file** (second layer, so a copied `.enc` file is useless on its own):
   ```bash
   openssl rand -base64 32 > /Volumes/D404-Backups/.passphrase && chmod 600 /Volumes/D404-Backups/.passphrase
   ```
   Keep a copy of this passphrase in your password manager. **Without it, the backups cannot be restored.**
4. **Connection string.**
   - In Supabase, open ▸ *Connect ▸ **Session pooler*** (port 5432) and copy the string. The direct connection is IPv6-only, and the IPv4 add-on is paid, so do not buy it.
   - Paste it only into the terminal: `read -rs DATABASE_URL && export DATABASE_URL`.
   - Never put it in a file, the repository or chat.
5. **Off-site copy (optional, free).**
   - Copy the **encrypted** `.enc` and `.sha256` files to a district-approved storage location, such as your school Google Drive or OneDrive, if district policy permits student data there.
   - Never copy an unencrypted `.dump`.

## 1. Make a backup (≈ 2 minutes)

```bash
cd /Volumes/D404-Backups
STAMP=$(date +%Y-%m-%d_%H%M) ; LABEL=weekly          # weekly | pre-release | quarter-end | holiday
pg_dump "$DATABASE_URL" -Fc --no-owner --no-privileges -f d404_${STAMP}_${LABEL}.dump
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in d404_${STAMP}_${LABEL}.dump \
  -out d404_${STAMP}_${LABEL}.dump.enc -pass file:.passphrase
shasum -a 256 d404_${STAMP}_${LABEL}.dump.enc > d404_${STAMP}_${LABEL}.dump.enc.sha256
rm d404_${STAMP}_${LABEL}.dump                        # keep only the encrypted copy
```

## 2. Verify the backup by restoring it (≈ 3 minutes; do this every time)

A backup only counts once a restore has been verified. Restore into a throwaway local PostgreSQL 17 instance (`brew services start postgresql@17`):

```bash
shasum -a 256 -c d404_${STAMP}_${LABEL}.dump.enc.sha256          # must print OK
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in d404_${STAMP}_${LABEL}.dump.enc \
  -out /tmp/d404_verify.dump -pass file:.passphrase
createdb d404_verify
pg_restore --no-owner --no-privileges -d d404_verify /tmp/d404_verify.dump
# Compare row counts of every table, hosted vs restored: the two outputs must be identical.
FP="select string_agg(format('%s=%s', t, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', t), false, true, '')))[1]::text), ' ' order by t) from (select tablename t from pg_tables where schemaname = 'public') x"
psql "$DATABASE_URL" -XAtc "$FP" > /tmp/hosted.txt
psql d404_verify -XAtc "$FP" > /tmp/restored.txt
diff /tmp/hosted.txt /tmp/restored.txt && echo "BACKUP VERIFIED"
dropdb d404_verify ; rm -f /tmp/d404_verify.dump /tmp/hosted.txt /tmp/restored.txt
```

Notes:
- `pg_restore` may warn about Supabase-only extensions and roles. Those warnings are expected. The row-count comparison is the test.
- Before a migration or a conversion, use the stricter `scripts/activate.sh` / `scripts/hosted-upgrade.sh` backup step. It also fingerprints table contents.
- A **production** backup restored anywhere keeps the production marker. Demo seeding and wiping stay refused on the restored copy too (rehearsed).

## 3. Schedule

| When | Label | Also |
|---|---|---|
| Every Friday after grading | `weekly` | Download the week's Canvas CSV and Gemini/Excel grading exports into the same encrypted image (`exports/YYYY-WW/`). |
| Before every release, migration or conversion | `pre-release` | Record the file name in HANDOFF.md next to the release. |
| Last school day of each quarter, after final grades | `quarter-end` | Also export the quarter's grade reports (PDF). |
| Last school day before any break of **7+ days** (Thanksgiving week, winter, spring) | `holiday` | See §4: the project may pause during the break. |

## 4. Paused Supabase project (free plan, 7 days of low activity)

**Facts** (Supabase docs, "Project Pausing"):
- Free projects with too few database requests over 7 days are paused.
- Supabase emails the owner about a week **before** pausing and again when it pauses.
- A paused project can be restored from the dashboard for **90 days**. It returns with its data and settings.
- After 90 days it can no longer be resumed in the dashboard. Only downloading the backup and migrating it remains.

**Before a long break:**
1. Take the `holiday` backup (§1–§2).
2. Optional: sign in to Dungeon 404 or open the Supabase dashboard once mid-break. "Typically a few user requests to the database each day" prevents pausing.

There is no automatic keep-alive: the external scheduler stays off.

**If it is paused** (you get an email, or the app shows an error and `/api/health` reports the database unavailable):
1. Supabase Dashboard ▸ the paused project ▸ **Resume project** ▸ confirm. This takes a few minutes and is free.
2. Open `https://<production address>/api/health`. It should report `"database":"connected"` and 15 migrations.
3. Sign in as the teacher and open Today's Classroom.
4. Do not change any environment variables. The connection string is unchanged.

**If it cannot be resumed** (over 90 days, or a failed restore):
1. Restore the newest verified backup into a **new** free project. This needs approval, and the account's 2-active-project limit applies. Never delete another project to make room.
2. Repoint `DATABASE_URL` on Production only.
3. Run the post-checks in `docs/PRODUCTION_DATABASE_PLAN.md` §9.

## 5. Restore after a mistake (approval-only)

The app never deletes students. It deactivates them, and corrections are recorded as new ledger rows. Prefer an in-app correction.

A database restore replaces everything since the backup, so it is a last resort:
1. Make a fresh backup of the current state first, even though it contains the mistake.
2. Restore the chosen backup into a throwaway local database and confirm it contains what you need.
3. With approval, restore onto the production project:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-privileges -d "$DATABASE_URL" chosen.dump
   ```
   Then run §2's comparison against the local copy, and the post-checks in PRODUCTION_DATABASE_PLAN.md §9.

## 6. Retention and deletion (district rules apply; defaults below need district confirmation)

- **Keep:**
  - the last 8 `weekly` backups;
  - every `quarter-end` backup until the end of the school year after it, then delete it;
  - `pre-release` and `holiday` backups for 30 days.
- **Delete** expired files from the encrypted image *and* from any off-site copy. Empty the Trash. Note the deletion date in your own log.
- **When a student's records must be deleted** (district request):
  - Delete in the app database first, using a reviewed procedure. One has not been written yet; it is a pre-enrollment requirement.
  - Backups taken before the deletion expire on the schedule above and must not be restored for any other purpose.
- **End of use:**
  - Take a final `quarter-end` backup.
  - Export grades as the district requires.
  - Delete the Supabase project (the teacher's decision).
  - Delete backups when the retention period ends.
- **Never:**
  - Commit a backup or export to GitHub.
  - Email one.
  - Store an unencrypted dump anywhere except `/tmp` during a verification run.
