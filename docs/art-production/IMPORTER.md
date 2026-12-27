# The painting importer

Checks a finished painting, prepares the game files, and brings them into the game only after a person approved them.

**Proven with four genuine paintings** on December 26, 2026 ([results](VALIDATION_REPORT.md)). They were painted on top of the original portraits. A picture that ChatGPT redraws completely has not been tried yet, so the limits below may still need adjusting then.

## Commands
Run from the project folder. The Artwork Production Center has buttons for the first four.

| Command | What it does |
|---|---|
| `python3 scripts/premium/equip-import.py check <picture or folder>` | Dry run. Writes a report and changes nothing else |
| `… import <picture or folder>` | Checks, then prepares files in `art-production/staging`. The game does not change |
| `… approve <name> --by <who>` | After looking. Add `--accept-warnings` if the report had points to look at |
| `… reject <name> --why "<text>"` | Sends it back |
| `… integrate <name>` or `--all` | The only step that changes the game. Approved pictures only |
| `… status` | The state of every picture |
| `… --self-test` | Tests the importer itself |

The file name decides everything: `<character>__<item>.png`, or `<id>.png` for a companion, frame or background. Only names in the [queue](QUEUE.md) are accepted.

Every step for the first painting, ready to copy: `docs/art-production/FIRST_PAINTING.md`.

## What is checked
| Check | Limit | If it fails |
|---|---|---|
| Name is in the queue, once per batch | exact | Refused |
| File | PNG, WebP or JPEG up to 25 MB, not a link | Refused |
| Size | Square, at least 1024 × 1024 for fitted paintings | Refused |
| Background | Truly transparent, or flat blue (0, 60, 255). A painted checkerboard is recognized | Refused |
| Alignment | Moved by up to 52 pixels and resized by up to 8 % is corrected | More is refused |
| Same character | Average color difference up to 22 of 255 | Refused |
| Same face | No small square of the face over 42 | Refused; over 25 is a point to look at |
| Same outline | At least 95.5 % overlap | Refused |
| Same clothes and body | At most 6 % of the squares over 45 | Refused; any at all is a point to look at |
| New equipment is there | At least 3,000 changed pixels in the repaint area | Refused |
| Old hat is gone | Less than 45 % of it still visible | Refused |
| Nothing is cut off at the boundary | At most 25 % of the lower edge | Refused; over 8 % is a point to look at |
| Antenna, ears and similar parts | Difference up to 34 | Point to look at |
| Same picture sent twice | Exact copies and look-alikes | Refused |
| Finished file size | Front and back 250 KB, body 200 KB, small copy 80 KB | Refused |
| Hat on a headwear-ready head: does the hair fit under it? | At most 60 pixels of hair may show outside the painted hat where the painting has none | Refused, with "smaller than the hair" |
| The approved headwear-ready head and its skin mask | Same SHA-256 as in `art-production/heads.json` | Nothing is prepared |

## What it cannot judge
It cannot tell whether a helmet looks **worn**, well lit or attractive, or whether an object is appropriate for school. That is why nothing is integrated without a person's approval.

## Why the original character is safe
The game file is not the delivered painting. Outside the repaint area every pixel comes from the original portrait. The checks above exist so that the painting and the original still meet cleanly.

## How a painting becomes game files
All checks above come first. They are the same as before December 27, 2026. Only the cutting changed, in `scripts/premium/layers.py`:

| Kind | What is prepared | Why |
|---|---|---|
| **Hat on an approved headwear-ready head** (human boy and girl) | `body.webp` is the whole head without a cap. The hat is a file of its own, without skin. Only the shaded hair directly under the rim stays with it. The shadow on the skin is transparent black | The head is complete while the hat loads. One hat fits all six skin tones. All hats of a character share the same body file |
| **Hat on another character** | As before: body without the old headwear, and the front layer | Robot, Raccoonfolk and Slime are unchanged |
| **Cape** | The part behind the body continues 4 pixels under the outline of the body | Without it, a light page shines through as a thin line |
| **Front of a cape** | Cloth that is as bright as what it covers belongs to the cape too. Holes and dashed lines are closed, only inside the repaint area | Without it, the backpack shows through in fine blotches. The eight capes approved before December 27 were cut again for this reason |

`art-production/heads.json` lists the two heads that Kyle approved. A painting counts as "made for the headwear-ready head" only if it matches that head outside the hat. A painting on the normal character is cut in the older way.

## How the limits were chosen
Pictures of the **same** character in other clothes, and of **other** characters, were compared with the originals:

| Compared with the original | Color difference | Face | Outline | Refused? |
|---|---:|---:|---:|---|
| Limit | 22 | 42 | .955 | |
| Slime, Adventurer | 21.4 | 22.3 | .973 | No. It is the same body in the same place, so it stays inside the limits |
| Slime, Vanguard (coat added) | 32.3 | 13.8 | .947 | Yes |
| Slime, Champion | 42.2 | 34.6 | .878 | Yes |
| Slime, Ascended | 32.9 | 14.5 | .913 | Yes |
| Human, girl instead of boy | 18.8 | 48 | .907 | Yes |
| Robot, girl instead of boy | 27.8 | 79 | | Yes |
| Raccoonfolk, girl instead of boy | 36.6 | 133 | | Yes |
| Slime, girl instead of boy | 14.5 | 77.5 | | Yes |

No single check catches everything (the Slime girl passes the color check). Together they caught every wrong picture. The first row shows the limit is close to a real change, so **always look at the before-and-after picture**.

## Where things go
| Folder in `art-production/` | Contents | In Git? |
|---|---|---|
| `inbox/` | Pictures you added | No |
| `staging/` | Prepared files and `look.jpg` (before and after) | Only the four pilot helmets |
| `rejected/` | Refused pictures | No |
| `reports/validation.json`, `validation.md` | Report for the computer, and for you | No |
| `queue.json` | The plan | Yes |
| `status.json` | What was validated and approved | Yes |
| `audit.json`, `proposals/` | The review of all 177 collectibles, and the proposed pictures | Yes |
| `decisions.json` | Kyle's yes, no or later for each proposal | Yes, once it exists |

Rejected and staged pictures are never in `public/`, so the website cannot show them. Seasonal pictures can be checked and approved but are not integrated until their season is approved.

## Approved artwork is never overwritten
`integrate`, `import`, `approve` and `reject` ask the game itself, not only `status.json`, so a missing or reset `status.json` changes nothing:

| Already there | Result |
|---|---|
| The item is in `equipped-list.ts` for this character | Refused |
| Its picture, back part or small copy is in `public/art/equipped` | Refused |
| `body.webp`, the character without a hat, which all hats of that character share | Kept. The new hat is added beside it. If the prepared one looks different, refused |
| `equipped-list.ts` cannot be read | Refused |

The whole batch is checked before the first file is written. If writing fails half way, every new file and the list are put back. There is no option to force it.

## Take a painting out
Ask Claude. By hand, for one character and one item:
1. Remove the item from `src/lib/art/stage/equipped-list.ts`. The badge returns at once. No student loses anything.
2. Delete `<item>.webp` and `<item>-back.webp` in `public/art/equipped/<character>/` and in its `t` folder. Keep `body.webp` while another hat of that character uses it.
3. Delete the entry in `art-production/status.json`.

Git keeps the old version. Only after all three steps can a new painting for that item be imported.
