# Dungeon 404: ChatGPT art production kit

**Start with the 4 pictures in `P1 Viking helmet`. Please make nothing else until those 4 are approved.** If the helmets work, the rest will too. If they do not, only 4 pictures need fixing.

There is no student information in this kit.

## Make one picture (about 5 minutes each)
1. Open the folder `P1 Viking helmet`, then one character's folder.
2. Start a **new** ChatGPT chat for every picture.
3. Attach three files, in this order: `1-character.png`, `2-item.jpg`, `3-area.jpg`.
4. Open `prompt.txt`, copy everything, paste it and send.
5. Compare the result with `1-character.png`. Same face? Same clothes? Same size and place? If not, reply: *"Keep the character exactly as in the first image. Change only the yellow area of the third image."*
6. Download the picture (not a screenshot) and give it the **exact file name** from `spec.json` (the line `file`). For example `race-robot-boy__item-viking-helmet-of-indoor-voice.png`.

## Send them back
Upload the finished pictures to Claude in the Dungeon 404 chat and write: *"Check these paintings with the importer."* Claude checks them, shows you before and after, and waits for your approval. You never need the Terminal.

You can also check them yourself in the Artwork Production Center on your Mac.

## Look at this before you accept a picture
```text
[ ] The helmet looks worn, not placed on top
[ ] The old cap, goggles, hair cables or hair tuft are gone
[ ] The face, clothes and pose are the same as before
[ ] Human: both eyebrows are visible
[ ] Robot: the whole screen is visible, and the antenna is still there
[ ] Raccoonfolk: both ears are whole
[ ] Slime: both eyes and eyebrows are free
[ ] The background is transparent or one flat blue
[ ] No text, no logo, nothing cut off
```

## What is in a folder
| File | What it is |
|---|---|
| `prompt.txt` | The text for ChatGPT |
| `1-character.png`, `2-item.jpg`, `3-area.jpg` | The pictures to attach, in this order |
| `spec.json` | File name, size, background, and what is checked |
| `mask.png` | White: may be repainted. Black: must stay. |
| `mask-transparent.png` | The same as a see-through mask, for the "select area" tool or the image API (P1 only) |
| `guide-close-up.jpg` | The helmet lines, enlarged, for you to look at (P1 only) |
| `area-without-lines.jpg` | The repaint area without construction lines (P1 only) |
| `original-portrait.webp`, `original-item.webp` | The approved game files (P1 only) |
| `before-after-template.png` | Empty comparison sheet (P1 only) |

Folders of companions, frames, backgrounds and seasonal pictures have only `1-design.jpg` to attach.

`original-portraits/` has all 96 character pictures. `QUEUE.md` lists all pictures in order of importance. `COMPATIBILITY.md` says which character can wear what. `integration-manifest.json` is for Claude.

**A guide is not artwork.** The white lines and yellow areas only show where a painting belongs.
