# Independent review: artwork production pipeline and launch polish

Please review branch `feature/art-production-and-launch-polish` against the approved checkpoint `7319cb1b24bf4861c923f3060589f520dbc359d0`.
Everything here uses fictional students. Nothing was merged, deployed or run against the hosted database. No image credits were spent.

## Check the files first
```
shasum -a 256 -c <package>.zip.sha256     # the ZIP
shasum -a 256 -c SHA256SUMS               # every file, from inside the unpacked folder
```

## Start here
1. `docs/art-production/REPORT.md`: what changed, results, limits
2. `docs/art-production/SCREENSHOTS.md`: before and after
3. `CHANGES.patch`: every code change since the checkpoint
4. `docs/art-production/VALIDATION_REPORT.md`: what was and was not validated
5. `docs/launch/README.md`: launch guides
6. `evidence/`: test, browser, rehearsal, audit and build logs

## Please try to disprove these claims
| Claim | Where to look |
|---|---|
| **No painted equipment exists yet, and nothing says it does** | `src/lib/art/stage/equipped-list.ts` (empty), `docs/art-production/VALIDATION_REPORT.md` |
| Outside the repaint area the game always uses the original portrait | `scripts/premium/equip-import.py` (`equipped`), `tests/art-importer.test.ts` |
| A changed face, body, pose or character is refused with a reason | the same, and the calibration table in `IMPORTER.md` |
| Nothing reaches `public/` without a person's approval, and approved artwork is never overwritten | `equip-import.py` (`approve`, `integrate`, `staged`) |
| Rejected pictures stay outside `public/` | `equip-import.py` (`run`) |
| The Artwork Production Center is not in the website, uses no database, and is reachable only from the same computer | `tools/art-center/server.ts`, `tests/art-production.test.ts` |
| The teacher preview gallery saves nothing and labels unfinished work honestly | `src/components/preview-room.tsx`, `src/lib/art/production/preview.ts`, `scripts/qa/premium-art-browser.mjs` |
| Students cannot open that page | HTTP authorization check |
| A lost header picture is replaced by the other size, then by the drawn character | `src/components/safe-svg.tsx` |
| Same 177 items, odds, prices and rules; all seasons hidden; no migration added | `db/`, `src/lib/content/`, `src/lib/game/`, `src/lib/loot/`, `src/lib/collections/` have no difference |
| Both WebKit 18.4 fixes remain; no filters on characters | `tests/premium-collections.test.ts`, browser logs |

## Please report
- each finding with severity, file, line and how to reproduce it
- which claims you confirmed by reading code, and which only from the logs
- one conclusion: approved, approved with corrections, or not approved

Physical iPad, projector and school Wi‑Fi checks have not been done on this branch. Production needs the teacher's separate authorization.
