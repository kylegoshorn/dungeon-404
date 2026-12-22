# Launch deployment and rollback (classroom experience release)

**Nothing in this document has been executed by an agent.** The teacher runs each step, after explicit authorization. Agents do not:
- deploy, promote, merge or roll back;
- change Vercel variables or credentials;
- touch the hosted database.

## Facts (22 Dec 2026, read-only `git fetch`)
| Fact | Value |
|---|---|
| Launch branch | `feature/classroom-experience-launch` (final commit in `HANDOFF.md`) |
| `origin/main` and `origin/staging` | both at `ab6e745` (the approved release candidate). Both are ancestors of the launch branch, so they can be **fast-forwarded**; no merge commit is needed. |
| Database | Additive migrations `100`, `101`, `102` (`PRODUCTION_MIGRATION_100_102.md`). The hosted migration state must be confirmed by that script's `prepare` (17 or 22 files). |
| Vercel variables | No new variable is needed. `AUTO_MIGRATE=false` stays as it is. `LOCAL_PGLITE_DIR` and `FAKE_NOW` are local-only and must **not** be added to Vercel. |
| Cost | No new paid service. |

## Order of operations (quiet window, e.g. Jan 2–3, 2027)
1. **Verified encrypted backup** (`docs/release-candidate/HOSTED_RELEASE_INSTRUCTIONS.md` §A).
2. **Migrate**: `PRODUCTION_MIGRATION_100_102.md`. Step 1 is needed only if the database still has 17 files; step 2 is the launch upgrade.

   The old app keeps working on the upgraded schema, so there is no downtime between the migration and the deploy.
3. **Staging first:**
   ```
   git push origin <launch commit>:staging
   ```
   On the staging site, run the teacher acceptance checks marked ★ in `ACCEPTANCE_GUIDE.md` with the demo accounts.
4. **Production:** fast-forward only, never a merge commit:
   ```
   git push origin <launch commit>:main
   ```
   Vercel builds `main`. Wait for **Ready**, then open the site and sign in as the teacher.
5. **Smoke test (5 minutes):**
   - Morning Setup loads the three grades;
   - Teach Live shows **Automatic** during a scheduled period;
   - Cookbook opens;
   - Academic Calendar opens;
   - Enrollment shows every class **LOCKED**;
   - Rehearsal shows the REHEARSAL banner;
   - a CFU quick check with a 15 s countdown shows "Time's up" on the teacher view and the projector.

## Rollback
| Problem | Action | Data effect |
|---|---|---|
| The new app misbehaves | Vercel → Deployments → previous production deployment → **Instant Rollback** (or `git push --force-with-lease origin ab6e745:main` only if you decide to reset the branch) | None. The old code ignores the new tables. |
| A migration step stopped | Nothing was applied (one transaction). Keep the message and send it to Claude. | None |
| The 22-file schema must come back | `db/ops/rollback-100-102.sql` (refuses while the new tables hold data) | Removes only the 9 empty new tables and restores one check |
| Data must be restored | Restore the verified encrypted backup (`docs/BACKUP_AND_RECOVERY.md`) | Back to the backup moment |

Classroom fallbacks are unchanged (`docs/release-candidate/ROLLBACK_AND_RECOVERY.md` §3): paper Bell Work, the standalone projector and timer routes, and grading on Friday only.

## Not part of this release
- No production data conversion (`prod:convert`).
- No content sync.
- No change to retention jobs or credentials.
- Race unlock level stays an administrator setting.
