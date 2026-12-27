# iPad speed and safety

**Measured in emulated browsers on a Linux computer, not on a physical iPad.** File and picture sizes are exact.

The rules and measurements of the approved version still apply: [premium-collections/PERFORMANCE.md](../premium-collections/PERFORMANCE.md). Both WebKit 18.4 crash fixes are untouched.

## What a fitted painting will cost
| | Files | Unpacked in memory |
|---|---|---:|
| Character without a painting | 1 portrait | 2.3 MB |
| With a painted helmet | body + front, instead of the portrait | about 6.3 MB |
| Small copy on cards and in grids | 384 × 384 each | 0.6 MB per layer |

- One page shows one large character, so the extra memory does not multiply. Grids use the small copies.
- Only the equipped pieces are loaded, never the whole set.
- If any layer of a painting fails to load, the whole original portrait and the badge come back. A character is never shown without a head.

## What this version adds
| Check | How |
|---|---|
| Header portrait: small file missing, then large file, then the drawn character | Browser test that blocks the files |
| Twelve quick equipment changes leave the same number of layers | Browser test |
| Thirty characters in a row leave no old layers in the preview gallery | Browser test |
| No filters on any character layer; no near-zero transitions | Unit test and browser test |
| Movement stops off screen and under Reduce Motion | Browser test |
| Live Checkpoint answers and Bell Work typing | Existing browser tests, also on WebKit 18.4 |

## Artwork weight, measured on December 26, 2026
`python3 scripts/premium/art-weight.py` measures it again. It changes nothing.

| Set | Files | Average | Largest | Unpacked in memory, each |
|---|---:|---:|---:|---:|
| Items | 100 | 33 KB | 84 KB | 0.8 MB |
| Characters | 94 | 74 KB | 159 KB | 1.6 MB |
| Companions | 20 | 36 KB | 78 KB | 1.2 MB |
| Frames | 14 | 40 KB | 130 KB | 1.0 MB |
| Backgrounds | 12 | 31 KB | 42 KB | 1.0 MB |
| **Auras** | 5 | **167 KB** | 186 KB | 1.0 MB |
| Rooms | 6 | 129 KB | 248 KB | 5.8 MB |
| Wide worlds | 3 | 303 KB | 323 KB | 10.5 MB |
| Small copies | 103 | 26 KB | 43 KB | 0.6 MB |

All 454 pictures are WebP and take 20.2 MB together. Nobody downloads the whole set.

**All new paintings**, measured on December 27, 2026:

| Set | Files | Average | Smallest | Largest | Compared with today |
|---|---:|---:|---:|---:|---|
| Fitted hats: hat layer and body together | 32 | 97 KB | 67 KB | 131 KB | The portrait they replace weighs 94 KB on average |
| Fitted capes: cape layer only, the portrait stays | 8 | 45 KB | 39 KB | 50 KB | Added to the portrait |
| Small copies of one fitted painting | 40 | 31 KB | 17 KB | 43 KB | |
| Large season paintings (hidden) | 30 | 89 KB | 38 KB | 180 KB | The small designs weigh 41 KB on average |
| Wide scenes and backgrounds (not used by the game yet) | 17 | 125 KB | 82 KB | 161 KB | The square ones weigh 20 to 41 KB |
| Collectible proposals | 45 | 63 KB | 25 KB | 102 KB | Today 58 KB, because the five auras get lighter |

No fitted or season painting goes over the limit that the importer sets for its kind.

**The first painted helmets**, one by one:

| Character | Helmet layer | Body | Both, instead of the portrait | Small copies together |
|---|---:|---:|---:|---:|
| Human | 12.1 KB | 58.0 KB | 70.1 KB | 25.3 KB |
| Robot | 11.0 KB | 63.5 KB | 74.5 KB | 26.8 KB |
| Raccoonfolk | 13.6 KB | 112.4 KB | 126.0 KB | 40.5 KB |
| Slime | 20.8 KB | 90.2 KB | 111.0 KB | 39.0 KB |

| Finding | What it means | State |
|---|---|---|
| Two portraits have a grey haze behind the head that ends in a hard line (Frogfolk girl, Lizardfolk girl) | Visible on dark pages. The other 92 are clean | Clean copies are ready as proposals |
| The five auras weigh about twice what they need | 80 KB less for each student who wears one | Lighter copies are ready as proposals |
| 17 items fill less than three quarters of their picture | They look small and unimportant beside others | Closer copies are ready as proposals |
| Every item, character and companion picture over 512 px has a small copy | Grids stay light | Good |
| A helmet layer uses the whole 1024 px canvas, about 4 MB unpacked, and most of it is empty | Fine for one large character. Grids use the small copy (0.6 MB). Do not show more than one full-size painted character at a time | Good. Cutting the layer to its contents would save about 3 MB, but needs a change to the shared stage. Not done |
| **A page rule squeezed worn pieces.** `.workspace img { max-width: 100% }` made the wider canvas of a worn piece 6 % too small on every student page, so a painted helmet would have floated above the head | It never showed, because no painting is in the game yet | **Fixed** in `src/components/character-stage.css`, with a test. This is the only change to the website |

**Older iPads.** The artwork uses WebP (Safari 14), `aspect-ratio` (15) and container units (16). Tints use `color-mix`, which needs iPadOS 16.2. On an older iPad the pictures still show and only the soft tint behind them is missing. No CSS or SVG `filter` is used on any character layer.

**Reduced Motion and turning the iPad.** The new review boards were opened at 768 × 1024 and 1024 × 768, with and without Reduced Motion: nothing scrolls sideways, every button is at least 44 px high, and nothing moves when Reduced Motion is on.

## Needs a physical iPad
Smoothness, heat, battery, memory over a full class period, and first load for a full class on school Wi‑Fi. See [the iPad checklist](../launch/2_IPAD_ACCEPTANCE.md).
