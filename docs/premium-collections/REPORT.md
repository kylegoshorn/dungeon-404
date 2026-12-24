# Premium art and collections: report

Branch `feature/premium-art-and-collections`, from the approved checkpoint `96b1a1a0f99994e03341f54dadadb301ba5ff388`, which is untouched.

**Not merged. Not deployed. No hosted database access. No real student data. No migration. No purchases.**

## 1. Completed
| Area | What changed |
|---|---|
| Artwork | 191 new painted files: 88 items, 14 companions, 14 frames, 12 item backgrounds, 3 unlockable backgrounds, 12 chests, 5 auras, 5 platforms, 35 planned seasonal pieces, and copies for other places. Every live collectible except titles and the starter frame is now painted |
| Equipment on the character | **The first version was rejected and removed:** it laid inventory pictures over the character. Hats, accessories and tools are now badges with a rarity ring. Six magical artifacts hover on purpose. No fitted artwork exists yet; a four-character pilot is ready to be painted. See `docs/art-production/README.md` |
| One renderer | The same component on My Crawler, Inventory, the gallery and the teacher's page |
| Collection gallery | New page: progress for eight collections, filters, outlines for unknown items, duplicate counts, item preview, equip and craft |
| Loot | A different chest for each box type, a clearer rarity reveal. Opening rules did not change |
| Auras and platforms | Built, unlocked by level, **off by default** |
| Seasons | Five collections prepared and **hidden**. The app refuses to release one that has no published items |
| Switches | Each premium feature turns off by itself. See `FLAGS.md` |
| Weak Wi‑Fi | If pictures do not arrive, the drawn character and badges appear |
| Cleanup | A lint command that reports only new findings, the apostrophe warnings, and separate paintings for backgrounds that shared one |

**The artwork was made with an AI image service** on its free plan, from the prompts in `PROMPTS.md`. Nothing is a real person, brand or copyrighted character on purpose, but the pictures were checked by Claude only. Please look through them before students do.

## 2. What did not change
Item IDs, names, rarities, slots, loot eligibility and odds, prices, salvage, XP rules, duplicates, exactly-once opening, race locks, attributes and grading. The catalog, loot flow and database folders have no difference from the checkpoint. The live catalog and the separate prototype catalog stay separate: no prototype item was added. Cosmetics give no academic advantage.

## 3. Guides
| Topic | File |
|---|---|
| Every collectible, its artwork and place | `CATALOG.md` |
| New files with sizes and checksums | `ARTWORK_MANIFEST.md` |
| **Equipped artwork pilot and handoff** | `docs/art-production/README.md` |
| Six-asset pilot | `PILOT.md` |
| Before and after | `SCREENSHOTS.md` |
| Exact image prompts | `PROMPTS.md` |
| Artwork still to make | `REMAINING_ART.md` |
| Character measurements | `ANCHORS.md` |
| How the character scene is drawn | `RENDERING.md` |
| Speed and memory | `PERFORMANCE.md` |
| Switches | `FLAGS.md` |
| Seasons | `SEASONAL_ROADMAP.md` |
| Migrations (none) | `MIGRATIONS.md` |
| Physical iPad checklist | `IPAD_CHECKLIST.md` |

## 4. Test results
Fictional data only, on 24 Dec 2026 (UTC), Node 22. "Final code" means after the equipment change.

| Check | Result |
|---|---|
| Full tests on the final code, PostgreSQL 17 | 697 tests: **667 passed, 0 failed**, 22 skipped, 8 to-do |
| Full tests on the final code, PGlite | 697 tests: **619 passed, 0 failed**, 70 skipped (need PostgreSQL), 8 to-do |
| GitHub Actions on the final code | `c268e0d`: **everything passes**, 70 of 70 browser jobs and both full database suites. Later commits change documents only |
| Premium checks on the final code | **18 of 18**: default, extras and switched-off modes; Chromium, current WebKit and WebKit 18.4 |
| Student and character checks with WebKit 18.4 on the final code | 2 of 2 |
| All browser checks, before the equipment change | Chromium and current WebKit: 98 of 100 on the first run. WebKit 18.4: 48 of 50. The four timed out while this computer was overloaded, and each then passed 3 of 3 |
| Stat points and evolution, both browsers | Pass, before the equipment change |
| Upgrade and rollback rehearsal (100–102); backup, restore and deletion rehearsal | **104 of 104** and **53 of 53**, before the equipment change, which touches no database code |
| Equipped-painting importer | Self-test passes with invented shapes: undoes a shift, keeps the character unchanged, refuses a different character. **Not yet tried with a real painting** |
| TypeScript, lint, production build | No errors, no new findings (217 older ones are listed), succeeds with telemetry disabled |
| Dependency audit | 0 vulnerabilities. No dependency was added or changed |
| Credential and personal-data scan | Run by the package builder, which refuses to finish on a finding |

**Tests that changed with the design:** the unit and browser tests that expected hats on heads were replaced. The new ones fail if any inventory picture is drawn on any of the portraits, or if a badge covers the face.

### Faults found and fixed during checking
| Fault | Fix |
|---|---|
| A picture lost on weak Wi‑Fi left a broken-image icon, or a character with only a hat | The approved drawing appears instead. The browser check now blocks pictures on purpose and looks for broken icons |
| Outlines of unknown items were invisible in the gallery | Their style now loads everywhere |
| The item preview was squeezed on iPads | It has its own window size |
| The menu still showed the gallery after it was turned off | The link disappears too |

### Regression coverage
Every check from the approved checkpoint ran again: registration and sign-in, Morning Setup, Teach Live, Bell Work, XP and undo, Project Help, Live Checkpoints, projector, Timer Studio, Weekly Bell Work Export, race locks, attributes, Ascension, Song of the Week, H.A.L.L., the rehearsal clock, ownership and permissions. No unit test from the approved checkpoint was edited. One browser check was updated for the corrected apostrophe.

## 5. Known limits
- **Not tested on a physical iPad, projector or school Wi‑Fi.** Browser tests imitate an iPad's size and touch only.
- **No equipment is painted onto a character yet.** Everything wearable is a badge until paintings are made and approved.
- **Wings share the accessory slot.** A separate slot needs a migration, which was not made.
- **Unknown items can be recognized by outline.** That is on purpose, to give students a goal. Names stay hidden.
- **The 42-pixel character in the page header** keeps the approved drawing style. If its picture is lost on weak Wi‑Fi, it can still show a broken icon, as it did before this branch.
- **Two older portraits** (frogfolk girl, lizardfolk girl) have a faint box around them. They were approved before and were not changed.

## 6. Before students see this: nothing is authorized yet
1. Independent review.
2. Your look through the artwork, and the checklist in `IPAD_CHECKLIST.md`.
3. Your decision: launch with this branch, or with the approved checkpoint and add this later.
4. Fresh production preparation from the approved commit, and written authorization for the backup, migrations 100–102 and deployment.
