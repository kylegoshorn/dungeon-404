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

## 8. Verification on this branch (Node 22.23.5, PostgreSQL 16.15) — final corrections

| Run | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| Ascension suites on PostgreSQL 16 (`tests/ascension-*.test.ts`: acceptance, attributes, evolution, idempotency, integration, server) | 35 | **35** | 0 | 0 |
| Full suite on PostgreSQL 16 (`TEST_DATABASE_URL`, concurrency 1) | 366 | **366** | 0 | 0 |
| `npm test` (PGlite) | 366 | 362 | 0 | 4 (real-PostgreSQL concurrency tests) |
| Pre-migration compatibility: Bell Work, CFU, weekly XP/awards, engine, season suites with `D404_TEST_WITHOUT_ASCENSION=1` (schema without 080/081) | 51 | **51** | 0 | 0 |
| Browser acceptance, Chromium (Playwright 1.63, local production server) | 10 steps | **10** | 0 | no browser errors |
| Browser acceptance, WebKit 26.6 (Playwright 1.63, same server) | 10 steps | **10** | 0 | no browser errors |
| `tsc --noEmit`; `NEXT_TELEMETRY_DISABLED=1 npm run build` | — | exit 0 | — | — |

Earlier runs (checkpoint `655ebf0`): scratch merge with unified cockpit `b9d49ca` 402 pass / 0 fail / 14 todo; scratch
merge with auth `551681b` fails only the expected duplicate-`080` test (section 6). `npm run build` rewrites generated
art-review files; they were restored, not committed.

## 9. Final Ascension corrections (review findings L-1, L-2) and classroom acceptance

The Gemini Ascension review file was not among this session's attachments; L-1 and L-2 were implemented from the
assignment's description of them.

### L-1 — request ids keyed by canonical payload

- `src/lib/ascension/request-keys.ts`: the request id is a function of (kind, progress version, canonical payload).
  Same payload at the same version → same id; a changed allocation or stage, or a new version → a new id.
- The id is settled (forgotten) only after a definitive server answer. A lost response keeps it, so pressing the
  button again replays the stored result instead of applying twice. Controls never stay disabled: the panel shows
  "The connection dropped… press the button again to retry."
- Stale versions are still refused by the server; the panel then reloads current values
  (`router.refresh()`) and asks the student to review and confirm again. The server checks replay before version, so
  an identical retry still replays after the version moved.
- Tests (`tests/ascension-idempotency.test.ts`, 11 + browser): lost allocation retried once; changed allocation after
  a loss gets a new id and a stale refusal, then recovers; deliberate repeat applies twice; pre-fix id reuse refused;
  evolution lost/changed/retried; lost response followed by a level-up.

### L-2 — readiness

- The character page calls `ascensionReady()` (both `ascension_progress` and `ascension_events`) instead of checking
  one table. With either missing, the page renders without the panel; XP awards, corrections and season resets still
  work (unit tests drop each table; the browser run renames each table in turn and restores it).

### Touch targets

- Stage, −/+ and Confirm buttons are now at least 44 × 44 px (they were 29 px on tablet emulation). Asserted in the
  browser run.

### Acceptance scenarios (fictional seed data, isolated local database)

| # | Scenario | Result | Where verified |
|---|---|---|---|
| 1 | Concurrent class XP awards and corrections while students allocate | **Pass** (8 students, 3 bulk rounds racing allocations, then an undo; exact XP, no overspend, lifetime kept) | `ascension-acceptance` on PostgreSQL 16. **Pending integration:** Teach Live UI and the cockpit's stale-tab correction refusal (`undoXp` `expected` revision) exist only on `b9d49ca` |
| 2 | Live level-up, then allocation | **Pass** (14 → 18; 51 points; allocation saved) | test + Chromium + WebKit |
| 3 | Level-lowering correction | **Pass** (XP level 14, lifetime 18, allocations and appearance kept) | test + Chromium + WebKit |
| 4 | Season reset keeps lifetime progression | **Pass** (XP/level/floor 0/1/1; lifetime 18; vanguard kept) | test + Chromium + WebKit |
| 5 | Pre-migration compatibility | **Pass** (51 suites' tests without 080/081; browser: either table missing → panel hidden, XP works; restored → panel returns) | PGlite + Chromium + WebKit. Applying to a hosted preview database was not done (no hosted access) |
| 6 | Cross-teacher authorization; respec reason recorded | **Pass at server/database level** | `ascension-acceptance`. **Pending:** no teacher respec screen exists (server action only) |
| 7 | Character portrait fallback | **Pass** (tiny-dinosaur girl, adventurer stage → earlier portrait with notice) | Chromium + WebKit |
| — | Lost-response retries | **Pass** (first POST aborted in the browser; retry replayed; one event; version +1) | test + Chromium + WebKit |
| — | Desktop (1440 × 900) and tablet (iPad Pro 11 emulation) layouts | **Pass** (no horizontal overflow; smallest control 44 px) | Chromium + WebKit |

**Not verified:** physical iPad, iOS Safari. WebKit 26.6 in Playwright on Linux is the Safari engine, not Safari on
iPadOS; touch, on-screen keyboard and iPadOS font rendering were not exercised.

### Acceptance runs (how to repeat)

1. Throwaway PostgreSQL 16; create a `d404…` database, migrate and seed; set JellyNinja94 to `race-slime` with
   `avatarAppearance` `boy` and CosmicYeti71 to `girl`.
2. `npm run build`; `DATABASE_URL=<that db> DEMO_MODE=true npx next start -p 3415`.
3. `node scripts/ascension-e2e-tls.cjs` (local self-signed HTTPS on 3416: the production session cookie is Secure,
   and WebKit does not treat `http://localhost` as secure).
4. `E2E_BASE=https://localhost:3416 E2E_DATABASE_URL=<that db> E2E_BROWSER=chromium|webkit node scripts/ascension-e2e.cjs`.
   The script refuses any database that is not a local `d404…` database. Reset the database between engines.

Screenshots (`docs/ascension/`, `chromium-*` and `webkit-*`): `desktop-panel`, `lost-response`, `evolution-vanguard`,
`after-season-reset`, `portrait-fallback`, `tablet-character`, `tablet-panel`, plus `*-results.json`.

## 10. Known limitations and remaining integration requirements

- Migration `080` collision with auth (`080_student_pin_policy.sql`): rename the Ascension files to `090_/091_` only
  after a read-only check that no persistent database recorded them (section 6). Not renumbered here.
- Unified cockpit `b9d49ca`: keep the order stale-correction check → lifetime sync → XP update in `engine.ts`
  (section 4–5); rerun acceptance scenario 1 through Teach Live after integration.
- `vercel.json`: union of both branches' entries at integration.
- Teacher respec has no screen (server action only).
- Opening the character page takes the student row lock briefly (`ownProgress`).
- Lifetime peaks lost before migration 080 cannot be reconstructed; apply 080 before a season reset.
- Regaining a level within a season can repeat the H.A.L.L. level-up announcement (no duplicate loot or points).
- Attributes have no gameplay effect yet; only slime-boy evolution art exists; stage buttons show raw stage ids.
- Physical iPad / Safari not tested.
