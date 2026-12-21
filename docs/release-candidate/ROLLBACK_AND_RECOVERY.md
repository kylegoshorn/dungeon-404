# Rollback and recovery plan · January release candidate

Every action here is taken by the teacher (or with their explicit authorization). Agents do not deploy, promote, roll back or touch hosted data.

## 1. Application rollback (no data change)
- The release candidate contains no destructive migration and no change to existing columns. Every new migration only adds things. From the hosted state found on 21 Dec 2026 (17 recorded), the pending set is `015`, `016`, `080_student_pin_policy`, `090` and `091`.
- To roll back the app: in Vercel, use **Instant Rollback** to the previous production deployment. The previous code ignores the added columns and tables.
- Student PINs: the authentication changes keep existing credential hashes. No student credential is invalidated by deploying or rolling back. Legacy PIN replacement is a separate, teacher-driven workflow, and none was performed.

## 2. Database recovery
- Before any hosted migration: a verified, encrypted `pg_dump` (`scripts/d404-backup.sh`, `docs/BACKUP_AND_RECOVERY.md`). The Supabase Free plan has no automatic backups, so this file is the only backup.
- If a migration fails part-way: the app's runner applies all pending files in **one transaction** under an advisory lock, so any failure rolls back the whole run and records nothing. Stop, keep the error text, and do not retry by hand.
- If data integrity is in doubt after release: put the app in a safe state (roll back the app first). Restore the backup to a **throwaway local** database, compare the fingerprints, and decide with a reviewed plan. Never restore over production without a second verified backup of the current state.
- Removing the added objects is a reviewed manual step, never automatic. Restoring the pre-upgrade dump is preferred to hand-written `drop` statements.

## 3. Classroom fallbacks (no app change)
- Projector: the standalone projector routes stay available if the cockpit's shared window fails.
- Bell Work: if sign-in fails for the class, use paper Bell Work for that period. Nothing is marked absent automatically.
- Timer: the standalone timer display works without the cockpit.
- Grading: the Weekly Grading Center is used on Fridays. A problem there does not affect daily classroom use, and Canvas is changed only by importing a reviewed CSV.

## 4. Migration-name safety
- If `schema_migrations` records the old Ascension names (`080_ascension_progression.sql`, `081_ascension_row_security.sql`), the app's migration runner refuses to run and changes nothing. Follow `docs/MIGRATION_AND_DEPLOYMENT_READINESS.md` §6.

Exact step-by-step commands for backup, restore check, migration, deployment, PIN replacement and failure recovery are in [`HOSTED_RELEASE_INSTRUCTIONS.md`](HOSTED_RELEASE_INSTRUCTIONS.md).
