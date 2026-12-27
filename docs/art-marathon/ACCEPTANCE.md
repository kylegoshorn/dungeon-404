# Combined equipment, student pages and the two CSS rules

December 27, 2026. **Everything here was seen and measured in emulated browsers on a computer, not on a physical iPad.** All students are fictional. The pictures come from a throwaway copy of the project that contains the approved artwork (steps A, B and C of the [plan](INTEGRATION_PLAN.md)). The project itself has none of it in the game.

Browsers: Chromium 159, WebKit 26.6 and **WebKit 18.4**, the older version that matches the classroom iPads best. The boards are drawn by the game's own character component, not by a picture program.

## 1. Several pieces at the same time
| Board | Shows |
|---|---|
| [Eight body families, boy and girl](combined/eight-families.jpg) | Everything equipped at once: hat, cape, tool, artifact, companion, aura, platform, frame, background |
| [Human](combined/hats-and-capes-human.jpg) · [Robot](combined/hats-and-capes-robot.jpg) · [Raccoonfolk](combined/hats-and-capes-raccoonfolk.jpg) · [Slime](combined/hats-and-capes-slime.jpg) | Every fitted hat with both fitted capes |
| [All 20 companions](combined/companions.jpg) | Beside characters with hat and cape |
| [Six companions cut closer](combined/companions-closer.jpg) · [the same today](combined/companions-closer-today.jpg) | They look bigger, because the empty edge is gone |
| [Auras and platforms](combined/auras-platforms.jpg) · [Frames and backgrounds](combined/frames-backgrounds.jpg) | All 5, all 5, all 15, all 12 |
| [Open stage](combined/open-stage.jpg) | The large layout of My Crawler, without a frame |
| [Fallbacks](combined/fallbacks.jpg) | What happens without a painting, with seasonal wings, or when a picture does not arrive |

| Kyle's question | Result |
|---|---|
| Original headwear underneath? | No. A hat always comes with its own body picture without the old cap |
| Anything floating by accident, wrong size, wrong order, twice, missing? | No. 174 characters with 200 painted pieces and 118 badges on 12 boards, in each of the three browsers: **0 problems** |
| Clipping through faces or bodies? | No. All 117 combinations of hats and capes were measured: no hat pixel lies over a cape, no body part is missing. The face is the original one; the only difference is what saving a picture again always causes |
| Light or dark edges? | None that can be seen in the game's dark scenes. The softest edge is on the Robot's top hat and looks clean. **On a light page, all eight fitted capes show a hairline** between body and cape, see [section 5](#step-b) |
| Unsupported combinations? | The round badge appears, as today, and the character stays whole |

**The check itself was tested:** seven faults were built in on purpose, and all seven were found. One hidden character on each board was found on all 12.

**Not possible, and why**
- **Headwear with wings:** the game has no wings. They exist only as hidden season paintings. The fallback board shows that they would appear as a badge.
- **Fitted artwork for the other characters:** not made, on purpose. They use the badge.

**Small things, seen and left as they are**
- A painted frame lies in front of the character, as today. It covers part of some pieces: at most 14 % of a slime cape and 7 % of the slime's tallest hat. It also covers the corner of a companion.
- The Slime boy's rebuilt cheek keeps a faint trace of three pixels from the old cap. It cannot be seen at the sizes the game uses. Six approved hats share this picture, so it was not changed without asking.
- The Legendary Radiance aura touches the edge of its picture, exactly as today's does.

## 2. The real student pages
Six fictional students, one for each rarity, went through the real app. Every page was photographed upright (810 × 1080) and sideways (1080 × 810).

| Page | Upright | Sideways |
|---|---|---|
| My Crawler | [open](student-pages/my-crawler-portrait.jpg) | [open](student-pages/my-crawler-landscape.jpg) |
| Inventory and equipment | [open](student-pages/inventory-portrait.jpg) | [open](student-pages/inventory-landscape.jpg) |
| Choosing equipment, collection, one item, Codex | [open](student-pages/choosing-and-collecting-portrait.jpg) | [open](student-pages/choosing-and-collecting-landscape.jpg) |
| Character cards by rarity | [open](student-pages/character-cards.jpg) | |
| Loot reveal by rarity | [open](student-pages/loot-reveal.jpg) | |
| Leaderboards, Hall of Legends, Showcase, Today, loot boxes | [open](student-pages/other-pages.jpg) | |

**207 checks in each direction, in each of the three browsers: 0 problems.** Checked on every page: no missing picture, no page wider than the screen, no script error, every piece worn exactly as the game's list says. Hat and cape were also changed by tapping, and the change was still there after a reload.

| Finding | Meaning |
|---|---|
| The tip of three Slime hats was cut off on My Crawler with the iPad sideways | **Corrected on December 27,** see [section 4](#4-the-tall-slime-hats) |
| **In narrow windows a fitted piece covers buttons. While a hat loads, the head looks cut flat** | Not corrected, see [section 5](#step-b) |
| **Leaderboards have no portraits** | They show rank, gamer tag, level and XP. So there is nothing to replace. Portraits would be a new feature of a classroom page |
| The small portrait at the top of every page never shows equipment | The same today. It uses the approved portrait |
| Auras and platforms are switched off in the live game | They are on in this preview only. Teacher > Collections decides |
| The companion's speech bubble covers part of the character on My Crawler | The same today |
| Loot boxes on the screenshots | In the temporary database each box was set to one rarity, so that every rarity could be photographed. **The real odds were not touched** |

<a id="the-one-css-rule"></a>
## 3. The first CSS rule: worn pieces keep their size
`.cst .cst-item { max-width: none; }` in `src/components/character-stage.css`.

**[Before and after](css-rule/before-after.jpg), three browsers.** Without the rule the page makes hat and cape 6 % smaller in the Inventory, and 25 % smaller on My Crawler. The old headband shows again and the cape slips off the shoulders.

| Question | Test | Result |
|---|---|---|
| Is fitted artwork in the right place? | Real Inventory and My Crawler | Yes, in all three browsers |
| Do characters without fitted equipment change? | 192 views, compared pixel by pixel | **Not one pixel** |
| Do companion, badge, aura and platform stay in place? | 96 views with today's equipment, pixel by pixel | **Not one pixel** |
| Do other student or teacher pages change? | 28 student pages and 29 teacher pages. The place and size of every element, about 41,000 each time, with and without the rule. Upright and sideways, three browsers | **Nothing moves, except the fitted hat and cape** |

## 4. The tall Slime hats
**[Before and after](slime-hats/before-after.jpg).** With the iPad sideways, the upper edge of the scene on My Crawler cut off the tip of three hats of the Slime: Thinking Cap, Pirate Hat and Viking helmet. Kyle ordered the correction on December 27.

The rule stands in `src/app/crawler/cinematic.css`. It works only in landscape and only while a Slime wears one of these hats: the scene gets 40 pixels of room above the character (Viking helmet: 16). Room that is there already is used first.

**More than the 30 pixels of the first trial,** because that trial measured a character that stands still. On the page it floats up and down by 6 pixels, and 30 would still have cut 1 to 2 pixels at the top. The Viking helmet of the Slime girl is included for the same reason.

**Checked with 12 fictional students at 27 window sizes in Chromium, WebKit 26.6 and WebKit 18.4: 972 views, 0 problems.** Each view was measured with and without the rule.

| Kyle's condition | Result |
|---|---|
| The entire hat is visible | Yes, at every landscape size. The movement itself was measured at two iPad sizes, 1194 x 834 and 1133 x 744. At its highest point, 8 pixels are free above the Thinking Cap and the Pirate Hat, 6 above the Viking helmet of the boy, 11 above the girl's. The tightest window is a small laptop, 1536 x 730: 8 pixels while the character stands still, so 2 are left when it floats up. Before the correction, up to 25 pixels of the tall hats were missing on iPads and 31 on that laptop |
| Size and alignment of the character stay the same | Same size, same distance from the left. The character moves down together with the scene. Pedestal, companion and class medallion follow by at most 1, 3 and 6 pixels |
| No scrolling and no unwanted empty space | The page never scrolls sideways. It scrolled down before and still does, by at most 40 pixels more. The room is added only where it is missing: nothing changes at 1024 x 768, 1366 x 1024 and 1376 x 1032 |
| Characters without equipment stay the same | 0 elements move. The same holds for the wizard hat, for badges, and for these three hats on other characters |
| Portrait and landscape | In portrait, 0 elements move |
| Other classroom pages | 57 student and teacher pages in each direction and browser: only My Crawler in landscape changes, and only for the student with the hat |

**One detail for step B:** the rule needs `:has()`, which Safari knows since version 15.4. An older iPad would show the hat as before, with its tip cut off.

<a id="narrow-windows"></a><a id="step-b"></a>
## 5. Found, not corrected: three points for step B
**Nobody is affected today,** because no fitted piece is in the game. None is corrected, because Kyle's orders did not cover them. The first two have to be solved before step B is released. The third shows only on light pages.

### Buttons in narrow windows
In windows **up to 700 pixels wide**, My Crawler puts the character below the text and buttons. The picture of a fitted piece is larger than the piece itself, and its transparent part lies over the three buttons above the character.

| Window | What happens with any fitted hat or cape |
|---|---|
| Every iPad at full size, upright and sideways | **Nothing is covered.** Checked at 10 sizes |
| 375, 507 and 678 pixels wide (iPad Split View, phones) | "Customize" cannot be tapped. "Race, class and look" and "Allocate Stat Points" are covered partly or completely. The Slime's tall hats also cover them visibly |
| A character without fitted pieces | Nothing is covered |

**A likely solution:** `.cst .cst-item { pointer-events: none; }`. It was tried on the open page, and the button worked again. The visible overlap of about 45 pixels would need a little more room as well.

### While a hat is loading
**[Pictures](slime-hats/while-loading.jpg).** Body and hat are two pictures. The body has no hair where the hat covers it. If the body arrives first, the head looks cut flat until the hat is there: on a fast connection for a moment, on weak Wi-Fi longer. Found on December 27 by delaying only the hat by 4 seconds, in Chromium.

If the hat does not arrive at all, the stage already shows the normal portrait with a badge. Only the waiting time is open. **A likely solution, not tried:** show the normal portrait until all fitted pictures are ready. The headwear-ready head would solve it as well: it is a complete head with hair.

### A hairline between body and cape
Found on December 27 while testing skin tones. The far side of a cape ends exactly where the body begins, and both edges are softly transparent. The background shines through between them. On the dark scenes of the game this cannot be seen, on a light page it is a thin light line.

| | Edge pixels where the background shines through | With the cape continued 4 pixels behind the body |
|---|---:|---:|
| Human boy, two capes | 1,362 and 1,480 | 17 and 17 |
| Robot boy | 1,614 and 1,798 | 20 and 6 |
| Raccoonfolk boy | 624 and 763 | 9 and 18 |
| Slime boy | 1,424 and 1,530 | 5 and 5 |

**The solution exists** (`cape_back` in `scripts/premium/paint/skin.py`) and changes only the hidden strip behind the body. The approved files were not changed. For the human boy it is needed for skin tones anyway, because one cape also carries a little of the old skin color there.

## How to repeat it
```bash
python scripts/premium/preview-copy.py <new folder>                    # throwaway copy, the project is not changed
node scripts/premium/combined-boards.cjs <copy> <output>               # the boards; add "selftest" or "blind" to test the check
python scripts/premium/combination-check.py <copy>                     # 117 combinations, pixel by pixel
node scripts/premium/stage-rule-check.cjs                              # the CSS rule, 288 views
```
The student pages need the copy built (`npm run build`), the fictional students (`scripts/qa/seed-student-looks.ts`) and a local server. Then: `scripts/qa/student-looks-browser.mjs`, `scripts/qa/stage-rule-pages.mjs`, `scripts/qa/hat-check.mjs` (needs `seed-hats.ts`), `scripts/qa/art-load.mjs`.
