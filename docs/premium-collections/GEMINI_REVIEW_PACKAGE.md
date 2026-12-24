# Independent review: premium art and collections

Please review branch `feature/premium-art-and-collections` against the approved checkpoint `96b1a1a0f99994e03341f54dadadb301ba5ff388`.
Everything here uses fictional students. Nothing was merged, deployed or run against the hosted database.

## Check the files first
```
shasum -a 256 -c <package>.zip.sha256     # the ZIP
shasum -a 256 -c SHA256SUMS               # every file, from inside the unpacked folder
```

## Start here
1. `docs/premium-collections/REPORT.md`: what changed, results, limits
2. `docs/premium-collections/SCREENSHOTS.md`: before and after
3. `CHANGES.patch`: every code change since the checkpoint
4. `evidence/`: test, browser, rehearsal, audit and build logs

The painted WebP files are in the repository, not in the ZIP. Their sizes and checksums are in `docs/premium-collections/ARTWORK_MANIFEST.md`.

## Please try to disprove these claims
| Claim | Where to look |
|---|---|
| No live item changed: same 177 IDs, names, rarities, slots and loot settings | `src/lib/content/` (no difference), `CATALOG.md` |
| Loot odds, prices, XP rules and exactly-once opening did not change | `src/lib/game/engine.ts`, `src/lib/loot/`, `tests/premium-collections.test.ts` |
| An unreleased item cannot come out of loot, crafting, grants, rewards or event prizes | `src/lib/collections/seasonal.ts`, `src/lib/game/engine.ts`, `src/app/actions/teacher.ts` |
| A damaged setting or date keeps a season closed | `src/lib/collections/seasonal.ts` |
| Students cannot see names of planned items | `src/app/crawler/collection/page.tsx`, `scripts/qa/premium-art-browser.mjs` |
| An inventory picture is never drawn on a character as worn or held gear; nothing in the app claims finished equipped artwork | `src/lib/art/stage/compose.ts`, `equipped.ts`, `tests/premium-collections.test.ts`, `equipped-pilot/README.md` |
| Only owned items can be equipped | `src/lib/game/engine.ts` (`equip`) |
| Finishing a collection gives no XP, boxes or salvage | `src/lib/collections/progress.ts` |
| No filter on characters, equipment, auras, platforms, chests or gallery cards; both WebKit 18.4 fixes remain | `tests/premium-collections.test.ts`, `src/components/character-stage.css` |
| With the switches off, the approved screens return | `src/lib/premium/flags.ts`, browser mode `premium-off` |
| A missing picture never leaves an empty character | `src/components/character-stage.tsx` |
| No migration was added; 100–102 are unchanged | `db/migrations/` |

## Please report
- each finding with severity, file, line and how to reproduce it
- which claims you confirmed by reading code, and which only from the logs
- one conclusion: approved, approved with corrections, or not approved

Physical iPad, projector and school Wi‑Fi checks have not been done on this branch. Production needs the teacher's separate authorization.
