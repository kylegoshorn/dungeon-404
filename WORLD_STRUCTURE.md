# World structure: three worlds, nine weeks, twenty levels

Dungeon 404 is presented as **THE OASIS PRESENTS · DUNGEON 404 · THE CLASSROOM CRAWL**.
The premise: Glimmerdyne Interstellar Edutainment Holdings acquired the OASIS's educational entertainment division and turned it into a classroom dungeon-crawling competition. H.A.L.L. Monitor is the announcer.

## Three separate ideas

| Term | Meaning | Who controls it | Where it is stored |
|---|---|---|---|
| **World** | The current major environment (1 of 3) | Derived from the week | Not stored. It is computed in `src/lib/worlds.ts` |
| **Week** | The current academic week (1 of 9) | Teacher releases each week per grade campaign | `floor_states.floor_number` (and `objectives.floor_number`) |
| **Level** | A student's individual XP progression (1 of 20) | Earned XP | `students.xp`, `students.level`; thresholds in `settings.config.levelThresholds` |

## Mapping

| World | Weeks | Stored floors | Setting | Major boss |
|---|---|---|---|---|
| 1 · Boot Sector | 1–3 | 1, 2, 3 | Orientation and foundations; industrial technology and computer infrastructure | End of Week 3 (floor 3's boss, default *The Conditional Committee*) |
| 2 · Code Caverns | 4–6 | 4, 5, 6 | Character development and deeper learning; underground technology | End of Week 6 (floor 6's boss, default *The Buffering Beast*) |
| 3 · Nexus Heights | 7–9 | 7, 8, 9 | Advanced challenges and final projects; monumental futuristic architecture | End of Week 9 (floor 9's boss, default *The Final Compiler*) |

- The world names come straight from the CFU curriculum's `WORLD_GROUPS` (`src/lib/cfu/model.ts`). The 464 CFU questions and their grade/world organization are unchanged.
- Each of the nine painted floor scenes stays in use as that week's sublocation. Floor names ("The Identity Crisis" and so on) become week subtitles.
- The bosses of the six non-final weeks are presented as **weekly encounters**. They still work exactly as before: the teacher assigns them and confirms their defeat.
- Floor numbers above 9 (the schema allows 1–99) are clamped to Week 9 for display only.

## What changed in Sprint 6 (presentation only)

No migration, no data change, no XP or achievement rule change.

- `src/lib/worlds.ts`: `BRAND`, `WORLDS`, `weekForFloor`, `worldForWeek`, `worldForFloor`, `weekInWorld`, `isMajorBossWeek`, `locationLabel`, `sceneForFloor`.
- Student pages say "World · Week" instead of "Floor":
  - Dungeon Map, grouped into three worlds;
  - Boss Encounters (marked "World boss" or "Weekly encounter");
  - the crawler home HUD, Season and Objectives sections, and the projector display.
- Teacher Campaign groups the nine weeks under the three world headings and marks the three world bosses. Objectives filters and forms say "Week" and show the world name. The teacher dashboard itself is not redesigned.
- New public announcements from week releases read "WEEK n NOW OPEN · WORLD NAME". Rows already stored are unchanged.
- `tests/worlds.test.ts` checks the 9→3 mapping, the boss weeks, clamping, and that the 20 XP thresholds are unchanged.

## Future changes that need a migration (not applied; teacher approval required)

1. **Rename the storage concept.** Add `week_number` (or rename `floor_number`) on `floor_states` and `objectives`, plus a `world_number` generated column. Today "floor" in the database means "week".
2. **First-class worlds.** A `worlds` table (or content rows of kind `world`) holding name, weeks, scene and boss, so a teacher could rename or re-theme a world without a code change.
3. **World boss vs weekly encounter.** A `boss_tier` column (`world` / `weekly`) on `floor_states`, so a teacher could optionally remove weekly encounters. Removing them now would delete data, which is why they are only relabelled.
4. **Grade-specific world art.** Optional per-grade scene overrides if 6th, 7th and 8th grade campaigns should look different.
5. **Announcement text.** Existing `content` rows of kind `floor` still contain "Welcome to Floor N" intros. Re-seeding the floor content (`npm run db:content`) would refresh them to week wording, but it rewrites content rows and needs approval.
6. **Classroom-wide audio control.** See HANDOFF.md, "Shared-device privacy and classroom audio". A teacher-controlled quiet or voice switch for the whole class needs a `classrooms.audio_policy` column.

## Sprint 9 season calendars

Configured grade campaigns use an instructional calendar to determine the academic week and world. All nine weekly environments remain available. Only Weeks 3, 6 and 9 expose scheduled major encounters. The other boss assignments and artwork stay stored for future optional encounters. Legacy campaigns continue their existing manual behavior until configured.

A manual week override changes the current displayed location. It preserves previously released weeks, XP levels, achievements and inventory. Pause freezes calendar presentation and scheduled execution. Existing Campaign controls create explicit release/encounter overrides, which take priority over calendar processing. Season Control can return those controls to automation.
