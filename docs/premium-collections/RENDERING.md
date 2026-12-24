# How the character scene is drawn

One component draws it: `CharacterStage` (`src/components/character-stage.tsx`), on My Crawler, Inventory, the gallery and the teacher's collection page.

**Main rule: an inventory picture is never drawn on a character as worn or held equipment.** A test checks every item on every portrait.

| Part | File | Job |
|---|---|---|
| Composition | `src/lib/art/stage/compose.ts` | Decides layers, order and position. No browser code, so tests check it directly |
| Equipped artwork | `src/lib/art/stage/equipped.ts` | The list of paintings made for one item on one character, and the short list of hovering artifacts |
| Measurements | `src/lib/art/stage/anchors.ts` | Where each character stands, and body measurements for ordering paintings |
| Effects | `src/lib/art/stage/effects.ts` | Auras and platforms |
| Drawing | `src/components/character-stage.tsx`, `.css` | Places the pictures. Makes no decisions |

## Layers, back to front
background → aura → platform → painted gear behind → portrait → painted gear on body, head and hand → hovering artifact → companion → frame → foreground → badges

## How each item appears
| Item | On the character |
|---|---|
| Has a painting made for this exact portrait | That painting. **None exist yet** |
| Hat, accessory or tool without one | A small badge with a rarity-colored ring |
| Six magical artifacts (heart, orb, eye, semicolon, sacred nugget, first commit) | Hovers beside the character with its own glow |
| Any other artifact | Badge |
| Companion, frame, background, aura, platform | Independent layers, as before |

## Rules
1. Equipped paintings share one canvas that lines up with the portrait. Nothing is scaled or moved for one item.
2. Painted headwear also replaces the portrait with a copy without its own cap, so two hats never show.
3. If any part of a painted item does not arrive, the whole item becomes a badge and the original portrait returns.
4. The character never moves when equipment changes.
5. Ownership is decided by the server when an item is equipped, exactly as before.

## What a student sees when something is missing
| Missing | Shown instead |
|---|---|
| Any item, frame, background, familiar or chest painting | The approved drawing (`src/components/painted-image.tsx`) |
| Painted portrait | The drawn character, with badges |
| Aura or platform painting | The CSS version |

The 42-pixel character in the page header keeps the approved drawing.

To add a painting: `docs/art-production/README.md`.
