# Artwork performance

December 27, 2026, measured again with the final files. **Everything here was measured on a Linux computer, in an emulated browser. No physical iPad was used.** File sizes and picture sizes are exact. Speed on a real iPad can be different.

| Known exactly | Measured on the computer | **Not tested** |
|---|---|---|
| File sizes, pixels, unpacked memory, which files a page asks for | Movement at 60 frames per second, time to unpack a picture | Speed, heat, battery and memory limits of a real classroom iPad, the school's Wi-Fi, 30 students at once |

"Proposed" means: with steps A, B and C of the [integration plan](INTEGRATION_PLAN.md), in a throwaway copy.

## What a page loads
The student with the most artwork (mythic, everything equipped), iPad upright, first visit with nothing stored:

| Page | Pictures loaded today → proposed | Unpacked in memory today → proposed |
|---|---:|---:|
| My Crawler | 1,008 → **927 KB** | 20.2 → 24.2 MB |
| Inventory | 1,622 → **1,195 KB** | 21.1 → 24.6 MB |
| Collection, first screen | 723 → 760 KB | 13.9 → 13.9 MB |
| Collection, scrolled to the very end | 4,487 → 4,515 KB | 95.1 → 95.1 MB |
| Loot | 257 → 257 KB | 4.6 → 4.6 MB |
| Today, Leaderboards | 96 → 96 KB | 0.6 → 0.6 MB |

**The human girl with everything equipped,** measured the same way: My Crawler 895 KB and 32.2 MB unpacked, Inventory 1,147 KB and 32.0 MB.

**The two heaviest pages load less than today,** because the lighter auras save more than the fitted pieces cost. They need about 4 MB more memory with a fitted hat, and about 12 MB more with a hat and a cape. The number for the whole collection is an upper limit: browsers let go of pictures that are off the screen.

**Corrected:** an earlier version of this table said 184 KB for the first screen of the Collection. That was too low. The browser already had 21 of the pictures and only asked whether they had changed. The number for today is now calculated from the real file sizes, the proposed one was measured. On the Loot page, each recently won picture adds about 50 KB, today as well.

## Files and storage
| | Today | Proposed |
|---|---:|---:|
| Whole picture folder | 454 files, 20.2 MB | 653 files, **24.1 MB** |
| D. Wide backgrounds, if ever wanted | | + 1.4 MB |
| E. Season paintings, if ever wanted | | + 4.3 MB before the small designs they replace are taken off |
| Skin tones, if they are built | | + 1.7 MB, 40 files. Hats and capes add nothing |

| Step | Large pictures | Small copies | Largest file |
|---|---:|---:|---:|
| A. 38 collectibles | 1,525 → 2,209 KB | 17 → 36 copies, 306 → 890 KB | 102 KB |
| B. 48 fitted pieces, 11 body pictures | 1,865 KB, all new | 690 KB, all new | 119 KB (a body), 42 KB (a piece) |
| C. 2 portraits, 5 auras | 1,097 → **608 KB** | 71 → 50 KB | 99 KB |

Every small copy is under 60 KB. A test checks that.

## Several layers on one character
| | Loaded | Unpacked |
|---|---:|---:|
| Portrait without a fitted hat | 66 to 129 KB | 2.3 MB |
| With a fitted hat (body and hat replace the portrait) | 65 to 131 KB | 6.2 MB |
| Of these the two humans: one head each for all seven hats | 59 KB (boy) and 61 KB (girl) for the head, 6 to 13 KB for each hat | |
| A fitted cape on top (back and front) | 37 to 49 KB more | 8.0 MB more |

- A page shows **one** large character, so this does not multiply. Grids and cards use the small copies.
- Movement stayed at 60 frames per second with the computer slowed down to a quarter. No picture took longer than 7 milliseconds to unpack.

- **Changing between the hats of a human character** loads only the new hat, because the head under it stays the same.

## How pictures are loaded
| Question | Answer |
|---|---|
| Is the whole catalog loaded in advance? | **No.** No page preloads artwork. Only what is equipped or visible is loaded |
| Collection page | Small copies, loaded while scrolling |
| Reduced Motion | Nothing moves, and every picture is shown. Checked on all pages |
| A picture does not arrive | The original portrait and the badge come back |
| A picture is slow | The look from before stays until the new one is complete. In the emulated browsers the switch came less than a second after the last picture |
| Is a picture stored for the next visit? | On the test server the browser asks "still the same?" for every picture and gets a short yes. The hosted server was not looked at |

## Older browsers
WebKit 18.4, the older version that fits the classroom iPads best, passed the same checks as WebKit 26.6 and Chromium: 13 boards with 188 characters, 207 checks on the student pages for each group of students and direction, 699 to 889 checks of the loading in each run, and 828 taps in 23 window sizes. No missing picture. The two earlier corrections for WebKit 18.4 crashes are untouched.

**The Linux test browser for WebKit 18.4 itself stopped in two of the page runs on December 27.** The runs were repeated. To see whether the artwork causes it, the same pages were opened again and again, in two versions of the game:

| Version | Page visits | Test browser stopped |
|---|---:|---:|
| With the new artwork | 284 | 0 |
| The game as it is today, without it | 596 | 4 |

- **"Internal error":** also happens without the new artwork. A Linux library crashes that Safari on an iPad does not use. The [launch report](../launch-readiness/REPORT.md) had recorded the same stop before
- **"Target crashed":** happened once, with the new artwork, and did not come back in either version. The computer's log names the thread that paints. That thread also crashed twice while only today's version was running
- **What this does not show:** how a real iPad behaves. Only the check on the physical iPad can

## Before step B is released
**Try it on one real classroom iPad:** open My Crawler and Inventory with a fitted hat and cape, change the hat a few times, turn the iPad, scroll the collection to the end. That is the one thing this report cannot replace.

Measure again: `scripts/premium/final-weight.py` (files) and `scripts/qa/art-load.mjs` (pages). Earlier review: [../art-production/PERFORMANCE.md](../art-production/PERFORMANCE.md).
