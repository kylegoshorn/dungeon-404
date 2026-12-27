# Combined equipment, student pages and display corrections

December 27, 2026. **Everything here was seen and measured in emulated browsers on a computer, not on a physical iPad.** All students are fictional. The pictures come from a throwaway copy of the project that contains the approved artwork (steps A, B and C of the [plan](INTEGRATION_PLAN.md)). The project itself has none of it in the game.

Browsers: Chromium 159, WebKit 26.6 and **WebKit 18.4**, the older version that matches the classroom iPads best. The boards are drawn by the game's own character component, not by a picture program.

## 1. Several pieces at the same time
| Board | Shows |
|---|---|
| [Eight body families, boy and girl](combined/eight-families.jpg) | Everything equipped at once: hat, cape, tool, artifact, companion, aura, platform, frame, background |
| [Human boy](combined/hats-and-capes-human.jpg) · [Human girl](combined/hats-and-capes-human-girl.jpg) · [Robot](combined/hats-and-capes-robot.jpg) · [Raccoonfolk](combined/hats-and-capes-raccoonfolk.jpg) · [Slime](combined/hats-and-capes-slime.jpg) | Every fitted hat with both fitted capes |
| [All 20 companions](combined/companions.jpg) | Beside characters with hat and cape |
| [Six companions cut closer](combined/companions-closer.jpg) · [the same today](combined/companions-closer-today.jpg) | They look bigger, because the empty edge is gone |
| [Auras and platforms](combined/auras-platforms.jpg) · [Frames and backgrounds](combined/frames-backgrounds.jpg) | All 5, all 5, all 15, all 12 |
| [Open stage](combined/open-stage.jpg) | The large layout of My Crawler, without a frame |
| [Fallbacks](combined/fallbacks.jpg) | What happens without a painting, with seasonal wings, or when a picture does not arrive |

| Kyle's question | Result |
|---|---|
| Original headwear underneath? | No. A hat always comes with its own body picture without the old cap |
| Anything floating by accident, wrong size, wrong order, twice, missing? | No. 188 characters with 236 painted pieces and 110 badges on 13 boards, in each of the three browsers: **0 problems**. In Safari 18, one first photo was taken before a character was complete; the check now waits for the finished character, and three repeats passed |
| Clipping through faces or bodies? | No. All 139 combinations of hats and capes were measured: no hat pixel lies over a cape, no body part is missing. The face is the original one; the only difference is what saving a picture again always causes |
| Light or dark edges? | None that can be seen in the game's dark scenes. The softest edge is on the Robot's top hat and looks clean. The hairline of the capes on light pages is corrected, see [section 5](#step-b) |
| Unsupported combinations? | The round badge appears, as today, and the character stays whole |

**The check itself was tested:** seven faults were built in on purpose, and all seven were found. One hidden character on each board was found on all 13.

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

**207 checks for each group of students (six different characters, then six human girls), in each direction and each of the three browsers: 12 runs, 0 problems.** Checked on every page: no missing picture, no page wider than the screen, no script error, every piece worn exactly as the game's list says. Hat and cape were also changed by tapping, and the change was still there after a reload.

| Finding | Meaning |
|---|---|
| The tip of three Slime hats was cut off on My Crawler with the iPad sideways | **Corrected on December 27,** see [section 4](#4-the-tall-slime-hats) |
| In narrow windows a fitted piece covered buttons. While a hat loaded, the head looked cut flat | **Corrected on December 27,** see [section 5](#step-b) |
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
## 5. Four display defects, corrected on December 27
Kyle ordered these corrections after the artwork approval. **They are on this branch only. No student sees a difference today,** because no fitted piece is in the game. All numbers come from emulated browsers: Chromium, the Safari 26 engine and the Safari 18 engine.

### Buttons covered in narrow windows
In windows up to 700 pixels wide (iPad Split View, phones), hats and the empty edge of their pictures lay over the buttons above the character.

| | Before | Now |
|---|---|---|
| Window sizes with a problem | 10 of 10 up to 700 pixels | **0 of 23** sizes, from a small phone to the largest iPad |
| Fitted pieces that reach into a button | up to 32 of 40 | **0 of 48** |
| Deepest overlap | 56 pixels | None. At least 5 pixels are free |
| Taps that hit the character instead of the button | up to 19 of 36 test points in one window | **0 of 828** |

**How:** the scene of the character no longer catches taps, and My Crawler gives a dressed character a little more room in narrow windows. Characters without fitted pieces do not move. Repeat: `scripts/qa/narrow-buttons.mjs`.

### The flat head while a hat is loading
The new hat and the head under it are two pictures. If the head came first, it looked cut flat.

**Now a character changes only as a whole.** Until every picture of the new look is there, the student sees the look from before. On a first visit that is the normal portrait. Badges, companion and floating items appear at once.

| Tested, upright and sideways, in three browsers | Result |
|---|---|
| The pictures arrive in every possible order | Never a half dressed character |
| A hat, a cape or the head never arrives | The normal portrait and the round badge, as before |
| Changing equipment quickly, several times | The last choice is shown, nothing in between |
| The program of the page starts late | The normal portrait is there from the start |

**About 9,500 checks, 0 problems.** One run first reported an empty portrait. The check had looked while the browser was still reading the page: the element was there, its inside not yet. That was proven with a page that stops exactly at this point. The check now waits for that, and it still reports a portrait that is really invisible. 15 repeats and the whole run passed. The same check on the version before found 122 problems, so it does see the fault. Repeat: `scripts/qa/stage-loading.mjs`.

Human hats have a second protection: the head under them is now complete, with hair.

### The thin line around capes
**[Before and after, on a white page](final/cape-hairline.jpg).** Cape and body both ended in a soft edge at the same place, and the page shone through.

| Pixels where the page shines through | Before | Now |
|---|---:|---:|
| Human, two capes | 1,244 and 1,386 | 0 and 11 |
| Robot | 1,481 and 1,648 | 0 and 0 |
| Raccoonfolk | 1,373 and 1,387 | 4 and 3 |
| Slime | 1,405 and 1,513 | 1 and 0 |

**How:** the cape continues 4 pixels behind the body. This step did not change the approved paintings or the front of any cape. Only the hidden strip is new, and the files became 1 to 5 KB smaller. The earlier files are in `art-production/backups`.

### Small holes in the front of capes (found on December 27)
**Corrected, with Kyle's yes. [Before and after](final/cape-front.jpg).** The importer had kept only those pixels of a cape that differ from the body in brightness. Where gold cloth and backpack are equally bright, tiny holes stayed, and the backpack showed through.

| | |
|---|---|
| The girl's two new capes | Made with the corrected cut. No holes |
| The eight capes of the boys (Human, Robot, Raccoonfolk, Slime) | **Exchanged on December 27.** The same paintings, cut out again: 430 to 3,160 pixels closed in each. The back layer is the same file as before, and the outline of the dressed character is the same except for at most 3 pixels at the edge. Single specks at the edge of fur and scarf, 1 to 102 pixels, fell away. The versions before are in `art-production/backups/*/2026-12-27-before-closed-front` |

### Clipping
| | Result |
|---|---|
| Tall Slime hats, iPad sideways | Whole. Corrected earlier ([section 4](#4-the-tall-slime-hats)), checked again with the hats of both human characters: 1,620 views in three browsers, 0 problems |
| Tall Slime hats, narrow windows | Whole, with the new room |
| 139 combinations of hats and capes | No hat over a cape, no missing body part, nothing cut off by a card or a platform |
| Hats of the human boy and girl | No hair beside the hat: at most 12 pixels of soft edge |

## How to repeat it
```bash
python scripts/premium/preview-copy.py <new folder>                    # throwaway copy, the project is not changed
node scripts/premium/combined-boards.cjs <copy> <output>               # the boards; add "selftest" or "blind" to test the check
python scripts/premium/combination-check.py <copy>                     # 139 combinations, pixel by pixel
node scripts/premium/stage-rule-check.cjs                              # the CSS rule, 288 views
python scripts/premium/final-board.py <output>                         # the boards of the human artwork and the capes
```
The student pages need the copy built (`npm run build`), the fictional students (`scripts/qa/seed-student-looks.ts`; with `QA_SET=girl` six human girls, for the same checks) and a local server. First `scripts/qa/sign-in-once.mjs`, so that several browsers stay below the game's limit of 60 demonstration sign-ins in ten minutes. Browsers that run at the same time each need their own student for changing clothes (`QA_OWNER=2`, `3`). Every page run opens one of a student's eight loot boxes, so after eight runs the students have to be prepared again. Then: `scripts/qa/student-looks-browser.mjs`, `scripts/qa/stage-rule-pages.mjs`, `scripts/qa/hat-check.mjs` (needs `seed-hats.ts`), `scripts/qa/art-load.mjs`, `scripts/qa/narrow-buttons.mjs`, `scripts/qa/stage-loading.mjs`.
