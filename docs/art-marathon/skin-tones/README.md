# Six skin tones for the human characters: proposal, waiting for Kyle

**Not approved, not in the game, no page and no database changed.** Everything was made on this computer without credits. The January 5 launch does not depend on it.

## Look at these
| | |
|---|---|
| [Boy, six tones](six-tones-boy.jpg) and [girl, six tones](six-tones-girl.jpg) | Fair, Light, Medium, Tan, Deep, Dark. **Tan is today's artwork, unchanged** |
| [Boy with equipment](equipment-boy.jpg) and [girl with equipment](equipment-girl.jpg) | Every hat and cape shown, on all six tones |
| [Thinking Cap, three sizes](thinking-cap-sizes.jpg) and [on all six tones](thinking-cap-tones.jpg) | A, B and C for the open decision |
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
| Both capes | yes | not painted for the girl |

**Compared with the approved pictures on Tan,** the layered hats look the same: at most 92 pixels per picture differ visibly under a magnifier.

**Rule for future equipment:** paint it on the headwear-ready head, then cut it out with the existing command. It then fits all six tones, and `skin_color_in_layer` reports skin that was left in it by mistake.

## Honest limits
- **Four of the boy's hats are not converted yet:** Wizard Hat, Top Hat, Pirate Hat and Propeller Crown. They still sit on the older head. They come next, once the Thinking Cap is decided
- **Freckles are fainter on Deep and Dark.** The fine shading is softer there too, as dark skin shows less contrast in the same light
- **The girl on Dark** has one reddish spot near the ear, about one pixel, visible only when strongly enlarged
- **The gloves on the belt and the leather parts** look skin-like in color but are clothing. They keep their color
- **Not seen on a real iPad.** The prototype was tried in Chromium at iPad and phone size and in the current Safari engine at iPad size

## Decisions for Kyle
1. The six tones, for the boy and the girl
2. The selector: where it stands and how it looks
3. The size of the Thinking Cap: A, B or C

Building it into the game is a separate order, after these.
