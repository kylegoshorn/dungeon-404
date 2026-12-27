# Review brief: artwork marathon, December 27, 2026

Branch `feature/premium-art-production-marathon`, one straight line from the release candidate `e9fe371df6287c3b75f75beb5ca44b6c7d361677`. **Artwork and presentation only.** Not merged, not deployed. The January 5 launch does not depend on it.

## What to check
| Question | Where |
|---|---|
| Did anything outside artwork change? | `git diff --stat e9fe371..HEAD -- db src public .github package.json`. Expected: one CSS rule in `src/components/character-stage.css`, one in `src/app/crawler/cinematic.css`, two files in `src/lib/art/production/` (for the Production Center; the teacher's Collections page reads only the list of names from `queue.ts`, and that list is identical to before), nothing in `db`, `public`, routes, timing, XP or loot |
| Was the first CSS rule needed, and is it safe? | `.workspace img { max-width: 100% }` in `src/app/system.css` squeezed the canvas of worn pieces, which is wider than the stage on purpose. Test: `tests/art-production.test.ts`. `scripts/premium/stage-rule-check.cjs` compared 192 characters without and 96 with today's equipment: not one pixel changes |
| Are the fitted paintings honest paintings? | `docs/art-marathon/batches/`, method in `scripts/premium/paint/README.md`. They are not pasted inventory pictures. Seasonal paintings beside their designs: `docs/art-marathon/seasons/`. Wide backgrounds: `docs/art-marathon/boards/backgrounds-wide.jpg` |
| Do the prepared files match the importer's records? | `python3 scripts/premium/validation-report.py` compares every file with its stored checksum |
| Was a check of the importer weakened? | `git diff e9fe371..HEAD -- scripts/premium/equip-import.py`: one correction, in `reject()`. The reason that a person typed was overwritten by an internal variable; now it is saved. No check became weaker. The repaint areas of the Slime boy, the Human boy and the Slime girl were corrected in the pilot data (they still protected parts of the old cap); the face stays outside (test "repaint areas never touch a face") |
| Is anything approved without Kyle, or in the game? | Kyle approved all 132 designs in writing on December 26 and 27, as visual designs only. Recorded: 45 in `art-production/decisions.json`, 87 in `art-production/status.json`. `src/lib/art/stage/equipped-list.ts` and `public/` have no differences, so nothing is in the game |
| Is the rule for the Slime's tall hats narrow enough? | `src/app/crawler/cinematic.css`, test "only the three tall Slime hats" in `tests/art-production.test.ts`, [ACCEPTANCE.md, section 4](ACCEPTANCE.md#4-the-tall-slime-hats). Repeat: `scripts/qa/hat-check.mjs` |
| What is known and not corrected? | Buttons in narrow windows, and the head while a hat is loading: [ACCEPTANCE.md, section 5](ACCEPTANCE.md#step-b). Both have to be solved before step B is released |
| Were the two corrections made without loosening the importer? | `docs/art-marathon/corrections/final-two.jpg`, `python3 scripts/premium/equip-import.py`. The earlier approved version is in `art-production/backups` |
| Does several equipment pieces at once work, and on the real pages? | [ACCEPTANCE.md](ACCEPTANCE.md): how each number was measured, and how to repeat it |
| Is the integration plan honest and reversible? | [INTEGRATION_PLAN.md](INTEGRATION_PLAN.md). Repeat the rehearsal: `PY=<python with Pillow and NumPy> bash scripts/premium/integration-rehearsal.sh <new folder>`. It works in a throwaway clone |
| Were tests weakened? | `git diff e9fe371..HEAD -- tests/premium-collections.test.ts`. Two tests assumed that no fitted painting is in the game and that a cape has one layer. They check the same rules now, with and without paintings, and also that no layer appears twice |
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
