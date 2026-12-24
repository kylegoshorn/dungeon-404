# Physical iPad checklist

Fictional data only. Nothing here touches the hosted site. These checks were done in emulated browsers, **not on a real iPad**. That part is yours.

## Start
In a **new** Terminal window on the Mac, on your home Wi‑Fi:

```bash
cd ~/dungeon-404 && git fetch origin && git checkout --detach origin/feature/premium-art-and-collections && npm ci && npm run build
LAN=1 scripts/rehearsal-sandbox.sh 2027-01-05T14:05:00Z reset
```
- **Mac:** http://127.0.0.1:3098
- **iPad:** the `https://…:3443` address the script prints. Always use **https**.
- `reset` deletes only the sandbox's fictional data.
- If Git says you have local changes, stop and ask. Do not overwrite your artwork.

## Checklist
```text
GET READY (Mac)
[ ] Teacher > Students > a student: give a few hats, capes, familiars and loot boxes

CHARACTER (iPad, both ways up)
[ ] Equip a hat, a cape and a tool: each is a round badge, and nothing covers the character
[ ] Equip the Heart of the Dungeon: it hovers beside the character and glows
[ ] Equip a familiar, a frame and a background
[ ] Reload, change pages, sign out and in: everything is still worn
[ ] Sign in on a second device: same look
[ ] Try a tall, a broad and a very odd race

COLLECTION (Crawler > Collection)
[ ] Items you own come first; unknown ones are dark outlines
[ ] Filters and collection buttons are easy to tap
[ ] Tap an item: the preview fits the screen
[ ] Scroll "Everything" fast, up and down, for one minute: no blank or frozen page

LOOT
[ ] Different boxes look different
[ ] Rarity is easy to tell
[ ] Skip works at once; open five boxes in a row
[ ] Tap many times quickly: only one box opens

CALM AND SAFE
[ ] Settings > Accessibility > Motion > Reduce Motion on: nothing moves
[ ] H.A.L.L. does not cover buttons or interrupt typing
[ ] Use the app 20 minutes with many page changes: Safari never reloads by itself
[ ] The iPad does not get hot

SWITCHES (Mac, as administrator)
[ ] Teacher > Collections: turn off Character scene: the approved portrait comes back
[ ] Turn off Premium loot visuals and Collection gallery: approved screens come back
[ ] Turn everything back on; leave auras and platforms off unless you want them
[ ] Teacher > Collections: all five seasons say "Hidden from students"

CLASSROOM (nothing should have changed)
[ ] Bell Work, Award XP and undo, Project Help, Live Checkpoint
[ ] Projector, timers, Song of the Week, Weekly Bell Work Export
```
If anything fails, write down the device, the iPadOS version and what you tapped.
