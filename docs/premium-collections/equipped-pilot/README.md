# Equipped artwork: pilot and production handoff

**Status: the paintings do not exist yet.** The image account has 0.25 credits left and the cheapest suitable edit costs 0.5, so nothing could be generated without buying credits. Nothing here is finished equipment. Students see badges until real paintings are approved.

## What went wrong before
The rejected version took the inventory picture, resized it and laid it over the character. An inventory picture is seen straight on and from below, with its own light. Every character is turned to the side, with gold light on the left and purple light on the right. No position or size can fix that. The character's own cap also stayed visible underneath.

![Original, rejected overlay and fit plan](comparison.jpg)

The third column is a **drawing plan, not artwork**. It shows where the painting must sit.

## The new rule
| | Inventory artwork | Equipped artwork |
|---|---|---|
| Shows | The object alone | The object worn by one character |
| Used for | Inventory, gallery, loot, badges | The character scene only |
| Files | `public/art/crawl/<item>.webp` | `public/art/equipped/<portrait>/<item>.webp` |
| Made | Once per item | Once per item **and** per character |

A tested rule in `src/lib/art/stage/compose.ts` never places an inventory picture on a body. Without equipped artwork, the item is a badge.

## One helmet, four bodies
| Type | Character | How the same helmet adapts |
|---|---|---|
| Humanoid | Human | Remove the cap and goggles. Paint flattened hair where the cap was, and let the side hair and ponytail stick out under the rim. The band sits just above the eyebrows and covers the tops of the ears. |
| Robotic | Robot | The head is a box, so the helmet opening is a rounded square that sits flat on the metal top edge. Remove the hair cables: they are inside the helmet. The antenna stays and passes through a small riveted slot in the left side. The whole screen stays visible. |
| Animal-like | Raccoonfolk | Both ears stay whole and pass through two leather-edged openings behind the horns. The helmet is narrower, so it sits between the ears. Remove the tuft of hair, except a little fur pushed out under the front rim. The band follows the brow, which tilts up to the right. |
| Non-humanoid | Slime | Remove the cap and goggles. There is no skull: the soft green body fills the helmet, and a small roll of slime bulges out under the rim all the way round. The helmet is wide and has sunk in a little on the left. Green light glows on the inside of the rim. |

The method is already proven in the approved game: the Slime's coats in its evolution pictures (`race-slime-boy-vanguard`, `race-slime-boy-champion`) were painted onto its body this way.

## How to make the four paintings
**Option A: the Gemini app, by hand.** Check your own plan's image limits.
1. Start a new chat. Attach three pictures from `inputs/`, in this order: `<character>-canvas.png`, `helmet-design.png`, `<character>-fit-plan.jpg`.
2. Paste that character's prompt from below.
3. Download the result at full size and send it to Claude. No personal or student information is in these files.

**Option B: Claude generates them.** Four pictures at the lowest listed price of 0.5 credits are 2 credits. Allow about 6 for corrections. This needs your approval and new credits.

## Accept a painting only if
```text
[ ] The helmet looks worn, not placed on top
[ ] The old cap, goggles, hair cables or hair tuft are gone where the plan says so
[ ] The face, clothes and pose are the same as before
[ ] Light comes from the same side as on the character
[ ] It still reads well at iPad size
```

## From painting to game
```
python3 scripts/premium/equip-import.py <painting> race-human-boy item-viking-helmet-of-indoor-voice headwear
```
The importer lines the painting up, removes the blue, splits it into layers and **refuses it if the character changed**. Then one line in `src/lib/art/stage/equipped.ts` turns it on. The importer was tested with invented shapes, not yet with a real painting.

## After the pilot
Only if you approve the four helmets:
1. Repeat with a cape (behind the body, clasp in front) and a sword (held, with the fingers repainted around the grip).
2. Then choose a small set. Every item for every character would be thousands of paintings: 76 wearable or holdable items × 60 boy and girl portraits = 4,560. A realistic plan is 6–10 favorite items for the races your students really pick.
3. Everything else keeps its badge. The crab, blob, cardboard box and snail keep badges for hats on purpose.

## Prompts

### Human (`race-human-boy`)

```text
Edit the FIRST image. It is a finished game character. Paint the helmet from the SECOND image onto this exact character so that it is really worn. The THIRD image is a construction drawing: the white lines show where the helmet sits, how it is turned and how big it is. Do not draw any of those lines, and do not copy its yellow tint.

For this character: Remove the cap and goggles. Paint flattened hair where the cap was, and let the side hair and ponytail stick out under the rim. The band sits just above the eyebrows and covers the tops of the ears.

The helmet: weathered steel dome with bronze bands and round rivets, a small spike on top and two curved ivory horns. Repaint it from the character's own viewpoint: the head is turned to the viewer's right and seen at eye level, so the center band is right of the middle, the far horn is shorter and partly behind the dome, and the inside of the rim is hidden. Do not paste the second image.

Light: warm gold from the left, a thin purple rim light on the right edge, exactly like the rest of the character. Add a soft contact shadow under the rim. Same painterly 3D style, same sharpness, no dark outline.

Keep everything else identical: face, expression, eyes, body, clothes, pose, size and position in the picture. Keep the flat blue background exactly as it is. Square picture. No text, no logo, no extra objects. Friendly for ages 11 to 14.
```

### Robot (`race-robot-boy`)

```text
Edit the FIRST image. It is a finished game character. Paint the helmet from the SECOND image onto this exact character so that it is really worn. The THIRD image is a construction drawing: the white lines show where the helmet sits, how it is turned and how big it is. Do not draw any of those lines, and do not copy its yellow tint.

For this character: The head is a box, so the helmet opening is a rounded square that sits flat on the metal top edge. Remove the hair cables: they are inside the helmet. The antenna stays and passes through a small riveted slot in the left side. The whole screen stays visible.

The helmet: weathered steel dome with bronze bands and round rivets, a small spike on top and two curved ivory horns. Repaint it from the character's own viewpoint: the head is turned to the viewer's right and seen at eye level, so the center band is right of the middle, the far horn is shorter and partly behind the dome, and the inside of the rim is hidden. Do not paste the second image.

Light: warm gold from the left, a thin purple rim light on the right edge, exactly like the rest of the character. Add a soft contact shadow under the rim. Same painterly 3D style, same sharpness, no dark outline.

Keep everything else identical: face, expression, eyes, body, clothes, pose, size and position in the picture. Keep the flat blue background exactly as it is. Square picture. No text, no logo, no extra objects. Friendly for ages 11 to 14.
```

### Raccoonfolk (`race-raccoonfolk-boy`)

```text
Edit the FIRST image. It is a finished game character. Paint the helmet from the SECOND image onto this exact character so that it is really worn. The THIRD image is a construction drawing: the white lines show where the helmet sits, how it is turned and how big it is. Do not draw any of those lines, and do not copy its yellow tint.

For this character: Both ears stay whole and pass through two leather-edged openings behind the horns. The helmet is narrower, so it sits between the ears. Remove the tuft of hair, except a little fur pushed out under the front rim. The band follows the brow, which tilts up to the right.

The helmet: weathered steel dome with bronze bands and round rivets, a small spike on top and two curved ivory horns. Repaint it from the character's own viewpoint: the head is turned to the viewer's right and seen at eye level, so the center band is right of the middle, the far horn is shorter and partly behind the dome, and the inside of the rim is hidden. Do not paste the second image.

Light: warm gold from the left, a thin purple rim light on the right edge, exactly like the rest of the character. Add a soft contact shadow under the rim. Same painterly 3D style, same sharpness, no dark outline.

Keep everything else identical: face, expression, eyes, body, clothes, pose, size and position in the picture. Keep the flat blue background exactly as it is. Square picture. No text, no logo, no extra objects. Friendly for ages 11 to 14.
```

### Slime (`race-slime-boy`)

```text
Edit the FIRST image. It is a finished game character. Paint the helmet from the SECOND image onto this exact character so that it is really worn. The THIRD image is a construction drawing: the white lines show where the helmet sits, how it is turned and how big it is. Do not draw any of those lines, and do not copy its yellow tint.

For this character: Remove the cap and goggles. There is no skull: the soft green body fills the helmet, and a small roll of slime bulges out under the rim all the way round. The helmet is wide and has sunk in a little on the left. Green light glows on the inside of the rim.

The helmet: weathered steel dome with bronze bands and round rivets, a small spike on top and two curved ivory horns. Repaint it from the character's own viewpoint: the head is turned to the viewer's right and seen at eye level, so the center band is right of the middle, the far horn is shorter and partly behind the dome, and the inside of the rim is hidden. Do not paste the second image.

Light: warm gold from the left, a thin purple rim light on the right edge, exactly like the rest of the character. Add a soft contact shadow under the rim. Same painterly 3D style, same sharpness, no dark outline.

Keep everything else identical: face, expression, eyes, body, clothes, pose, size and position in the picture. Keep the flat blue background exactly as it is. Square picture. No text, no logo, no extra objects. Friendly for ages 11 to 14.
```
