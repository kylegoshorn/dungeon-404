# Review brief: artwork marathon, December 27, 2026

Branch `feature/premium-art-production-marathon`, one straight line from the release candidate `e9fe371df6287c3b75f75beb5ca44b6c7d361677`. **Artwork and presentation only.** Not merged, not deployed. The January 5 launch does not depend on it.

## What to check
| Question | Where |
|---|---|
| Did anything outside artwork change? | `git diff --stat e9fe371..HEAD -- db src public .github package.json`. Expected: the files in the [list below](#website), nothing in `db`, `public`, routes, timing, XP or loot |
| Was the first CSS rule needed, and is it safe? | `.workspace img { max-width: 100% }` in `src/app/system.css` squeezed the canvas of worn pieces, which is wider than the stage on purpose. Test: `tests/art-production.test.ts`. `scripts/premium/stage-rule-check.cjs` compared 192 characters without and 96 with today's equipment: not one pixel changes |
| Are the fitted paintings honest paintings? | `docs/art-marathon/batches/`, method in `scripts/premium/paint/README.md`. They are not pasted inventory pictures. Seasonal paintings beside their designs: `docs/art-marathon/seasons/`. Wide backgrounds: `docs/art-marathon/boards/backgrounds-wide.jpg` |
| Do the prepared files match the importer's records? | `python3 scripts/premium/validation-report.py` compares every file with its stored checksum |
| Was a check of the importer weakened? | `git diff e9fe371..HEAD -- scripts/premium/equip-import.py`. No limit became weaker, two were added: the head under a human hat must be the approved headwear-ready head, and hair may stick out beside a hat by at most 60 pixels. New is also how the game files are cut (`scripts/premium/layers.py`): human hats without skin, capes 4 pixels further behind the body, and the front of a new cape without holes (`over_body`). The eight approved capes were not cut again. One correction in `reject()`: the reason that a person typed is saved now. The repaint areas of the Slime boy, the Human boy and the Slime girl were corrected in the pilot data (they still protected parts of the old cap); the face stays outside (test "repaint areas never touch a face") |
| Is anything approved without Kyle, or in the game? | Kyle approved 132 designs in writing on December 26 and 27, as visual designs only. Eight pieces for the human girl are `validated`: they passed the importer and wait for Kyle. Recorded: 45 in `art-production/decisions.json`, 87 in `art-production/status.json`. `src/lib/art/stage/equipped-list.ts` and `public/` have no differences, so nothing is in the game |
| Is the rule for the Slime's tall hats narrow enough? | `src/app/crawler/cinematic.css`, test "only the three tall Slime hats" in `tests/art-production.test.ts`, [ACCEPTANCE.md, section 4](ACCEPTANCE.md#4-the-tall-slime-hats). Repeat: `scripts/qa/hat-check.mjs` |
| Are the four display defects really corrected? | [ACCEPTANCE.md, section 5](ACCEPTANCE.md#step-b). `scripts/qa/narrow-buttons.mjs` and `scripts/qa/stage-loading.mjs` find the faults in the earlier version and none now |
| Does the new loading logic change anything for today's students? | `scripts/qa/undressed-same.mjs` compares two builds: 96 views of characters without fitted pieces, no pixel and no element differs |
| Can a skin tone be saved without a migration? | [PLAN.md](skin-tones/PLAN.md), `scripts/premium/skin-tone-storage-proof.ts`. Nothing of it is built into the game |
| What is known and open? | A real iPad, Kyle's look at the girl's eight new pieces, and small holes in eight approved capes: [final/README.md](final/README.md) |
| Were the two corrections made without loosening the importer? | `docs/art-marathon/corrections/final-two.jpg`, `python3 scripts/premium/equip-import.py`. The earlier approved version is in `art-production/backups` |
| Does several equipment pieces at once work, and on the real pages? | [ACCEPTANCE.md](ACCEPTANCE.md): how each number was measured, and how to repeat it |
| Is the integration plan honest and reversible? | [INTEGRATION_PLAN.md](INTEGRATION_PLAN.md). Repeat the rehearsal: `PY=<python with Pillow and NumPy> bash scripts/premium/integration-rehearsal.sh <new folder>`. It works in a throwaway clone |
| Were tests weakened? | `git diff e9fe371..HEAD -- tests/premium-collections.test.ts`. Two tests assumed that no fitted painting is in the game and that a cape has one layer. They check the same rules now, with and without paintings, and also that no layer appears twice |
| Are the seasons still hidden? | `src/lib/collections/seasonal.ts` has no differences |
| Can the new decision buttons change the game? | `tools/art-center/server.ts`, `POST /decide`: writes `art-production/decisions.json` only |
| Can this branch start a deployment? | `vercel.json` switches it off, as for every earlier work branch |

<a id="website"></a>
## Every change to the website
| File | What | Today |
|---|---|---|
| `src/components/character-stage.css` | Worn pieces keep their size. The character's scene catches no taps | Without fitted pieces, no visible effect |
| `src/app/crawler/cinematic.css` | Room above the Slime's tall hats in landscape. Room above a dressed character in windows up to 700 pixels | No effect without fitted pieces |
| `src/components/character-stage.tsx`, `src/lib/art/stage/outfit.ts` | A new look appears only when all its pictures have arrived | Without fitted pieces, the portrait appears as before |
| `src/lib/art/production/` (two files) | For the Production Center. The teacher's Collections page reads only the list of names from `queue.ts`, which is the same as before | No effect |

## Tests
```bash
npm ci
node --experimental-strip-types --test tests/art-importer.test.ts tests/art-production.test.ts tests/premium-collections.test.ts
npx tsc --noEmit
```
The first line of tests needs Python with Pillow and NumPy. Fictional data only.

Results, limits and open points: [REPORT.md](REPORT.md).
