# Parallel integration · The Convergence (`feature/convergence`)

`feature/crawler-intake` (Claude) and `feature/intelligent-classroom` (ChatGPT Work) are merged into one branch. Any further parallel work should branch from `feature/convergence`.

**Sprint 18 (`feature/curriculum-engine`, from `181190b`):** adds two additive migrations: **`011_curriculum_engine.sql`** (7 tables: curriculum imports, quarters, items, item versions, pacing plans, pacing entries, curriculum links) and **`012_mission_timer.sql`** (`mission_timers`). No existing migration file was changed. The **next free numbers are now 013** (Bell Work / classroom block) **and 071** (security block). Shared pieces other work must respect:
- `lessonBody` gains the optional fields `openingMode`, `opening`, `location`, `standards`, `assessments`, `curriculumWorld`, `curriculumKey` and `dayLabel`. `publicLesson` allowlists all of them except `curriculumKey`. Notes and guidance are still excluded.
- `publishLesson()` in `src/lib/bell-work/server.ts` is the new entry point for publishing. A non-written opening (Typing.com, other, none) publishes the display only. Written lessons still go through `publishWithBell`, which is unchanged.
- An optional written lesson rosters students as `not required`.
- `saveDisplay()` accepts an optional `{ week }` override.
- The Mission Timer is independent of Bell Work tables.

**Sprint 16:** `feature/launch-candidate` continues from `feature/convergence` @ `0c7641c`. It is now the integration point for new work. No new migrations were added, so the next free numbers are still 011 and 071. New shared pieces: `src/lib/sheets/pdf-write.ts` (Unicode PDF writer, bundled fonts in `assets/fonts/`, `fontkit` as a server-external package), and staleness fields on `weekGrade` (`stale`, `staleReason`), which Canvas export and reports read. Any new grade consumer must respect `stale`.

## Migrations (filename order)
| Block | Files | Owner | Depends on |
|---|---|---|---|
| 001–004 | core, CFU, broadcast, weekly XP | hosted | — |
| 005–006 | season automation, classroom quiet | Claude | 001 |
| 007–049 | 007 lessons, 008 Bell Work, 009 attendance, **010 grading**, **011 curriculum engine**, **012 Mission Timer** | Work (007–009), Convergence (010), Sprint 18 (011–012) | 010 needs 008 + 009; 011 needs 007; 012 needs 001 |
| 050–059 | 050 Hall of Legends | Claude | 001 |
| 060–069 | 060 crawler intake | Claude | 001, 004 |
| 070–079 | **070 account security** | Convergence | 001 |

The next free numbers are **013** in the Bell Work block and 071 in the security block (Sprint 18 took 011 and 012). Never rename an applied file.

## Shared contracts
- **Identity:** `students.user_id` is the key everywhere. Bell Work freezes `bell_roster.classroom_id` at preparation. Intake owns `student_code`, `enrollment_history` and `student_contacts.canvas_user_id`, which Canvas export uses as its verified ID.
- **Authorization:** use `assertClassroom` / `assertStudents` (`src/lib/access.ts`) for any new staff surface; ledger, reports, exports and security all do.
- **Achievements:** new automatic achievements go through `checkAchievements(q, studentId, [kind])` in the engine, ship in `review` status, and carry no XP unless the teacher approves.
- **Shared files touched by the Convergence:** `src/lib/game/engine.ts` (trigger `bell-work`), `src/lib/auth.ts` (`verifySecret` moved to `src/lib/secrets.ts`, `currentTokenHash`), `src/app/actions/{auth,teacher,studio}.ts`, `src/app/teacher/layout.tsx`, `src/components/navigation/groups.ts`, `next.config.ts` (report-only CSP), `src/lib/seed.ts`.

---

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

---

# Parallel integration · Sprint 13 (New Crawler Intake)

Branch `feature/crawler-intake`, based on `feature/hall-of-legends` @ `29c2b4d`. Not merged into main and not rebased on any unfinished Work branch. Intelligent Classroom and Miller Bell Work were **not** modified, duplicated or taken over.

This branch did **not** change: the Lesson Library, the classroom display (`src/app/display/**`), Bell Work, attendance, weekly grading or the Weekly XP import, Gemini exports/imports, Canvas grade exports, parent reports, the XP engine (`src/lib/game/**`), reward rules, existing migrations, or the season carryover/reset rules.

## Migration 060 (reserved block 060–069)

| File | Status | Depends on | Notes |
|---|---|---|---|
| `db/migrations/060_crawler_intake.sql` | Rehearsed locally (PGlite + Postgres 16; docs/MIGRATION_REHEARSAL.md). **Not applied** to hosted Supabase. | 001, 004 (`students.student_code`) | Additive: `enrollment_history`, `student_contacts`, `roster_imports`, `quarter_plans`; RLS on; Data API grants revoked; backfills one `initial` enrollment per student. |

Every new page checks for its tables (`to_regclass`) and shows "migration 060 required" when they are missing, so the branch deploys safely against hosted 001–004. The enrollment helpers become no-ops without 060, so student moves and deactivation behave as before.

## Shared student / enrollment architecture: interface contract for Intelligent Classroom and Bell Work

There is no second identity system. The contract is:

- **Student identity** = `students.user_id` (uuid). **Stable school ID** = `students.student_code` (`NEMS-<digits>`, unique), the same key the Weekly XP import uses. Bell Work and attendance histories should key on `user_id` and may display `student_code`.
- **Current class** = `students.classroom_id`. **History** = `enrollment_history` (one open row per student). Moves must go through `transferStudent()` and status changes through `setStudentActive()` (`src/lib/intake/enrollment.ts`), so history stays complete.
- **Deactivation** = `app_users.active = false`. Nothing is deleted, so Bell Work records stay attached. Restoring reopens an enrollment row.
- **Optional contacts** (school e-mail, verified Canvas user ID) live in `student_contacts`, server-only. Canvas exports may read `canvas_user_id`; nothing in this branch exports grades.
- **Quarter plans** carry an `integrations` object (`lessonTemplates`, `schedule`, `rubrics`), stored but never interpreted, as the hand-off point for Intelligent Classroom.

## Shared files changed

| File | Change | Conflict risk | Resolution |
|---|---|---|---|
| `src/components/navigation/groups.ts` | Added `Roster Import` and `Student Management` (Classroom) and `Quarterly Setup` (Administration). No placeholders changed. | Medium if Work edits the same arrays. | Line-level merge; keep both. |
| `src/app/actions/teacher.ts` | `createStudentAction` uses `demoModeEnabled()` for `is_demo` (S13-1), sets orientation pending and opens enrollment; `setStudentActiveAction`/`moveStudentAction` delegate to the enrollment helpers (same checks, plus history); `createSeasonAction` body moved unchanged to `src/lib/season/rollover.ts`. | Medium (shared actions file). | Keep both sides; the helpers are drop-in. |
| `src/app/crawler/page.tsx` | One orientation banner when `prefs.onboarding = 'pending'`. | Low. | |
| `db/migrations/060_crawler_intake.sql` | New. | Numbering only. | Renumber before first application anywhere if Work needs 060–069. |
| `FEATURE_PARITY.md`, `HANDOFF.md`, `AUTOMATION_PLAN.md`, this file | Appended Sprint 13 sections. | Low. | Keep both. |

## New, isolated files

- Library: `src/lib/intake/{roster,xlsx,enrollment,students,onboarding,quarter}.ts`, `src/lib/season/rollover.ts`
- Actions: `src/app/actions/{intake,quarter,students,onboarding}.ts`
- Pages: `src/app/teacher/{roster-import,quarter-setup,students}/**`, `src/app/crawler/welcome/**`
- Scripts / docs: `scripts/rehearse-migrations.ts`, `docs/{SECURITY_AUDIT,MIGRATION_REHEARSAL}.md`, `LAUNCH_READINESS.md`
- Tests: `tests/{roster-import,quarter-setup,student-management,migrations}.test.ts`

## Suggested merge order

1. Hall of Legends (Sprint 12), then this branch (it contains Sprint 12). Intelligent Classroom goes into an integration branch separately.
2. Resolve `groups.ts`, `teacher.ts` and the navigation test by hand; run `npm test`, `python3 tests/navigation_browser.py` and the migration rehearsal with all migration files present.
3. Agree final numbers, then request hosted approval in numeric order: 005, 006, Work's migrations, 050, 060.
