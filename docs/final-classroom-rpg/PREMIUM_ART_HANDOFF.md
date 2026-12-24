# Premium Art Studio handoff

For the separate assignment that will add premium artwork. **Nothing described as "future" here is built or switched on.** The Art Studio prototype and its files were not changed on this branch.

## 1. What exists today

| Package | Where | State |
|---|---|---|
| Live item catalog: 100 items (22 headwear, 24 accessories, 30 tools, 24 artifacts) | `src/lib/content/items.ts` | In use. 12 have painted art; the other 88 are drawn from 72 vector symbols |
| Prototype catalog: 100 items (20 headwear, 25 accessories, 35 tools, 20 artifacts), plus 20 companions, 15 frames, 6 backgrounds, 3 seasonal items | `experiments/crawler-interface/public/catalog.js` | Prototype only. The 100 items share 20 pictures |
| Prototype pictures: 30 species, 20 companions, 20 tools, 30 stamps, 9 floors, 1 depot scene | `experiments/crawler-interface/public/assets/` | Prototype only |
| Art direction for the prototype | `experiments/crawler-interface/docs/art-direction.md` | Reference |
| Artwork review page (no student data, no database) | `src/art-studio/main.tsx` → built by `scripts/build-art-studio.mjs` into `public/art-preview.html`, `public/art-studio.js`, `public/art-studio.css` | Review tool. The build stops if server code enters the bundle |
| Painted crawler portraits and worlds | `public/art/crawl/`, registered in `src/lib/art/painted.ts` | In use |
| Prompts, sources and checksums for the painted set | `docs/premium-art/` | Reference |
| Portrait phase 2 records | Branch `feature/premium-character-experience`, folder `docs/character-phase-2/` | Only `review-bundle.json` is on this branch |

**The two 100-item catalogs are different lists.** They share no item names. Decide first whether premium art should repaint the live catalog (safe: same IDs, nobody's collection changes) or add new items (changes loot odds and needs approval). **Recommendation: repaint the live catalog first.**

If the Art Studio on your Mac holds newer artwork, it is not in this repository. Add it on its own branch before integration starts.

## 2. Rendering layers

A portrait is one SVG drawn by `Avatar` in `src/components/art.tsx`, on a 140 × 140 canvas. Bottom to top:

| Order | Layer | Position | Source |
|---|---|---|---|
| 1 | Background | 120 × 120 at (10, 10), clipped to rounded corners | The background chosen last (`backdropOf`), or the collected backdrop |
| 2 | Character | Same 120 × 120 box | `/art/crawl/race-<race>-<boy or girl>.webp`, or the evolution art |
| 3 | Frame, tinted by the chosen border | Whole canvas | `FRAMES` |
| 4 | Headwear badge | Circle, top right (106, 12) | Vector symbol |
| 5 | Accessory badge | Circle, bottom right (98, 92) | Vector symbol |

The large Crawler page stage is ordinary HTML and CSS around that portrait (`src/app/crawler/cinematic.css`): full-page scene, haze, portrait window, pedestal, character, then the class emblem and the familiar in front.

## 3. Equipment slots

The eight slots are headwear, accessory, tool, artifact, frame, background, companion (shown as "Familiar") and title. The first four are fixed by a database rule on `content.slot` in migration 001, so **a new item slot such as wings, aura or platform needs a new migration**. One item per slot can be worn. Tool and artifact are listed, not drawn on the character.

## 4. Portrait anchors (needed before any fitted equipment)

There are none yet: hats and accessories are badges beside the character, chosen so they never cover a nonhuman face.

- Portraits are 768 × 768 WebP with transparency. In the four measured, the painted area starts 46 px from the top and ends 721–722 px down. Width varies a lot: 491 px for Tiny Dinosaur, 670 px for Octopusfolk.
- Suggested form: a data file with one entry for each race **and** appearance **and** evolution stage, in percentages of the square:

```json
{ "race-robot": { "boy": { "initiate": {
  "headTop": [50, 9], "headWidth": 34, "headTilt": 0,
  "back": [50, 48], "backWidth": 62, "neck": [50, 40],
  "handLeft": [18, 70], "handRight": [82, 70] } } } }
```
- A race with no entry keeps today's badge. That makes a gradual rollout safe.
- Mark races that cannot wear an item (`"headTop": null`), such as Cosmic Blob or Living Toast, instead of forcing a bad fit.

## 5. Fitted headwear
- One transparent WebP per hat, 384 px wide, with the wearer's head line at the bottom center.
- Drawn above the character and below the frame. Scale is `headWidth`; rotation is `headTilt`.
- Tall hats need room above the head: the painted area leaves only about 6% at the top. Either allow the hat to pass the clip edge or shrink the character slightly when one is worn.

## 6. Fitted wings and accessories
- Wings and capes need **two** images, back and front, because they go behind and in front of the character. The back layer sits between background and character.
- Backpacks use `back`, badges use `neck`, hand-held items use the hands.
- Until wings have a slot of their own, they must use the accessory slot, so a student cannot wear wings and a badge together.

## 7. Backgrounds
- Fixed on this branch: the chosen background now appears inside the portrait, in the live preview and on the Crawler page.
- Six choices are defined in `src/lib/art/customize.ts`. Each is one line: key, name, level, image, focus point.
- Glitch City, Dragon’s Vault and Forgotten Server Room still borrow existing paintings. Replacing a painting means changing one `image` value.
- Format: 2560 × 1080 WebP, at most 350 KB. Keep the middle calm, where the character stands, and keep words out of the picture.

## 8. Familiars
- Shown beside the character at 76 px, never inside the portrait. Files are looked up by item ID in `paintedArt`.
- Format: 256 × 256 transparent WebP, at most 40 KB, facing left toward the character.
- New familiars change the odds of the existing ones. That needs approval.

## 9. Future aura and platform
- Platform: replace the drawing in `.cx-pedestal`. Aura: a layer between the scene and the character.
- Use only `transform` and `opacity` for motion, and stop it when Reduce Motion is on (the existing rules in `cinematic.css` show how).
- Both need a saved choice. A look unlocked by level can use student preferences, like borders do, with no migration. A collected item needs the slot migration in section 3.

## 10. Inventory preview
- `src/app/crawler/inventory/` already redraws the portrait before anything is saved. New layers should be added as properties of `Avatar`; the preview, Crawler page, projector Top 3 and showcase then all follow.
- Keep the text description for screen readers: `Avatar` lists worn headwear and accessories in its label.
- Unlocks and ownership are checked on the server. The preview must never be the only check.

## 11. Seasonal collections
- Not built. The live catalog has no season field; the prototype has three seasonal badges.
- Suggested: put `season` and `set` in the item's existing `data` field and count owned items per set from `inventory`. No migration is needed for that.
- Never delete an item at season end. Stop it dropping instead, so students keep what they earned.
- No purchase, countdown pressure or lost progress: this is a classroom.

## 12. iPad limits
| Limit | Why |
|---|---|
| Portrait at most 160 KB (largest today: 162 KB) | School Wi‑Fi with a whole class loading at once |
| No more than about 8 full-size portraits on screen | Each 768 px portrait uses about 2.4 MB of memory once opened; all 30 use about 70 MB |
| Lists use lazy loading | Already done in the race and class libraries |
| At most one moving effect per page | Battery and older iPads |
| No WebGL or video backgrounds | Heat, battery, and shared projector time |
| Buttons at least 48 px, text at least 16 px in descriptions | Existing standard |

These sizes are planning limits. **They have not been measured on a real school iPad.** Test one before producing a full set.

## 13. Suggested order
1. Choose: repaint the live catalog, or add items.
2. Paint one hat, one cape and one familiar. Fit them on five very different races (Robot, Octopusfolk, Tiny Dinosaur, Living Toast, Cosmic Blob).
3. Check them on a physical iPad.
4. Write anchors for all races, then produce the rest.
5. Record prompts, sources and checksums as `docs/premium-art/assets.json` does. `tests/premium-art.test.ts` checks the files against it.
