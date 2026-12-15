# Student-data retention and deletion (administrator only)

Dungeon 404 never deletes students in normal use. Teachers **deactivate** students, and their history is kept for grading and reports. A **deletion** permanently removes one or more students' records. It is used only when the district requires it, for example:
- a parent request under district policy;
- the end of the district's retention period;
- a student enrolled by mistake.

It is a command-line procedure for an **administrator** on the administrator's Mac. It is deliberately **not** a button in the web app.

> **Never run this against production for testing.** Every rehearsal of this procedure used fictional data on local databases (`tests/student-deletion.test.ts`, `scripts/rehearse-backup.sh`). No hosted records have been deleted.

## 1. Safeguards

| Requirement | How it is enforced (`src/lib/retention.ts`, `scripts/student-records.ts`) |
|---|---|
| Administrator only | `ADMIN_USERNAME` must be an **active admin** account in that database. Teachers, demo accounts and inactive accounts are refused. The administrator is recorded in the audit log. |
| Preview first | `preview` is read-only. It lists each student (name shown in the terminal only), every table and row count to delete, and every historical entry that will be redacted. It prints the exact confirmation phrase. |
| Explicit confirmation | `delete` requires `CONFIRM="DELETE <n> STUDENT(S) <code>"`. The code is a hash of the exact plan, so it changes if the student list or the data changes after the preview. |
| Verified backup required | `delete` requires `BACKUP_RECEIPT`, a `.verified.json` from `scripts/d404-backup.sh`. The receipt must: be `verified`; sit next to an encrypted file whose SHA-256 matches; be of **the same database**; and be **less than 24 hours old**. |
| Exact list | An ID that is not found refuses the whole deletion. Nothing is guessed. |
| All or nothing | One transaction, with a lock against concurrent deletions. The plan is rebuilt inside the transaction with row locks, and any surprise rolls everything back. |
| Unrelated students preserved | Only rows whose `student_id` or account is the target are deleted. Shared records are kept and only the target's name or ID is removed from them (§2). Tested: every other table's contents are unchanged. |
| No reintroduction by import | A one-way hash of each deleted school ID (a "tombstone") is stored. The roster import refuses that ID: *"Student ID … belongs to records deleted at the district's request."* |
| No reintroduction by restore | The ledger (§3) records hashes of the deleted accounts. `ledger-check` detects deleted students in a restored database, and `reapply` deletes them again. The backup helper warns when a backup predates a deletion. |
| No names in records | The ledger receipt and audit entry contain counts, hashes and the backup's checksum. They contain no names, school IDs or crawler names. |

## 2. What is deleted and what is redacted

**Deleted:**
- every row in every table with a `student_id` column for that student: XP ledger, Bell Work responses and revisions, attendance, check-ins, evaluations, make-ups, review flags, suggestions, grades, weekly XP rows, Live Checkpoint responses, inventory, loot, achievements, awards, showcase entries, contacts (school e-mail and Canvas ID), preferences and similar;
- the student's sessions, student record and sign-in account.

**Redacted** (the row stays because it also belongs to other students or to the class history):
- Seating charts: the student's seat becomes empty. Other seats do not move.
- Audit log entries, roster-import previews and receipts, grading snapshots, weekly-XP import receipts, announcements and any other text or JSON field that mentions the student:
  - the student's ID, account ID or crawler name, as a whole word, and the full real name, are replaced by **`[deleted student]`**;
  - JSON list entries that describe only that student are removed;
  - for example, "Maya helped [deleted student]" keeps Maya's entry.
- Any other reference to the account is set to empty where allowed. If a required reference would remain, the deletion stops.

**Kept:** class totals already reported outside the app, such as Canvas grades and exported spreadsheets. Delete those under district policy in those systems (§6).

## 3. Procedure

**Before you start:** obtain the district's written request; mount the encrypted backup image; have the student IDs (for example `NEMS-1234`). After migration 013 students have no school ID: use the **Dungeon 404 ID** (the UUID shown in the roster export / mapping file) instead; both kinds can be mixed in `STUDENT_IDS`. Run this outside class time.

```bash
cd ~/dungeon-404 && git pull -q
read -rs DATABASE_URL && export DATABASE_URL           # Supabase Session pooler string
export ADMIN_USERNAME=<your admin username>
export STUDENT_IDS="NEMS-1234 NEMS-5678"

# 1. Verified backup (required, valid for 24 hours)
bash scripts/d404-backup.sh backup pre-release        # must end with BACKUP VERIFIED

# 2. Preview (read-only). Check that the names and counts are exactly right.
npm run students:retention -- preview

# 3. Delete: paste the phrase the preview printed, and the receipt from step 1.
CONFIRM="DELETE 2 STUDENTS ab12cd34" \
BACKUP_RECEIPT=/Volumes/D404-Backups/d404_<date>_pre-release.verified.json \
npm run students:retention -- delete

# 4. Check
npm run students:retention -- ledger-check             # "Present in this database: 0"
unset DATABASE_URL ADMIN_USERNAME STUDENT_IDS
```

Afterwards:
- Note the date and the ledger file name in your retention log. Do not write the student's name in it.
- Eject the backup image.

## 4. The deletion ledger

The ledger is in `/Volumes/D404-Backups/deletions/` inside the encrypted image:
- `<date>-<plan>.json` per deletion: account IDs (random UUIDs), hashed school IDs, counts, and the backup checksum;
- `tombstones.txt`, the hashed school IDs.

**Keep the ledger longer than any backup.** Without it, a restored old backup cannot be cleaned.

The hashes are salted one-way SHA-256 values. On their own they do not reveal an ID. Treat the ledger as confidential anyway, because a known ID can be checked against it.

## 5. After restoring an older backup

Any restore follows BACKUP_AND_RECOVERY.md §5. Step 4 there is mandatory:
1. Take a new verified backup of the restored state.
2. Run `npm run students:retention -- reapply` with `ADMIN_USERNAME` and that `BACKUP_RECEIPT`.
3. Run `ledger-check`. It must report 0.

`ledger-check` exits with status 3 while any deleted student is present.

## 6. Retention settings that need district approval

These are proposals only. **Nothing is deleted automatically.** Confirm each with the district (records officer or student-data privacy contact) and write down the approved value before launch.

| Setting | Proposed default | Who decides |
|---|---|---|
| How long active-year student records are kept in Dungeon 404 | Current school year + 1 year, then deleted with this procedure | District records schedule |
| Deactivated students (moved, withdrawn) | Kept until end of school year, then deleted | District |
| Deletion on parent/guardian request | Within the district's deadline, using this procedure | District policy, FERPA and state law |
| `weekly` backups kept | Last 8 | District / teacher |
| `quarter-end` backups kept | Until the end of the following school year | District |
| `pre-release` and `holiday` backups kept | 30 days | Teacher |
| Off-site copies of encrypted backups | Only where the district approves storing student data | District IT |
| Exports (Canvas CSV, Gemini/Excel, PDF reports) | Same as `quarter-end` backups | District |
| Audit log | Same as the student records it describes (redacted on deletion) | District |
| Deletion ledger | Longer than the longest backup retention, then deleted with the backups | District |
| Whether a deleted ID may ever be re-enrolled (for example a returning student) | Allowed only after an administrator removes the tombstone with district approval | District |

**Re-enrolling a deleted student.** The tombstone blocks the ID permanently. Removing it is a manual, approval-only database step: delete the matching `tombstone:student:…` row in `app_secrets`. There is deliberately no button. The student then starts with no history.

## 7. Limitations
- East Time (migration 014): deleting a student account removes their East Time memberships and reports. East Time-only accounts (no `students` row) are found by their Dungeon 404 internal ID (the account ID shown on the team roster). The preview counts their `east_time_reports` and `east_time_members` rows; deletion removes those rows, the account and its sessions, and records a tombstone, exactly as for Computer Science students. Students on both a classroom and a team are deleted completely in one step. Tested in `tests/east-time.test.ts`.


- Information already copied **outside** Dungeon 404 is not reached. That includes Canvas, downloaded spreadsheets or PDFs, e-mails, screenshots and off-site backup copies. Delete those separately.
- Backups taken before a deletion still contain the student until they expire (§6). They are encrypted, kept in the image, and never restored without `reapply`.
- Free text that names a student only by a nickname or a partial name cannot be recognized automatically. Review the preview's "to redact" counts, and edit such text by hand in the app if needed.
- Supabase keeps no backups on the Free plan. There is no provider-side copy to purge.
