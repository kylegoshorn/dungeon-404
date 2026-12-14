# Parallel integration · Sprint 12 (Hall of Legends)

Branch `feature/hall-of-legends`, based on `feature/premium-command-center` @ `4e42c79`. Not merged into main, not rebased on any unfinished Work branch. Other work in flight:

| Assignment | Branch | Owner | Overlap with this branch |
|---|---|---|---|
| Dungeon 404 Intelligent Classroom (display, Lesson Library, Bell Work, attendance, Gemini grading, Canvas exports, parent reports) | `feature/intelligent-classroom` (planned; not on the remote when this sprint started) | ChatGPT Work | Navigation file and migration numbering only (see below) |
| Miller Bell Work (separate app) | separate repository | ChatGPT Work | None. Nothing in this repo touches it |

This branch did **not** modify: the projector display (`src/app/display/**`), Lesson Library / CFU curriculum, Bell Work, attendance, grading, Canvas exports, parent reporting, the XP engine (`src/lib/game/**`), XP thresholds, level rewards, help deductions, existing migrations, the student homepage, or the loot engine.

## Migration

| File | Status | Depends on | Safe to renumber? |
|---|---|---|---|
| `db/migrations/050_hall_of_legends.sql` | Prepared and tested locally (PGlite + Postgres 16). **Not applied** to hosted Supabase. | 001 core tables only (`classrooms`, `students`, `app_users`, `seasons`, `xp_events`). Optional runtime use of 006 `classroom_presentation` (quiet mode) is guarded by `presentationReady()`. | Yes. It is additive (5 new tables, RLS on, no changes to existing tables). |

**Numbering.** 050 was chosen as a reserved block (050–059) so it does not collide with the next sequential IDs (007, 008, …) the Intelligent Classroom branch is likely to take. Migrations run in filename order and are recorded by filename, so:

- If Intelligent Classroom also uses 050, rename this file to the next free number before either is applied to any shared database. Nothing in code refers to the filename.
- Do **not** rename it after it has been applied anywhere (the `schema_migrations` row is keyed by filename).
- Hosted order still requires 005 and 006 first (both pending approval). 050 does not depend on them, but apply in numeric order anyway.

Every recognition page checks `to_regclass('public.weekly_awards')` and shows "migration 050 required" instead of failing when the table is absent, so this branch deploys safely against the current hosted schema (001–004).

## Shared files changed

| File | Change | Conflict risk | Resolution |
|---|---|---|---|
| `src/components/navigation/groups.ts` | Filled the hrefs of three existing placeholder entries (`Student Showcase`, `Weekly Awards`, `Grade Leaderboards`); added `Hall of Legends` to teacher *Weekly Activities* and to crawler *Collection*; added `Student Showcase` to crawler *Collection*; added `Leaderboards` to crawler *Rankings*. | Medium if Intelligent Classroom edits the same arrays (e.g. `Classroom Display Tools`, `Mission Timer`). | Line-level merge; keep both sets of entries. Each destination must stay unique per role. |
| `tests/navigation.test.ts` | Removed the three placeholders above from the "disabled future tools" expectation. | Low/medium (same list). | The list should equal whatever placeholders still have no href after merging. |
| `FEATURE_PARITY.md`, `HANDOFF.md`, `AUTOMATION_PLAN.md`, `ART_MANIFEST.md` | Appended Sprint 12 sections at the end. | Low (append-only). | Keep both appended sections. |
| `scripts/art-prompts.ts`, `docs/art-manifest.json`, `docs/art-prompts.md` | 9 new art entries (award emblems, Hall banner). | Low. | Re-run `node --experimental-strip-types scripts/art-prompts.ts` after merging. |

Achievement definitions and the teacher dashboard (`/teacher`, `command-center.tsx`) were **not** changed. Recognition is reached from navigation only.

## New, isolated files

- Library: `src/lib/recognition/{awards,hall,leaderboards,showcase,recommend,hall-lines}.ts`
- Actions: `src/app/actions/recognition.ts`
- Teacher pages: `src/app/teacher/{awards,legends,leaderboards,showcase}/**`
- Crawler pages: `src/app/crawler/{legends,leaderboards,showcase}/**`
- Components: `src/components/recognition/{class-switch,safe-link}.tsx`
- Tests: `tests/{weekly-awards,hall-of-legends,leaderboards,showcase,recognition-recommend}.test.ts`

## Runtime dependencies on other features

- XP: only through `awardXp` / `undoXp` (unchanged), with category `weekly-award`.
- Announcements: inserts `kind='weekly-award'` / `'showcase'` rows; the existing feed and H.A.L.L. queue deliver them (quiet mode, CFU hold and shared-device scope already enforced there).
- Classroom quiet mode (006) and celebrations switch gate public award celebrations.
- No new environment variables, packages, external services or scheduler jobs.

## Suggested merge order

1. Merge Intelligent Classroom and this branch independently into an integration branch (not main).
2. Resolve `groups.ts` and `navigation.test.ts` by hand; run `npm test` and `python3 tests/navigation_browser.py`.
3. Agree final migration numbers, then request hosted approval for 005, 006, the Intelligent Classroom migrations and this one, in numeric order.
