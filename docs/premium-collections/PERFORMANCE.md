# iPad and Safari performance

**Everything below was measured in emulated browsers on a Linux computer, not on a physical iPad.** File and picture sizes are exact. Times and smoothness are not iPad numbers.

## Rules this branch follows
| Rule | How it is checked |
|---|---|
| Both WebKit 18.4 crash fixes stay | The approved tests are unchanged, and the full WebKit 18.4 browser set runs again |
| No CSS or SVG `filter` on characters, equipment, auras, platforms, chests or gallery cards | Unit test on the CSS, plus a browser check of what is really applied |
| Only `transform` and `opacity` move | Unit test |
| Reduce Motion gives `transition-duration: 0s` and no running animation | Unit test and browser check |
| Movement stops when the character is off screen | Browser check |
| Outlines of unknown items use a CSS mask, never a filter | Unit test |

## File sizes
| Set | Files | Size |
|---|---:|---:|
| New full pictures | 193 | 7,807 KB in total, the largest 248 KB |
| Small copies (384 px) for grids and cards | 87 | 2,262 KB, instead of 8,331 KB for the full versions |

A page loads only the pictures it shows. Nobody downloads the whole set.

## What a page holds in memory
| Page | Pictures | Unpacked size |
|---|---:|---:|
| My Crawler, fully equipped | 9–10 | 7.8 MB |
| Gallery, one collection | 5–6 | 2.8–3.8 MB (about 450 KB downloaded) |

- Anything shown at 200 pixels or less uses the small copy.
- Gallery cards load when they scroll into view, and Safari skips drawing the ones off screen.

## Loot
| Step | Emulated time |
|---|---:|
| Skip, until the item is shown | 0.06–0.35 s |
| Whole reveal without Skip | 1.8–2.5 s |

## Weak Wi‑Fi
If a character picture does not arrive, the page tries its other size, then shows the drawn character. Lost items, frames, backgrounds, familiars and chests are replaced by their approved drawings. The browser test blocks the pictures on purpose to check this.

## Needs a physical iPad
- smoothness of auras and the reveal
- memory over a whole class period, with many page changes
- heat and battery
- first load for a full class on school Wi‑Fi
- how it feels under Low Power Mode
