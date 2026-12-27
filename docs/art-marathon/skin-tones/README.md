# Six skin tones for the human characters

**Approved by Kyle on December 27, 2026, as a design:** all six tones for boy and girl, both headwear-ready heads, the skin masks, shared equipment, and the selector for character creation and the Character page. **Not built:** no page and no database was changed. Building it needs its own order. The January 5 launch does not depend on it.

New since the approval: [the storage was tested](PLAN.md), [handoff for building it](../final/SKIN_TONE_HANDOFF.md), [all twelve appearances](../final/twelve-appearances.jpg).

## Look at these
| | |
|---|---|
| [Boy, six tones](six-tones-boy.jpg) and [girl, six tones](six-tones-girl.jpg) | Fair, Light, Medium, Tan, Deep, Dark. **Tan is today's artwork, unchanged** |
| [Boy with equipment](equipment-boy.jpg) and [girl with equipment](equipment-girl.jpg) | Every hat and cape shown, on all six tones |
| [Thinking Cap, three sizes](thinking-cap-sizes.jpg) and [on all six tones](thinking-cap-tones.jpg) | A, B and C. **Kyle chose B** |
| [How it works](how-it-works.jpg) | The skin region and what is kept |
| [Selector](selector.jpg) | Pictures of the prototype |
| [Selector prototype](selector-prototype.html) | One file to click through. Open it in a browser; it needs no internet |

Technical plan, storage and performance: [PLAN.md](PLAN.md).

## What stays the same
The face, expression, body, clothes, pose and transparency are the original painting. Only the skin gets a new color:
- **No flat color on top.** Each tone has its own colors for shadow, middle and light, because dark skin is not light skin with less light. Folds, freckles, blush and lips are kept, and the violet and golden light of the dungeon is put back on top
- **Nothing else changes.** Outside the skin region the difference is zero on all twelve pictures. Hair, eyes, eyebrows, teeth and clothes are outside it
- **Skin region:** 13.6% of the boy, 12.8% of the girl: face, ears, neck, forearms and hands

## Equipment: painted once, worn by every tone
A hat is stored without the head. The head comes from the character in the chosen tone, and the hat lies on top. The shadow of the hat is stored as transparent black, so it darkens every skin naturally.

| Shown | Boy | Girl |
|---|---|---|
| Default character, headwear-ready head | yes | yes |
| Viking Helmet | yes | yes |
| Crown, Thinking Cap (A, B, C) | yes | not painted for the girl |
| Wizard Hat, Top Hat, Pirate Hat, Propeller Crown | yes, [new board](../final/equipment-six-tones-boy.jpg) | not painted for the girl |
| Both capes | yes | not painted for the girl |

**Compared with the approved pictures on Tan,** the layered hats look the same: at most 92 pixels per picture differ visibly under a magnifier.

**Rule for future equipment:** paint it on the headwear-ready head. The importer then takes the skin out by itself, and the piece fits all six tones.

## Honest limits
- **Freckles are fainter on Deep and Dark.** The fine shading is softer there too, as dark skin shows less contrast in the same light
- **The girl on Dark** has one reddish spot near the ear, about one pixel, visible only when strongly enlarged
- **The gloves on the belt and the leather parts** look skin-like in color but are clothing. They keep their color
- **Not seen on a real iPad.** The prototype was tried in Chromium at iPad and phone size and in the current Safari engine at iPad size

## Decided by Kyle
The six tones, the selector and Thinking Cap size B. Building it into the game is a separate order.
