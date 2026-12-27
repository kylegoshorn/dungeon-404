# Integration plan (not carried out)

**Nothing in this plan has been done.** Each step needs its own yes from Kyle. The January 5 launch does not need any of it.

Every file that a step adds or replaces is listed with its SHA-256 before and after in [`art-production/integration-plan.json`](../../art-production/integration-plan.json).

## The five steps
| Step | What | Files | Size | State |
|---|---|---|---:|---|
| **C. Portraits and auras** | 2 clean portraits, 5 lighter auras | 9 replaced | 0.7 MB, **0.5 MB less than today** | Ready, all approved |
| **A. Collectibles** | 21 repaints, 17 cut closer | 55 replaced, 19 new small copies, 1 list | 3.1 MB | Ready, all approved |
| **B. Fitted hats and capes** | 40 pieces for 11 characters | 160 new pictures, 1 list | 3.1 MB | 38 approved, **2 wait for Kyle** |
| **D. Wide backgrounds** | 12 pictures | 12 new | 1.4 MB | Approved, but the game cannot show them. Needs a separate order |
| **E. Seasons** | 30 paintings, 5 wide scenes | 30 replaced, 35 new | 4.3 MB | Approved as pictures. All seasons stay hidden |

**Recommended order: C, A, B.** C is the smallest and makes pages lighter. A changes only pictures that students already know. B is the visible step and comes last. D and E wait.

## What no step touches
| Protected | How it is checked |
|---|---|
| Collectible ids, names, rarity, prices | They are in `src/lib/content`, which no step changes |
| Who owns or wears what, XP, loot odds | They are in the database and in `src/lib/game`. No step has a migration or opens a database |
| Bell Work, timing, classroom pages | Not one file |

The rehearsal stops with an error if a step changes any file other than artwork, the two picture lists (`thumbs.ts`, `equipped-list.ts`) and the importer's own notes (`status.json`).

## Rehearsed in a throwaway clone
`PY=<python> bash scripts/premium/integration-rehearsal.sh <new folder>` does all of this in about two minutes. The project is not changed and nothing is pushed.

| Tested on December 27, 2026 | Result |
|---|---|
| Steps C, A, B, one commit each | 9, 74 and 150 pictures changed, every one exactly as in the plan |
| Artwork tests after each step | 34 of 34, three times |
| TypeScript with all steps | No errors |
| Each step taken back **alone**, the others stay | Works for A, B and C |
| All steps taken back | The project is **exactly** as before, file by file |

**Found by the rehearsal and corrected:** two tests assumed that no fitted painting is in the game, and that a cape is only one layer. They would have failed after step B. They now test the same rules with and without fitted paintings.

## How to carry out a step, after Kyle's yes
1. New branch from the version that is then in use. Not on `main`.
2. Show first, change nothing: `python3 scripts/premium/integrate-collectibles.py C`
3. Carry out:
   - C or A: `python3 scripts/premium/integrate-collectibles.py C --write` (or `A`)
   - B: `python3 scripts/premium/equip-import.py integrate <names>`. It refuses anything that is not approved
4. `npx tsc --noEmit`, all tests, production build.
5. Look at My Crawler, Inventory and Collection, on a real iPad.
6. One commit for each step. Review, then a separate decision about the release.

**To take a step back:** `git revert <that commit>`, then a new release. No student loses anything, because owned items are stored by id, not by picture. Until then, Teacher > Collections > Character scene **off** hides fitted equipment at once, with no new release.

## Things to know before each step
**A. Collectibles**
- **Do not run `scripts/premium/thumbs.py` afterwards as it is.** It makes small copies only from 700 pixels up (448 for companions). The 17 pictures cut closer are 411 to 679 pixels, so it would delete their small copies. `integrate-collectibles.py` makes each copy by itself and does not have this problem.
- 19 repaints grow from 384 to 768 pixels. They get a small copy for grids and cards, so the collection page stays as light as today.
- Six companions look bigger beside the character, because the empty edge is gone: Slimothy (1.9 times), Zorp (1.6), Sir Sleeps-a-Lot (1.5), Gerald (1.35), Quackmire (1.2), Unit 0.9 (1.1). They stay inside the card and cover nothing important. [Now](combined/companions-closer-today.jpg) and [then](combined/companions-closer.jpg).

**B. Fitted equipment**
- It needs the one CSS rule that is already on this branch ([evidence](ACCEPTANCE.md#the-one-css-rule)).
- **The tip of three slime hats is cut off on My Crawler, only with the iPad sideways:** the Thinking Cap and the Pirate Hat by up to 25 pixels, the Viking helmet by 3. Upright and in the Inventory, all hats are whole. One line in the student page would solve it: `@media (orientation: landscape) { .cx-hero { padding-top: 30px } }`. It was tried on the open page at 12 iPad sizes: no hat is cut off any more. **It is not built in,** because it changes a classroom page. Kyle decides.
- Hats exist for four characters (Human, Robot, Raccoonfolk, Slime). Everyone else sees the round badge, as today.
- If a picture does not load, the whole original portrait and the badge come back.

**C. Portraits and auras**
- The same paintings as today, only cleaner or lighter. Nobody should notice a difference except less haze.

**D. Wide backgrounds, later and optional**
The game would need three things, as a branch of its own:
1. A decision where they appear. Suggestion: behind the character on My Crawler, when the student wears that backdrop and has chosen "Current world".
2. A short list of backdrops with a wide file, and a fallback to today's world picture.
3. Tests for the choice, the fallback and both iPad directions.

**E. Seasons, later**
- Replacing the 30 small designs changes only what the teacher sees under Teacher > Collections. It switches nothing on.
- Students could still not win or own anything. A season has no items today, and the app refuses to release an empty one.
- 30 small copies must be added to `thumbs.ts` in the same commit.
- Real season items would change loot odds: every new item makes the older ones of the same rarity a little less likely. That needs its own decision ([roadmap](../premium-collections/SEASONAL_ROADMAP.md)).
