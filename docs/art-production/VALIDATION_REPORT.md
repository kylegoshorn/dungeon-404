# Asset validation report

**December 26, 2026: the first four genuine paintings.** All four pass every check, without a single point to look at. **None is approved and none is in the game.** The sheets are in [art-marathon/helmets](../art-marathon/helmets).

| Painting | Result | Problems | Warnings | Newly painted pixels | Face changed | Clothes changed | Outline match | Crosses the lower edge |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Human, boy: Viking Helmet of Indoor Voice | **PASS** | 0 | 0 | 13,663 | 0.0 | 0.0 | 1.0 | 0.0 % |
| Robot, boy: Viking Helmet of Indoor Voice | **PASS** | 0 | 0 | 9,686 | 0.0 | 0.0 | 1.0 | 0.0 % |
| Raccoonfolk, boy: Viking Helmet of Indoor Voice | **PASS** | 0 | 0 | 9,179 | 0.0 | 0.0 | 1.0 | 0.0 % |
| Slime, boy: Viking Helmet of Indoor Voice | **PASS** | 0 | 0 | 40,726 | 0.0 | 0.0 | 1.0 | 0.2 % |

| Painting | SHA-256 of the delivered picture |
|---|---|
| Human | `bc28260d561e7dd03a28149ba9f83eb286db91599ab9493250688a26840034ef` |
| Robot | `94be6ef4633572a876026665c1fab1de1d31d8911d812f487183c0a59dd86b7d` |
| Raccoonfolk | `a7540dbfed813c667d07920fcec9042c5b928258e680ab467a1c0fbdab4e52f0` |
| Slime | `2822f26fa0aab6ad7caf82426d2e2542f39a53cb50622ba93929a7363b280860` |

- **No importer limit was changed.**
- **One repaint area was corrected before painting.** The guide of the Slime boy protected 545 pixels of the brim of the old cap, so a piece of it would have stayed under every helmet. The line now follows the forehead. The face stays outside, which a test checks. The guides of four girls were added.
- The numbers are this clean because the paintings were made on top of the original portrait and everything outside the repaint area was put back pixel by pixel. A painting from ChatGPT will show small differences there, which the importer throws away.
- The Slime painting also fits the Adventurer, Vanguard and Champion outfits. The importer checked that and prepared those files too.

---

# Earlier report

**December 24, 2026.**

| | Result |
|---|---|
| Genuine paintings received | **0** |
| Real painting validation | **PENDING.** Nothing here claims otherwise |
| Paintings approved or integrated | 0 |
| New pictures in the game | None. `public/art` is identical to the approved version |

## What was tested instead
Real character pictures from the game, with invented shapes standing in for helmets. The invented shapes were never saved in the project.

| Test | Human | Robot | Raccoonfolk | Slime |
|---|---|---|---|---|
| Original character plus an invented hat is accepted | Yes | Yes | Yes | Yes |
| Outside the repaint area every pixel comes from the original | Yes | Yes | Yes | Yes |
| Another character, or a changed face, is refused | Yes | Yes | Yes | Yes |
| Old headwear still visible is refused | Yes | Yes | Yes | Yes |
| Repaint area never touches the face | Yes | Yes | Yes | Yes |

Also tested: wrong names, wrong sizes, fake transparency, links, duplicates, a batch with good and bad pictures, dry run changes nothing, no integration without a person's approval, prepared files changed after approval, no overwriting of approved artwork, no seasonal integration.

Run them again: `node --experimental-strip-types --test tests/art-importer.test.ts tests/art-production.test.ts` (needs Python with Pillow and NumPy).

## Existing artwork
| Set | Count | State |
|---|---:|---|
| Character portraits | 96 | All present |
| Live collectibles | 177 | All present; same IDs as before |
| Fitted equipment paintings | 0 of 40 planned | Badges are shown |
| Planned independent pictures | 0 of 47 | Optional, or waiting for a season |
