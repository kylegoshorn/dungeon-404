# Independent review brief · Dungeon 404 classroom experience sprint

You are reviewing the change set from `ab6e745` (the approved January release candidate) to the commit in `PACKAGE_INFO.txt`, on branch `feature/classroom-experience-launch`.

Dungeon 404 is a classroom game for one middle-school CS teacher, with six classes (grades 6–8) on shared iPads. Stack: Next.js 16 app router with server actions, React 19, PostgreSQL (Supabase in hosted use, PGlite locally), Node 22.

## What is in this package
| Path | Contents |
|---|---|
| `CHANGES.patch`, `CHANGES.stat.txt`, `COMMITS.txt` | The whole sprint as one diff (images and lockfile excluded) and the per-phase commits |
| `src/`, `db/`, `tests/`, `scripts/`, `.github/workflows/` | Full source at the reviewed commit |
| `docs/classroom-experience/` | Phase write-ups A–I, `REQUIREMENT_MATRIX.md`, `TEST_RESULTS.md`, `SECURITY_REVIEW.md`, `PRODUCTION_MIGRATION_100_102.md`, `DEPLOYMENT.md`, `ACCEPTANCE_GUIDE.md`, teacher guides, screenshots (browser emulation) |
| `evidence/` | Test and browser-matrix summaries from the local runs |
| `HANDOFF.md` | Top section: this sprint's status |

**Not included:** credentials, environment files, any database or dump, production data and real student information. All test data is fictional. The package was built by `scripts/build-review-package.sh`, which takes only committed files and refuses to finish if it finds credential patterns, personal email addresses, env files or database files.

## Please focus on
1. **Authorization boundaries.**
   - New server actions: `src/app/actions/{registration,classrooms,calendar,cookbook}.ts`; changed: `cfu.ts`.
   - Teacher vs administrator rules: `src/lib/season/authority.ts`, `src/lib/classroom/manage.ts`.
   - Cross-teacher isolation.
2. **Public self-registration** (`src/lib/enrollment/registration.ts`, migration `100`):
   - lock enforcement under concurrency (`FOR SHARE` vs row lock);
   - code invalidation;
   - the PIN-conflict design (no oracle);
   - rate limits;
   - ticket hashing;
   - retention.
3. **Private teacher notes** (`src/lib/cookbook/server.ts`): confirm they cannot reach student pages, the projector, student APIs, the Bell Work snapshot or exports.
4. **History preservation:**
   - Cookbook reorders and permanent edits (`src/lib/cookbook/*`);
   - calendar shifts (`src/lib/calendar/*`);
   - Morning Setup scopes.

   IDs must never change, and published or taught lessons must never move.
5. **CFU timing** (`src/lib/cfu/server.ts`, `src/app/teacher/cfu/countdown.tsx`):
   - server-authoritative expiry;
   - auto-reveal only for scored checks;
   - duplicate-launch guard (8 s window);
   - `reveal_now`.
6. **Rehearsal** (`src/lib/rehearsal/server.ts`, `scripts/rehearsal-sandbox.sh`): the read-only transaction, and that nothing can reach a hosted database.
7. **Migrations `100`–`102` and the upgrade path:**
   - additive only, row-level security, no grants;
   - `scripts/hosted-upgrade-launch.sh` checks (hash pins, baseline, post-verification);
   - `db/ops/rollback-100-102.sql` safety refusals.
8. **Requirement coverage:** check `REQUIREMENT_MATRIX.md` against the code; flag anything marked Done that is not.

## Known limitations (already reported; no need to re-flag unless you disagree)
- Race selection at character creation follows the approved level-3 unlock. An administrator may lower **Race unlock level**, which stays administrator-only by instruction.
- In Morning Setup, save then lock are two actions.
- The Cookbook disables drag while a filter is active.
- Live rehearsal of displays, CFU and onboarding uses a local sandbox, not a hosted one.
- The registration rate limit is per network address, and school Wi-Fi shares one address.
- No physical iPad, school Wi-Fi or projector testing has been done. All iPad results are Playwright emulation at 768×1024 and 1024×768.

## Requested output
For each finding:
- severity (Critical / High / Medium / Low / Info);
- file and line;
- a concrete failure scenario;
- a suggested fix.

Then a verdict: approve, approve with corrections, or reject.
