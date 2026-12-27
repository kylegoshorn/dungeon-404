# Combined equipment, student pages and the CSS rule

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
| Light or dark edges? | None that can be seen. The softest edge is on the Robot's top hat and looks clean |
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
| **The tip of three slime hats is cut off on My Crawler with the iPad sideways** | Thinking Cap and Pirate Hat by up to 25 pixels, Viking helmet by 3. A one-line remedy was tried and works, but it changes a classroom page. **Kyle decides**, see the [plan](INTEGRATION_PLAN.md) |
| **Leaderboards have no portraits** | They show rank, gamer tag, level and XP. So there is nothing to replace. Portraits would be a new feature of a classroom page |
| The small portrait at the top of every page never shows equipment | The same today. It uses the approved portrait |
| Auras and platforms are switched off in the live game | They are on in this preview only. Teacher > Collections decides |
| The companion's speech bubble covers part of the character on My Crawler | The same today |
| Loot boxes on the screenshots | In the temporary database each box was set to one rarity, so that every rarity could be photographed. **The real odds were not touched** |

<a id="the-one-css-rule"></a>
## 3. The one CSS rule
The only change to the website on this branch is `.cst .cst-item { max-width: none; }` in `src/components/character-stage.css`.

**[Before and after](css-rule/before-after.jpg), three browsers.** Without the rule the page makes hat and cape 6 % smaller in the Inventory, and 25 % smaller on My Crawler. The old headband shows again and the cape slips off the shoulders.

| Question | Test | Result |
|---|---|---|
| Is fitted artwork in the right place? | Real Inventory and My Crawler | Yes, in all three browsers |
| Do characters without fitted equipment change? | 192 views, compared pixel by pixel | **Not one pixel** |
| Do companion, badge, aura and platform stay in place? | 96 views with today's equipment, pixel by pixel | **Not one pixel** |
| Do other student or teacher pages change? | 28 student pages and 29 teacher pages. The place and size of every element, about 41,000 each time, with and without the rule. Upright and sideways, three browsers | **Nothing moves, except the fitted hat and cape** |

## How to repeat it
```bash
python scripts/premium/preview-copy.py <new folder> --with-waiting     # throwaway copy, the project is not changed
node scripts/premium/combined-boards.cjs <copy> <output>               # the boards; add "selftest" or "blind" to test the check
python scripts/premium/combination-check.py <copy>                     # 117 combinations, pixel by pixel
node scripts/premium/stage-rule-check.cjs                              # the CSS rule, 288 views
```
The student pages need the copy built (`npm run build`), the fictional students (`scripts/qa/seed-student-looks.ts`) and a local server. Then: `scripts/qa/student-looks-browser.mjs`, `scripts/qa/stage-rule-pages.mjs`, `scripts/qa/hero-room.mjs`, `scripts/qa/art-load.mjs`.
