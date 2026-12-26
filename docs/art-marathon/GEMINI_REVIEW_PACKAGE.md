# Review brief: artwork marathon, December 26, 2026

Branch `feature/premium-art-production-marathon`, one straight line from the release candidate `e9fe371df6287c3b75f75beb5ca44b6c7d361677`. **Artwork and presentation only.** Not merged, not deployed. The January 5 launch does not depend on it.

## What to check
| Question | Where |
|---|---|
| Did anything outside artwork change? | `git diff --stat e9fe371..HEAD -- db src public .github package.json`. Expected: one CSS rule in `src/components/character-stage.css`, two files in `src/lib/art/production/`, nothing in `db`, `public`, routes, timing, XP or loot |
| Was the one CSS rule needed? | `.workspace img { max-width: 100% }` in `src/app/system.css` squeezed the canvas of worn pieces, which is wider than the stage on purpose. Test: `tests/art-production.test.ts` |
| Are the four helmets honest paintings? | `docs/art-marathon/helmets/`, method in `scripts/premium/paint/README.md`. They are not pasted inventory pictures |
| Was a check of the importer weakened? | `scripts/premium/equip-import.py` and `equip_common.py` have no differences. The repaint area of the Slime boy was corrected in `equip-pilot.json`; the face stays outside (test "repaint areas never touch a face") |
| Is anything approved or in the game? | `art-production/status.json`: four times `validated`, never `approved`. `src/lib/art/stage/equipped-list.ts` has no differences |
| Are the seasons still hidden? | `src/lib/collections/seasonal.ts` has no differences |
| Can the new decision buttons change the game? | `tools/art-center/server.ts`, `POST /decide`: writes `art-production/decisions.json` only |
| Can this branch start a deployment? | `vercel.json` switches it off, as for every earlier work branch |

## Tests
```bash
npm ci
node --experimental-strip-types --test tests/art-importer.test.ts tests/art-production.test.ts tests/premium-collections.test.ts
npx tsc --noEmit
```
The first line of tests needs Python with Pillow and NumPy. Fictional data only.

Results, limits and open points: [REPORT.md](REPORT.md).
