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

## Needs a physical iPad
Smoothness, heat, battery, memory over a full class period, and first load for a full class on school Wi‑Fi. See [the iPad checklist](../launch/2_IPAD_ACCEPTANCE.md).
