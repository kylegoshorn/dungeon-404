# Artwork production pipeline and launch polish: report

December 24, 2026. Branch `feature/art-production-and-launch-polish`, from the approved checkpoint `7319cb1b24bf4861c923f3060589f520dbc359d0`.

**Nothing was merged, deployed or changed on the live systems. No image credits were spent. No painted helmet exists yet, so real painting validation is PENDING.**

## 1. What was done
| Phase | Result |
|---|---|
| 1. Cleanup | Rejected sticker-style overlay pictures and their data removed. The small header portrait now falls back to its other file size, then to the drawn character; before, it showed a broken picture |
| 2. Artwork Production Center | Works on your Mac: 177 collectibles, 96 portraits, 87 planned pictures, filters, statuses, comparisons, checks. Not part of the website |
| 3. Importer | Extended: single and batch, dry run, alignment, transparency, repaint boundaries, identity checks, duplicates, size limits, small copies, reasons for every rejection, human approval |
| 4. Viking helmet pilot | Four complete folders with portrait, helmet, mask, guide, prompt, file name and template. **Paintings to be made by Kyle in ChatGPT** |
| 5. Scaling | [COMPATIBILITY.md](COMPATIBILITY.md): all 96 portraits, 8 body families, conflicts, and what stays a badge |
| 6. Queue | [QUEUE.md](QUEUE.md): 87 pictures in order. 4 now, 36 after the pilot, 12 optional, 35 only when a season is approved |
| 7. Preview gallery | In the Center and under Teacher > Collections. Five honest labels. Saves nothing |
| 8. Seasons | Five separate manifests with their own progress. Everything stays hidden |
| 9. iPad speed | [PERFORMANCE.md](PERFORMANCE.md). Both WebKit 18.4 crash fixes untouched |
| 10. Launch guides | [docs/launch](../launch/README.md), with a combined Dungeon 404 and Miller checklist |
| 11. Verification | Below |

## 2. How equipment scales
- A painting belongs to **one character**. The boy and girl of the same race need separate paintings, because heads and hair differ.
- One hat and one cape can be worn together: each is its own layer, so **no painting is needed for combinations**.
- Artifacts, companions, frames, backgrounds, auras and platforms work on everyone and are already finished.
- Everything for everyone would be about 4,560 paintings. The plan is 40 fitted paintings for the items and characters that matter most. The rest keeps its badge on purpose.

## 3. What did not change
- The same 177 collectible IDs, names, rarities, prices, odds and inventories. `db/`, the item catalog, game rules, loot and season logic have **no differences** from the approved version.
- No migration. No academic benefit from any equipment.
- `public/art` is identical.

## 4. Test results
Fictional data only.

| Check | Result |
|---|---|
| Full tests, PostgreSQL 17 | 711 tests: 681 pass, 0 fail, 22 skipped, 8 to-do (the skipped and to-do counts equal the approved version) |
| Full tests, PGlite | 711 tests: 633 pass, 0 fail, 70 skipped (most need a real PostgreSQL server), 8 to-do |
| New tests | 14: importer (6), queue, compatibility, Center and labels (8) |
| Character, collection and preview checks, 6 set-ups each in Chromium, WebKit and WebKit 18.4 | 18 of 18 pass |
| Student Bell Work, Live Checkpoint and RPG checks on WebKit 18.4 | Pass |
| All browser checks, HTTP authorization, build, TypeScript, audit on GitHub | 70 of 70 browser jobs and all 5 verification jobs pass, on commit `4354882`. Later commits change documents and one comment only |
| Production upgrade and rollback rehearsal (100–102) | 104 of 104 pass |
| Backup, restore and deletion rehearsal | 53 of 53 pass |
| Lint | No new findings compared with the approved version |
| Known security problems in dependencies | 0 |
| Credentials or personal data in the package | None found |

## 5. Found and fixed along the way
| Finding | Fix |
|---|---|
| The guides said "yellow area", but on the blue background it looked pale blue. ChatGPT could have misread it | The area is now solid yellow |
| Two repaint areas touched a face | Moved, and a test now guards it |
| A browser check expected badges far below the screen to be loaded | The badges load when they come near the screen, on purpose. The check now scrolls to them |
| On a slow computer, a lesson-planning filter chosen before the page is ready is lost | Seen once on GitHub and reproduced here by delaying the page's scripts. The page's code is the same as in the approved version, and choosing again works. The check now chooses again. The page was not changed |

## 6. Limits
- **The importer has never seen a real painting.** The first four may show that a limit needs adjusting.
- It cannot judge beauty, or whether a helmet looks worn. You decide.
- Repaint areas are measured for the four pilot characters. The four girl portraits and other races need measuring first; the queue marks them.
- Not tested on a physical iPad, projector or school Wi‑Fi.
- Two older portraits (frogfolk girl, lizardfolk girl) have a faint box around them, as before.

## 7. Next, in this order
1. Gemini's independent review of this branch.
2. Kyle makes the four Viking helmets and uploads them here. Claude checks them and shows before and after.
3. Mac, iPad and projector checks ([docs/launch](../launch/README.md)).
4. Kyle chooses the version for January 5: this one, or `7319cb1`.
5. Fresh production preparation, with separate written approval for each step.
