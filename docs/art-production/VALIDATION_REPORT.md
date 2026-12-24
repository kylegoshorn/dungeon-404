# Asset validation report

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

## When the first four paintings arrive
Add the results of `art-production/reports/validation.md` here, with the before-and-after pictures, and say whether any limit in [IMPORTER.md](IMPORTER.md) had to change.
