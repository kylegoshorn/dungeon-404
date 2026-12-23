# Launch deployment and rollback (classroom experience release)

**Nothing in this document has been executed by an agent.** The teacher runs each step, after explicit authorization. Agents do not deploy, promote, merge, roll back, change Vercel variables or credentials, or touch the hosted database.

The ordered, step-by-step Mac Terminal procedure is **`docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`**. This page gives the facts and the decisions behind it.

## Facts (23 Dec 2026)
| Fact | Value |
|---|---|
| Release branch | `feature/premium-unified-experience` (final commit in `HANDOFF.md`). It contains the classroom-experience launch work (`2471c04`) and the premium experience (`c3227fa`). |
| `origin/main` and `origin/staging` | both at `ab6e745`, the approved production baseline. Both are ancestors of the release branch, so they can be **fast-forwarded**; no merge commit. |
| Production database | `jlcadmjgqupqjjjfajma`, **already converted** (`prod:convert` done; `dungeon404:production` marker; legitimate staff accounts), **22 migrations** (the `ab6e745` set) |
| Database change | additive migrations `100`, `101`, `102` only, via `scripts/hosted-upgrade-launch.sh` **production mode** (`PRODUCTION_MIGRATION_100_102.md`). Never `prod:convert` again; never reset or reseed. |
| Staging | **May share the production database.** Do not assume a separate one. No fictional records are ever created on a hosted deployment. Fictional acceptance runs locally (`docs/premium-experience/LOCAL_ACCEPTANCE_MAC_IPAD.md`). |
| Vercel variables | None new. `AUTO_MIGRATE=false` stays. `LOCAL_PGLITE_DIR` and `FAKE_NOW` are local-only and must **not** be added to Vercel. |
| Cost | No new paid service. |

## Order of operations (quiet window, e.g. Jan 2–3, 2027)
1. **Read-only verification:** `production-preflight`, plus `db/ops/launch-preflight-readonly.sql`.
2. **Mount and check the vault:** `/Volumes/D404-Backups`, mounted from `~/Documents/D404-Backups.dmg`, then `d404-backup.sh vault-check`.
3. **Encrypted backup and 4. restore verification:** `production-prepare`.
5. **Authorization:** after the Gemini delta review, in writing.
6. **Migrate:** `production-migrate`.
7. **Verify:** `production-verify`, plus the SQL cross-check.

   The old app keeps working on the upgraded schema, so there is no downtime between the migration and the deploy.
8. **Acceptance:** the local Mac sandbox with physical iPads (fictional), then a read-only smoke check on the hosted site with the real teacher account.
9. **Deploy, fast-forward only:** `git push origin <commit>:staging` (optional), then `git push origin <commit>:main`. Wait for **Ready**.
10. **Rollback and forward recovery:** see the next section.

## Rollback
| Problem | Action | Data effect |
|---|---|---|
| The new app misbehaves | Vercel ▸ Deployments ▸ previous production deployment ▸ **Instant Rollback** (`ab6e745`) | None. The old code ignores the new tables. |
| A migration step stopped | Nothing partial (one transaction). Re-running `production-migrate` either continues safely or verifies without re-applying. | None |
| The 22-file schema must come back | `rollback-check` (read-only). Only if **SAFE**: `db/ops/rollback-100-102.sql`. If **UNSAFE**: do not roll back; fix forward. | Removes only the 9 empty new tables and restores one check |
| Data must be restored | Last resort, with Claude's help: the verified encrypted backup in the vault, after `scripts/d404-restore-gate.sh` passes (`docs/BACKUP_AND_RECOVERY.md`). Never the pre-conversion quarantine. | Back to the backup moment |

Classroom fallbacks are unchanged (`docs/release-candidate/ROLLBACK_AND_RECOVERY.md` §3): paper Bell Work, the standalone projector and timer routes, and grading on Friday only.

## Not part of this release
- No production conversion (already done; never repeated).
- No content sync.
- No change to retention jobs or credentials.
- The quarantine is disposed of separately on January 12, by its own procedure.
