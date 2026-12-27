# Review brief: artwork marathon, December 27, 2026

Branch `feature/premium-art-production-marathon`, one straight line from the release candidate `e9fe371df6287c3b75f75beb5ca44b6c7d361677`. **Artwork and presentation only.** Not merged, not deployed. The January 5 launch does not depend on it.

## What to check
| Question | Where |
|---|---|
| Did anything outside artwork change? | `git diff --stat e9fe371..HEAD -- db src public .github package.json`. Expected: one CSS rule in `src/components/character-stage.css`, two files in `src/lib/art/production/` (for the Production Center; the teacher's Collections page reads only the list of names from `queue.ts`, and that list is identical to before), nothing in `db`, `public`, routes, timing, XP or loot |
| Was the one CSS rule needed, and is it safe? | `.workspace img { max-width: 100% }` in `src/app/system.css` squeezed the canvas of worn pieces, which is wider than the stage on purpose. Test: `tests/art-production.test.ts`. `scripts/premium/stage-rule-check.cjs` compared 192 characters without and 96 with today's equipment: not one pixel changes |
| Are the fitted paintings honest paintings? | `docs/art-marathon/batches/`, method in `scripts/premium/paint/README.md`. They are not pasted inventory pictures. Seasonal paintings beside their designs: `docs/art-marathon/seasons/`. Wide backgrounds: `docs/art-marathon/boards/backgrounds-wide.jpg` |
| Do the prepared files match the importer's records? | `python3 scripts/premium/validation-report.py` compares every file with its stored checksum |
| Was a check of the importer weakened? | `git diff e9fe371..HEAD -- scripts/premium/equip-import.py`: one correction, in `reject()`. The reason that a person typed was overwritten by an internal variable; now it is saved. No check became weaker. The repaint areas of the Slime boy, the Human boy and the Slime girl were corrected in the pilot data (they still protected parts of the old cap); the face stays outside (test "repaint areas never touch a face") |
| Is anything approved without Kyle, or in the game? | `art-production/decisions.json`: seven times "yes", each with the date of Kyle's written approval. Everything newer is only `validated` or a proposal. `src/lib/art/stage/equipped-list.ts` has no differences, so nothing is in the game |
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
