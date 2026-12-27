# Human headwear on a headwear-ready head

| | State |
|---|---|
| Viking Helmet, boy | **Approved by Kyle** on December 27, 2026 |
| Crown of Temporary Royalty, boy | **Approved by Kyle** on December 27, 2026 |
| Viking Helmet, girl | **Approved by Kyle** on December 27, 2026 |
| Headwear-ready head, boy and girl | **Approved as internal references.** Never game art |
| The Original Thinking Cap, boy | **Size B approved by Kyle** on December 27, 2026: 12% smaller |
| Wizard Hat, Top Hat, Pirate Hat, Propeller Crown, boy | **Approved by Kyle** on December 27, 2026: [picture](../final/four-hats-close-up.jpg) |

The new hats replaced the earlier versions in the artwork list, so the total stayed the same: 132 designs at that time, all approved. The earlier versions are in `art-production/backups/*/2026-12-27-approved`. Nothing is in the game, and the default student character was not replaced.

## Thinking Cap: the three sizes Kyle chose from
**[Comparison](../skin-tones/thinking-cap-sizes.jpg)** and **[all six proposed skin tones](../skin-tones/thinking-cap-tones.jpg)**. Compared with the new version in column 5:

| | Asked for | Measured width of the brim | Height |
|---|---|---|---|
| Column 5 | | 219 px | 179 px |
| A | 8% smaller | 202 px, 7.8% smaller | 165 px |
| **B, approved** | 12% smaller | 193 px, 11.9% smaller | 159 px |
| C | 15% smaller | 187 px, 14.6% smaller | 153 px |

- **Not just scaled:** each size is the 3D hat made smaller around the same head and painted again. The opening still fits the skull, so the hat does not float
- **Kept:** light bulb, star embroidery, gold and midnight-blue fabric
- **Corrected:** a thin dark line beside the right end of the brim, visible only on a light page. Column 5 still has it
- **All three passed the unchanged importer:** face, clothes and body are the original. Files: `art-production/pilots/thinking-cap-sizes`

- [Close-up](close-up.jpg)
- [Whole character](full-character.jpg)

Columns: original, headwear-ready without a hat, currently approved, previous refined, new.

## What was wrong
Kyle's diagnosis was right: the first two attempts changed the hat, not the hair under it.

| Attempt | What it did | Why it still looked placed on top |
|---|---|---|
| Approved | Hat as wide as the outline of the hair | It sat on the hair, level and high |
| Previous refined | Hat narrower than the head and tilted sideways | A hat narrower than the head can only rest on it. It was tilted sideways but drawn as seen from above, two angles that do not belong together on a head |

## What is new
**1. The head comes first.** `art-production/pilots/headwear-ready/reference/` holds one picture of the boy and one of the girl without cap and goggles. The hair follows the skull and is low at the crown and the upper temples. The boy keeps his fringe and his curls at the ear and the back of the head, the girl her ponytail. Face, expression, pose, clothes and proportions are the original pixels. These pictures are internal references; the game does not know them.

**2. The hat goes around that head.**

Width of the whole hat as painted, compared with the approved one:

| | Approved | Previous refined | New |
|---|---|---|---|
| Boy, helmet (horn to horn) | 100% | 84% | 92% |
| Boy, crown | 100% | 87% | 94% |
| Boy, Thinking Cap | 100% | 80% | 93% |
| Girl, helmet | 100% | none made | 95% |
| Sideways tilt | about 2 degrees | 14.5 degrees | 5 degrees |

The new hats are larger than the previous ones and a little smaller than the approved ones, because the head without puffy hair is narrower. The rim lies in one plane that leans back 10 degrees, like a real hat: higher at the forehead, lower at the back.

- **Viking helmet:** the rim runs just above the eyebrows and around the back. The dome covers the upper skull. Hair shows only below the rim
- **Crown:** a closed ring around the head. The head hides part of the far points, and the flat hair shows inside
- **Thinking Cap:** still far wider and taller than the head, with its curled brim, gears and light bulb. It is 7% narrower than the approved one. Because the brim is seen slightly from below, the line where it touches the forehead is visible

**3. Contact.** A dark seam directly under the rim, a soft shadow on the hair away from the light, and the underside of the brim in shadow.

## Worth a look
- **The boy without a hat** has smoother hair on top than his original curls suggest. The curls are at the ear, the back and the far side. This is only the reference; under a hat the top does not show, except a little inside the crown
- **The curls at the back** are flatter than in the original, where they stood out under the cap

## Checks
All four passed the importer: face, clothes and body unchanged. See `art-production/pilots/headwear-ready/reports/validation.md`. The importer and its rules were not changed. Robot, Raccoonfolk and Slime artwork was not touched.

## The last four hats of the boy
Wizard Hat, Top Hat, Pirate Hat and Propeller Crown now sit on the same head. [Close](../final/four-hats-close-up.jpg) · [Whole character](../final/four-hats-whole.jpg) · [All headwear together](../final/human-set.jpg)

- **Lower and closer:** the brim or band touches the forehead and goes around the head. The designs are the approved ones
- **All four passed the importer.** No limit was changed for them. Hair sticks out at most 10 pixels, 60 are allowed
- **The pirate hat was refused once:** its dark leather looked too much like the brim of the old cap. The violet edge light of the earlier approved version went back in, and it passed
- Paintings: `art-production/pilots/human-hats-final/inbox`. Commands: `scripts/premium/paint/README.md`
