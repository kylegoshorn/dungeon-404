# Ascension System — implementation and continuation

Branch `feature/ascension-system`, based on January classroom-readiness commit `fdd31396f0a910295ec5872b673cd7cb1f92a8ce`. No production deploy, database migration, or modification to the January branch.

## Existing foundations

- `src/lib/content/races.ts`: 30 race definitions with starter, level or achievement unlock rules. `src/lib/content/classes.ts`: 30 cosmetic classes. Preserve current IDs, current students' selections, and unlock rules.
- `src/lib/art/painted.ts`: 60 appearance-specific race portraits and two recruit portraits. `src/components/art.tsx` draws a portrait, frame, background and small equipment dock icons; `src/app/crawler/inventory/board.tsx` displays the companion beside it. Detailed equipment audit: `docs/CHARACTER_EQUIPMENT_ARCHITECTURE.md`.
- `src/lib/game/config.ts` defines level thresholds; `src/lib/game/engine.ts` handles XP events, undo/corrections, reward announcements and equipped slots. XP corrections can lower level. `src/lib/season/rollover.ts` can reset XP and level. Do not change XP math or retroactively duplicate rewards.
- `students.equipped` persists slot-to-content IDs. Current slots: headwear, accessory, tool, artifact, companion, title, frame and background. There are no body-anchored wearable layers. Do not remap or delete owned inventory while exploring six proposed slots.
- `src/lib/content/achievements.ts` and the existing achievement/announcement engine must remain the source of reward eligibility and presentation. Academic work must not depend on Ascension stats.

## Work completed on this branch

`src/lib/ascension/evolution.ts` describes five milestones and selects available art at or below an unlocked requested stage. It falls back to earlier available art, then the existing base path. `src/lib/ascension/manifest.ts` derives the 60 existing race portraits and two recruit portraits from the current registered catalog; no new pictures are implied. Four available slime-boy proof-of-concept stage entries are registered in ADDITIONAL_APPEARANCES. Optional appearance entries are separate from equipped items. This is pure code only: the UI, persistence and season rules do not yet use it.

`src/lib/ascension/attributes.ts` implements nonnegative integer allocation arithmetic, three points per level above one, multi-level gains and an observed high-water mark. Kyle explicitly chose to keep points already earned when XP falls and to avoid awarding them twice if a level is regained. This is pure code only: no database, award hook, authoritative save, reset, permissions, audit trail or student interface exists yet. The caller must enforce trusted server state, transactional locking, idempotency and authorization.

Seven focused tests cover milestone boundaries, missing art, selected earlier stages, optional themes, the 62 registered base portraits, allocation validation and level-correction behavior. A five-stage slime-boy proof of concept is now present: the existing initiate portrait plus four additional files. These are not student-facing yet.

## Seasonal catalog audit

Existing suggested races: human, goblin, catfolk, skeleton and slime. Elf, dwarf, dragonborn, orc and construct are not existing IDs. Suggested alternatives for teacher review: robot, lizardfolk, rock golem, miniature dragon and goosefolk. This does not activate a season or override existing unlock rules. Never silently replace existing student races.

Existing classes include Monster Truck Driver, Wi-Fi Wizard and Spreadsheet Sorcerer. Similar but different existing names include Certified Button Masher, Keyboard Gladiator, Snack Logistics Coordinator and Intergalactic Janitor. Do not rename or remap a student's class without a deliberate migration and compatibility design. The requested 12-class and 36-specialization catalog does not yet exist.

## Decisions and next implementation steps

1. Kyle confirmed that points are retained across both XP corrections and season resets. Award new points only after a student exceeds their highest level ever reached. Persist the lifetime high-water mark before wiring progression into the XP engine or rollover, and test that reset and regain cannot duplicate awards.
2. Design a versioned, additive migration for attribute balances, immutable earning/allocation audit, specialization and unlocked appearance history. Do not apply to production. Reconcile existing levels without duplicate entitlements; lock student and progression records transactionally. A current-level-only fallback cannot represent a historically unlocked appearance after a correction; use persisted entitlement history before UI integration.
3. Add role/ownership checks and audited teacher corrections, replay-safe allocation and multi-level XP integration; test concurrent retries, corrections, season resets and student isolation with fictional records.
4. Extend the existing class catalog and seasonal availability without deleting existing classes or races. Define 12 classes and 36 balanced specializations and preserve current selections; add UI only once the authoritative server rules exist.
5. Add milestones, appearance selection, H.A.L.L. effects, responsive student interface and optional visual themes without blocking academic routes. Use the four-image slime proof of concept as a reviewed baseline; do not generate further stage combinations until the underlying systems and artwork direction are approved.
6. Run targeted tests, full regression, typecheck, production build and isolated fictional browser/iPad tests. Keep all work on the separate branch until explicit integration approval.

No production data, real student records, subscriptions or live deployments were changed.

## Slime evolution proof of concept

Existing initiate: `public/art/crawl/race-slime-boy.webp`. New files are `race-slime-boy-adventurer.webp`, `race-slime-boy-vanguard.webp`, `race-slime-boy-champion.webp`, and `race-slime-boy-ascended.webp` in the same directory. Each is transparent RGBA WebP at 768 × 768 with at least 16 px subject margins, approximately 93–111 KB. Visual review found the same green slime, face, goggles, cap and satchel across the four concepts. They are proof-of-concept art, not yet integrated with unlock history or a student preview.

For future candidate files, run `python3 scripts/verify-ascension-art.py path/to/candidate.webp [...]` with Pillow installed. This decodes files, checks size, format, alpha, transparency, margins, a 350 KB limit, and duplicate hashes; visual review is still required for identity, artifacts and consistency. The validator passed all four new files. Existing `scripts/verify-character-art.py` remains scoped to the 62 original portraits.

Repeatable generation prompt (supply the approved base portrait as reference; fill the stage and outfit):

> Create a single standalone [STAGE] evolution of the same original character in the supplied reference. Preserve its face, anatomy, silhouette, recognizable accessories, proportions, three-quarter angle and visual identity. Add [STAGE-SPECIFIC OUTFIT], keeping it school-appropriate. Match the reference's premium painterly 3D rendering, lighting and materials. Center the full character in a square frame with generous transparent margins; no background, floor shadow, text, logo, crop, grid or additional character. Do not generate any other stages in this image.

Produce one portrait per approved stage and visually compare against the original before conversion to 768 × 768 optimized transparent WebP and validation. No automatic registration should occur until reviewed.
