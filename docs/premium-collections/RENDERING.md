# How a dressed character is drawn

One component draws every dressed character: `CharacterStage` (`src/components/character-stage.tsx`). It is used on My Crawler, Inventory, the collection preview and the teacher's collection page.

| Part | File | Job |
|---|---|---|
| Composition | `src/lib/art/stage/compose.ts` | Decides which layers exist, their order and position. No browser code, so tests check it directly |
| Anchors | `src/lib/art/stage/anchors.ts` | Where head, face, neck, back and ground are on each portrait |
| Fits | `src/lib/art/stage/fits.ts` | How each item's picture hangs from an anchor |
| Effects | `src/lib/art/stage/effects.ts` | Auras and platforms |
| Drawing | `src/components/character-stage.tsx`, `.css` | Places the pictures. Makes no decisions |

## Layers, back to front
background → aura → platform → back (capes, wings, bags) → portrait → neck → face → head → beside (tool and artifact) → companion → frame → foreground → badges

## Rules
1. **Everything is a percentage**, so one set of numbers works at every size.
2. **The character never moves** when equipment changes. Only a platform lifts it.
3. **A hat shrinks instead of being cut off.** Capes on shoulders-up portraits are clipped at the portrait's edge.
4. **Ownership is not decided here.** The server checks it when an item is equipped, exactly as before. The renderer only receives what the database says is worn.
5. **The eight slots are unchanged.** Wings and capes use the existing accessory slot.

## What a student sees when something is missing
| Missing | Shown instead |
|---|---|
| Anchor, fit or painting for a hat or accessory | The approved small badge |
| Painting for any item, frame, background, familiar or chest | The approved vector drawing (`src/components/painted-image.tsx`) |
| Painted portrait | The vector character, with badges |
| Painting for an aura or platform | The CSS version |
| Item background painting | The vector backdrop |

A picture that does not arrive on a slow network counts as missing. The character first tries its other file size.

## Where the vector or cropped look remains
- The 42-pixel character in the page header keeps the approved drawing. Equipment cannot be read at that size.
- Seven accessories stay badges because they are worn where portraits hide them: socks, wristwatch, lanyard, fanny pack, friendship bracelet, gauntlets and golden lanyard. The Helmet of Selective Hearing also stays a badge. All have paintings in the inventory and gallery.

## Adding an item later
1. Add the picture (see `PROMPTS.md`).
2. Add one line to `FITS` in `fits.ts`. Without it, the item is a badge.
3. Run `npm test`, then look at it in Inventory on a tall, a broad and a small character.
