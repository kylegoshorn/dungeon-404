# Dungeon 404 · January release candidate

Branch: `feature/january-release-candidate` (not merged; not deployed). Student launch: **January 5, 2027**. Teacher workday rehearsal: **January 4, 2027**.

**Verdict:**
- **Ready for independent review as a release candidate.**
- **Not ready for hosted release.** Blockers:
  1. migration-history verification needs separate authorization;
  2. the January 4 physical rehearsal;
  3. authorization for any hosted activity.

## 1. Source checkpoints (verified on the remote before integration)

| Feature | Branch | Checkpoint | How it entered |
|---|---|---|---|
| Student iPad | `feature/student-ipad-p2` | `4d6b3a8` | Already an ancestor of Morning Setup |
| Morning Setup | `feature/morning-setup` | `cc14605` | Already an ancestor of Teach Live |
| Teach Live | `feature/teach-live` | `be4e841` | Already an ancestor of the cockpit |
| Unified Teacher Cockpit | `feature/unified-teacher-cockpit` | `b9d49ca` | Base of the release candidate |
| Authentication | `feature/auth-p2f-implementation` | `b59c065` | Merge `c74d1ac` |
| Ascension | `feature/ascension-release-readiness` | `1806d75` | Merge `efc7005` |

`main` (`bfc6ff4`) is an ancestor of all of them. Nothing already inherited through ancestry was re-applied. No source branch was changed.

## 2. Release candidate commits

| Commit | Change |
|---|---|
| `c74d1ac` | Merge authentication. Conflicts: `HANDOFF.md` (both sections kept) and `vercel.json` (union of opt-outs). `teacher.ts` and `tools.tsx` merged automatically: the roster section changed in auth, the XP section in the cockpit, with no overlap. IPAD-01/18 acceptance test moved from the removed `attemptStudentPin` to `signInStudent`. Every assertion was kept, and session checks were added. |
| `efc7005` | Merge Ascension. Conflicts: `HANDOFF.md`, `vercel.json` (union kept). `engine.ts` merged with the documented order intact. |
| `834f13a` | Ascension migrations renamed to `090`/`091` (provisional). The runner refuses databases that recorded the old names. Upgrade tests added. |
| `e8d194d` | `next` 16.3.0 → **16.4.6** (exact pin) and matching `@next/*`. Unused image optimizer disabled. |
| `eb5a36d` | Ascension touch targets raised from 44 px to 48 px. |
| `4a411ab` and later | Release candidate CI, QA scripts for both engines, two-grade grading round trip, lockout-recovery browser scenario, documentation. |

## 3. XP engine order (verified in the merged `src/lib/game/engine.ts`)

`awardXp`, in order:
1. request advisory lock (idempotency);
2. `lockStudent` (row lock);
3. `syncLifetimeLevel`, guarded by migration readiness;
4. update `students`;
5. insert the `xp_events` ledger row.

`undoXp`, in order:
1. event `FOR UPDATE`;
2. `lockStudent`;
3. stale `XpRevision` check ("XP changed in another tab…");
4. `syncLifetimeLevel`;
5. update;
6. compensating event.

Season rollover calls `preserveLevelsBeforeReset` before the reset. All of this runs inside one transaction per action. It is covered by engine.test, ascension-integration (PG16 concurrency) and ascension-acceptance.

## 4. Security remediation (Phase 2)

The source was the GitHub Advisory Database, via the npm registry's bulk advisory endpoint, checked independently of the Gemini review:

| next version | Advisories |
|---|---|
| 16.3.0 | **19** (5 critical, 2 high, 11 moderate, 1 low). High: GHSA-p3m5-59mp-jv5r (Server Actions denial of service), GHSA-cjq9-62q9-8jv4 (Image Optimization SSRF). Critical: GHSA-p293-qw3h-jr36, GHSA-2xp9-vwfh-vxw4, GHSA-vcvr-r3jv-pc5j, GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr. |
| 16.4.4 | 7 moderate |
| 16.4.5, **16.4.6**, 16.5.3 | 0 |

16.4.6 was chosen. It is the latest patch on the same minor line, so it needs no feature upgrade, and it is published with registry provenance. `npm audit signatures` could not run because the sigstore host is blocked in this environment, so it is not claimed.

The only other lockfile change is `@swc/helpers` 0.5.15 → 0.5.23, a transitive dependency of next. The app uses no `next/image`, `next/og`, `use cache` or edge runtime, so `images.unoptimized = true` removes the optimizer surface entirely.

Audit results:
- `npm audit --omit=dev`: **0 vulnerabilities**;
- full `npm audit`: **0**.

No lower-severity advisories remain to document.

## 5. Migrations

See `docs/MIGRATION_AND_DEPLOYMENT_READINESS.md`. Status: **numbering provisional; hosted readiness BLOCKED** until the read-only queries in §5 of that document are authorized and run.

## 6. Verification totals

The verification table is in the January release candidate section at the top of `HANDOFF.md`. Summary:
- PG16 full regression: 522 pass / 0 fail / 22 skipped benchmarks / 8 TODO;
- PGlite: 477 / 0 / 69 / 8;
- authentication: 119/119, 8/8 mutants, 6/6 on one core;
- migrations: 8/8;
- pre-migration compatibility: 53/53;
- browsers: 22/22 jobs, and Ascension 10/10 in each engine;
- typecheck, build and both audits pass.

Every acceptance scenario is in `docs/CLASSROOM_ACCEPTANCE_EVIDENCE.md`: 43 Pass, 13 Partial, 3 Physical, none failed.

## 7. Checklists

- January 4 rehearsal: `docs/release-candidate/JANUARY_4_REHEARSAL_CHECKLIST.md`
- January 5 launch: `docs/release-candidate/JANUARY_5_LAUNCH_CHECKLIST.md`
- Rollback and recovery: `docs/release-candidate/ROLLBACK_AND_RECOVERY.md`
- Screenshots: `docs/release-candidate/screenshots/` (teacher workspaces, Morning Setup, student iPad and lockout, in Chromium and WebKit) and `docs/ascension/` (Ascension in both engines)

## 8. Known minor observations (not fixed; out of scope or cosmetic)

- In the Teach Live seating-chart header, one outlined button's label has very low contrast in the screenshots. It is cosmetic. Review it on the projector and laptop on January 4.
- The Sign-in Security chip says "1 PIN need replacing" (grammar).
- QA script fixes: the Morning Setup browser script read the cockpit period picker on a page where the cockpit deliberately hides it. That was a stale script, already failing at `b9d49ca`, and it was fixed in the script, not the app. A WebKit-only navigation race after "Apply missed day" is now retried only for Playwright's "interrupted by another navigation" error. No assertions were changed.
