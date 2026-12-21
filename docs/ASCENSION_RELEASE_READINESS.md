# Ascension release readiness — 2026-12-21

Branch `feature/ascension-release-readiness`, from `feature/ascension-system` at `ee5a6ab` (remote tip verified before
starting). Isolated work only: no authentication, unified cockpit, Morning Setup, Teach Live, iPad, QA or Miller Bell
Work branch was changed; no merge; no hosted database access; no deployment (`vercel.json` disables Git deployments
for this branch, and Vercel lists none). Fictional data only. Scratch trial merges were made in throwaway worktrees and
discarded.

## 1. What exists (unchanged, approved functionality)

| Area | Implementation | Status |
|---|---|---|
| Lifetime level (high-water mark) | `ascension_progress.highest_level`; `syncLifetimeLevel` from `awardXp`/`undoXp`; `preserveLevelsBeforeReset` before a season reset | complete |
| Attribute points | 3 per level above 1, kept after XP corrections and season resets, never re-awarded on regain (`attributes.ts`) | complete (no gameplay effect yet, by design) |
| Allocation | student-only, optimistic `version`, idempotent `request_id`, audit in `ascension_events` | complete |
| Evolution appearance | five stages at lifetime levels 1/5/10/15/20; selection limited to unlocked stages; art fallback to the existing portrait | complete; only the slime-boy proof-of-concept art exists |
| Teacher correction (respec) | `resetForStudent`, class-scoped, reason + request id, audited | **server only, no teacher UI** |
| Row security | migration 081 enables RLS on both tables (server-only access, like the other tables) | complete |

Not implemented (listed in `docs/ASCENSION_CONTINUATION.md` as future work; **not built here**, no new features were
added): seasonal race availability, the 12 classes / 36 specializations, equipment modifiers, milestone celebrations,
next-milestone presentation, H.A.L.L. Ascension effects, teacher-facing reset UI, further evolution artwork.

## 2. Defect found and fixed on this branch

**XP stopped working wherever the Ascension migration was not applied** (verified by a failing test before the fix).
`awardXp`, `undoXp` and the season rollover called into `ascension_progress` unconditionally, so deploying this code
before migration 080 would make *every* XP award fail (Teach Live, quick/bulk XP, Bell Work, CFU, weekly import,
weekly awards, keycard bonuses) with `relation "ascension_progress" does not exist`, and season creation would fail.
Fix (`a9b540d`): `ascensionReady(q)` (uncached `to_regclass`, the same convention as `bellReady`) — the XP and season
hooks are no-ops until both tables exist; student/teacher Ascension actions return "Ascension is not available yet".
When the migration is applied later, its backfill records every student's current level and syncing continues
(tested). The character page already had this guard.

## 3. Behavioral verification (database-backed, `tests/ascension-integration.test.ts` + `tests/ascension-server.test.ts`)

| Requirement | Test |
|---|---|
| Rollout without migration 080/081: XP award, correction, season reset work | `Ascension migrations not applied yet…` |
| Migration applied after XP moved: backfill = current level; later awards sync; one level event | `migration applied after XP already moved…` |
| Lifetime progression, multi-level gain, 3 points/level | `XP corrections…`, `persistent progression…` |
| XP corrections (`undoXp`) keep lifetime level and points; regain awards nothing twice; new high awards exactly the difference | `XP corrections…` |
| Existing level rewards: per-season level boxes not duplicated on regain | `XP corrections…` |
| Duplicate XP request id: one ledger row, one lifetime level event, version +1 | `duplicate XP request…` |
| Character, race, class, equipment (incl. companion slot), prefs, salvage, inventory, achievements, loot boxes, objectives and the XP ledger untouched by allocation, appearance and respec | `Ascension never changes…` |
| Cross-student isolation (request id of another student is refused, balance untouched); teacher of another class cannot reset; staff cannot use student actions | `cross-student and cross-teacher isolation` |
| Season reset keeps lifetime level, points and the unlocked appearance; stage above the lifetime level refused; `carryXp` changes nothing | `season reset…` |
| Real parallel connections (PostgreSQL 16): two allocations on one version → exactly one saved | `concurrency: two allocations…` |
| Same allocation retried on 3 connections at once → applied once | `concurrency: the same allocation…` |
| XP level-ups racing allocations and a season reset → no deadlock, lifetime level = ledger peak, no overspend | `concurrency: XP level-ups racing…` |
| Teacher respec: duplicate request, audit events, scope | `authorization, teacher reset…` |

Achievement interaction: Ascension does not call or change the achievement engine; `checkAchievements` still runs
from the existing level/XP paths, and earned achievements are unchanged by every Ascension action (tested).
Lock order invariant: a progress row is only ever locked while its student row is already locked (`lockProgress`
takes the student row first; the season reset locks all students in id order before upserting progress). Ascension
therefore adds no new lock cycle to the XP engine.

## 4. XP engine: Ascension vs unified cockpit `b9d49ca`

The cockpit changes one function in `engine.ts`: `undoXp(q, eventId, actorId, expected?: XpRevision)` refuses a
correction when the student's `{xp, ledger rows, undone rows}` changed since the page loaded (checked right after
the student lock), plus `xpRevision()`. Teach Live / bulk awards (`awardXpAction`) lock students in sorted id order
with per-student request ids; `undoRequestAction` undoes per student with the same revision check.

Ascension inserts `syncLifetimeLevel` after the XP computation in `awardXp` and `undoXp`.

Trial merge (scratch, discarded): `engine.ts` merges **without conflict** and in the correct order — revision check,
then lifetime sync, then the XP update — so a stale correction is refused before any Ascension write. Ascension never
writes `xp_events` or `students.xp`, so it cannot change an `XpRevision` or cause a false "changed in another tab".
Only `HANDOFF.md` and `vercel.json` conflict textually. Merged tree: `tsc` clean; Ascension + engine + season + Bell
Work + weekly XP + migrations tests 50/50 on PostgreSQL 16; full-suite result in section 8.

## 5. Semantic integration plan (for whoever integrates; not done here)

1. Integrate the unified cockpit and Ascension first (no migration overlap). Resolve `vercel.json` as the **union** of
   every `git.deploymentEnabled` opt-out (classroom-acceptance-tests, student-ipad-p2, morning-setup, teach-live,
   unified-teacher-cockpit, auth-p2f-implementation, ascension-release-readiness, and the integration branch itself);
   keep `regions: ["iad1"]`. `HANDOFF.md`: keep both histories, newest first, delete nothing.
2. In `undoXp` keep the order: `lockStudent` → cockpit `expected` revision check → `syncLifetimeLevel` → XP update.
   Keep `awardXp`'s request advisory lock → `lockStudent` → `syncLifetimeLevel` → update. Do not move the lifetime
   sync before the student lock (it would break the lock-order invariant above).
3. Keep `ascensionReady` in the hooks until migration 080/081 (or their final names) are applied everywhere.
4. Then integrate authentication (`551681b`, after its review). Its only overlaps are `HANDOFF.md`, `vercel.json` and
   the migration number (section 6); it does not touch the XP engine, season rollover or the character page.
5. After each step run: Ascension tests, `engine`, `season`, the cockpit's XP-correction tests, `migrations`, full suite
   on PostgreSQL 16, `tsc`, production build.

## 6. Migration 080 collision (auth `080_student_pin_policy.sql` vs Ascension `080_ascension_progression.sql`, `081_ascension_row_security.sql`)

How the runner works (`src/lib/db.ts migrate`): files are applied in lexical order and recorded **by full file name**
in `schema_migrations`; any file not yet recorded is applied, whatever its number. So the two `080_*` files do not
collide at runtime. They do collide with `tests/migrations.test.ts` ("ids are unique"), which fails in a merged tree
(19 unique ids for 20 files; reproduced in a scratch merge).

Measured in a scratch merge (PGlite):

| Scenario | Result |
|---|---|
| Fresh database, Ascension renamed to `090_/091_` | OK |
| Auth `080` applied first, then Ascension as `090/091` | OK |
| Ascension applied as `080/081`, then auth `080`, names kept | OK |
| **Ascension already applied as `080/081`, then renamed to `090/091`** | **FAIL**: `relation "ascension_progress" already exists` (the renamed file is "new" to the runner and its `create table` is not idempotent; the whole migrate run rolls back) |

Recommendation (do **not** rename until the application history is established):

1. Establish history, read-only, on every persistent database that may have run this code (hosted production, any
   preview/staging database, any shared demo database): `select name from schema_migrations where name like '08%' or
   name like '09%' order by name;` (local PGlite and throwaway test databases do not count).
2. If **no** persistent database has `080_ascension_progression.sql` or `081_ascension_row_security.sql`: rename them
   to `090_ascension_progression.sql` and `091_ascension_row_security.sql` in the integration branch (content
   unchanged), keep auth's `080_student_pin_policy.sql` (under independent review; untouched), and the unique-id test
   passes. Final order: … `070_account_security` → `080_student_pin_policy` → `090_ascension_progression` →
   `091_ascension_row_security`.
3. If **any** persistent database already recorded the Ascension `080/081` names: keep those names, and instead give
   the not-yet-applied file the new number (if auth's `080` is also unapplied there, rename it to `082_…`), and adjust
   the unique-id expectation only with that decision documented. Never rename a file that a persistent database has
   recorded.
4. The two migrations are independent (auth adds a column to `app_users`; Ascension adds two new tables), so either
   order is safe once names are settled.
5. Hosted application of any of them needs explicit approval, through the existing hosted upgrade runbook.

## 7. Three-world student experience

`src/lib/worlds.ts` presents the nine weekly floors as three worlds (Boot Sector 1–3, Code Caverns 4–6, Nexus Heights
7–9, boss at the end of each world) from `students.current_floor`; individual XP levels (1–20) are explicitly separate.
Ascension uses only the lifetime XP level and the character page; it does not read or write floors, worlds, bosses or
objectives. The season reset still returns students to Floor 1 (unchanged). Evolution stages (5) do not map onto
worlds (3) — a product decision to confirm, not a defect. The `ascended` stage is reachable only at the maximum level
20 of the default thresholds; schools with custom thresholds of fewer levels cannot reach later stages.

## 8. Verification on this branch (Node 22.23.5, PostgreSQL 16.15)

| Run | Tests | Pass | Fail | Skipped / todo |
|---|---|---|---|---|
| Ascension tests on PostgreSQL 16 (`ascension-integration`, `ascension-server`) | 12 | 12 | 0 | 0 |
| `npm test` (PGlite) | 350 | 347 | 0 | 3 skipped (real-PostgreSQL concurrency tests) |
| Full suite on PostgreSQL 16 (`TEST_DATABASE_URL`, concurrency 1) | 350 | **350** | 0 | 0 |
| `tsc --noEmit`; `NEXT_TELEMETRY_DISABLED=1 npm run build` | — | exit 0 | — | — |
| Scratch merge with unified cockpit `b9d49ca`: full suite on PostgreSQL 16 | 416 | 402 | 0 | 14 todo (the cockpit's pending physical-iPad / hosted acceptance placeholders) |
| Scratch merge with auth `551681b`: `tests/migrations.test.ts` | 2 | 1 | **1** (duplicate `080` id, expected; section 6) | — |

The rollout-safety test failed on `ee5a6ab` before the fix (`relation "ascension_progress" does not exist`) and passes
after it. `npm run build` rewrites two generated art-review files; they were restored, not committed.

## 9. Known limitations and remaining classroom acceptance scenarios

Limitations (not fixed; Ascension-specific but outside "verified defect" scope or needing product decisions):

- Teacher respec exists only as a server action; there is no teacher screen.
- Opening the character page runs `ownProgress` in a transaction that locks the student row (`FOR UPDATE`) and may
  insert the progress row. Contention with a simultaneous XP award is brief, but a read path takes a write lock.
- After "Progress changed. Reload…" the panel keeps its stale version until the page is reloaded (the message says
  so). The client keeps one request id per attempt, so a retry after a lost response is replayed safely.
- Lifetime peaks reached and then lost *before* migration 080 cannot be reconstructed (the backfill uses the current
  level). Run the migration before a season reset.
- Within one season, regaining a level after a correction can repeat the H.A.L.L. "level up" announcement (existing
  engine behavior; loot boxes and Ascension points are not duplicated).
- Attributes have no gameplay effect yet; only the slime-boy evolution art exists (other races fall back to their
  current portrait); stage buttons show raw stage ids.
- Not tested on a physical iPad or Safari; no browser pass was run in this assignment.

Classroom acceptance scenarios still to run (fictional class, before release):

1. Teach Live: award +XP to a whole class while several students have the character page open and allocate points;
   then correct one award from the cockpit (stale-tab refusal must still work).
2. A student levels up in Teach Live, then opens Ascension: points = 3 × (lifetime level − 1); allocate and refresh.
3. Teacher correction lowers a level: the student keeps points and the unlocked appearance.
4. Start a new season without carrying XP: lifetime level, points and appearance survive; floors return to World 1.
5. Deploy the code before migration 080 on a preview database: XP, Bell Work, CFU and weekly import work; the
   Ascension panel is hidden. Apply 080/081: the panel appears with current levels.
6. Teacher of another class cannot reset; respec is recorded with a reason.
7. iPad (Safari): allocation buttons, appearance selection and the portrait fallback.
