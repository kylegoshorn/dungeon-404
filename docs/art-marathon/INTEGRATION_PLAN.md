# Integration plan (not carried out)

**Nothing in this plan has been done.** The importer and the artwork were approved by the independent review on December 28, 2026 ([record](acceptance/README.md)). That is not a yes for any step. Each step needs its own yes from Kyle. The January 5 launch does not need any of it.

Every file that a step adds or replaces is listed with its SHA-256 before and after in [`art-production/integration-plan.json`](../../art-production/integration-plan.json).

## The five steps
| Step | What | Files | Size | State |
|---|---|---|---:|---|
| **C. Portraits and auras** | 2 clean portraits, 5 lighter auras | 9 replaced | 0.7 MB, **0.5 MB less than today** | Ready, all approved |
| **A. Collectibles** | 21 repaints, 17 cut closer | 55 replaced, 19 new small copies, 1 list | 3.1 MB | Ready, all approved |
| **B. Fitted hats and capes** | 48 pieces for 11 characters | 180 new pictures, 1 list | 3.2 MB | Ready, all approved |
| **D. Wide backgrounds** | 12 pictures | 12 new | 1.4 MB | Approved, but the game cannot show them. Needs a separate order |
| **E. Seasons** | 30 paintings, 5 wide scenes | 30 replaced, 35 new | 4.3 MB | Approved as pictures. All seasons stay hidden |

**Recommended order: C, A, B.** C is the smallest and makes pages lighter. A changes only pictures that students already know. B is the visible step and comes last. D and E wait.

## Three kinds of approval
| | Pictures | What is allowed |
|---|---:|---|
| Approved as a design | 140 | Nothing by itself |
| Ready for a controlled integration | 93: steps C, A and B | Only after a separate yes for each step |
| Not ready for the game | 47: steps D and E | Separate future work, each with its own order |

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
| Steps C, A, B, one commit each | 9, 74 and 180 pictures changed, every one exactly as in the plan. Step B put in all 48 approved pieces |
| Artwork tests after each step | 38 of 38, three times |
| TypeScript with all steps | No errors |
| Each step taken back **alone**, the others stay | Works for A, B and C |
| All steps taken back | The project is **exactly** as before, file by file |

**Repeated on December 28, 2026, with the corrected importer for C and A,** and also on a copy of the frozen classroom release (`scripts/qa/importer-classroom-copy.sh`). Results: [importer-p2/README.md](importer-p2/README.md).

**Found by the rehearsal and corrected:** two tests assumed that no fitted painting is in the game, and that a cape is only one layer. They would have failed after step B. They now test the same rules with and without fitted paintings. In the last rehearsal, one new importer test read the real picture list of the game and failed after step B. It uses its own list now. The artwork was not the cause.

<a id="older-tests"></a>
## Found on December 28: tests that need an update together with the steps
With all tests, not only the artwork tests, three older tests stop after the steps. The pictures are right, the tests still ask for the earlier ones. **Nothing was changed for this. It belongs into the same commit as the step, and needs Kyle's yes together with it.**

| Step | Test | What it still asks for |
|---|---|---|
| C | `tests/character-phase-two.test.ts`, "Phase II: every new output has matching hashes" | The old checksums of the Frogfolk girl and the Lizardfolk girl in `docs/character-phase-2/assets.json` |
| A | `tests/phase-three-art.test.ts`, "companion paintings" and "equipment paintings" | 768 x 768 pixels for every picture. The 17 pictures cut closer are 411 to 679 pixels |
| A | `tests/art-batch-importer.test.ts`, 8 of 25 tests | Its own copy of the state before the step misses one moved line in `thumbs.ts`. One line in the test, not in the importer |

**All exact values, and the rules for the update: [acceptance/PICTURE_TESTS.md](acceptance/PICTURE_TESTS.md).**

## How to carry out a step, after Kyle's yes
1. New branch from the version that is then in use. Not on `main`.
2. Show first, change nothing: `python3 scripts/premium/integrate-collectibles.py C`
3. Carry out:
   - C or A: `python3 scripts/premium/integrate-collectibles.py C --write` (or `A`). The step is in the game completely, or the game is as it was
   - If the computer went off in the middle: `python3 scripts/premium/integrate-collectibles.py --recover`. Until then, every new start is refused. Do not use `git clean` or delete `.art-import` before that: the originals are in it
   - B: `python3 scripts/premium/equip-import.py integrate <names>`. It refuses anything that is not approved
4. Update the [tests listed above](#older-tests) for this step, with the exact approved values. Then `npx tsc --noEmit`, all tests, production build.
5. Look at My Crawler, Inventory and Collection, on a real iPad.
6. One commit for each step. Review, then a separate decision about the release.

<a id="when-recover-refuses"></a>
**When `--recover` refuses:** the journal, a saved original or a picture in the game is not as it has to be. The program changed nothing and removed nothing. The saved commit has every original, so nothing is lost:
1. Keep the evidence, outside the project: `cp -a .art-import ../art-import-evidence`. Find out why it was changed.
2. Look at what differs from the saved commit: `git status --short public/art/crawl src/lib/art/thumbs.ts`. If something of your own is in that list, save it first. The next step removes it.
3. `git restore public/art/crawl src/lib/art/thumbs.ts`, then `git clean -n public/art/crawl`. That only lists the new small copies. If the list is right, run it again with `-f` in place of `-n`.
4. `mv .art-import ../art-import-old`
5. `python3 scripts/premium/integrate-collectibles.py C`, and the same with `A`. Both have to say "Nothing was changed".

**To take a step back:** `git revert <that commit>`, then a new release. No student loses anything, because owned items are stored by id, not by picture. Until then, Teacher > Collections > Character scene **off** hides fitted equipment at once, with no new release.

<a id="on-a-real-ipad"></a>
## On a real iPad, before any release
**Nobody has done this yet. No computer check replaces it.** With a test student, on one classroom iPad:

| Step | Look at |
|---|---|
| C | A Frogfolk girl and a Lizardfolk girl: no haze behind the head. The five auras, if they are switched on |
| A | Collection, scrolled to the end: sharp pictures, no stutter. Inventory: the companion beside the character |
| B | My Crawler and Inventory with hat and cape. Change the hat ten times. Turn the iPad each time |
| B | A Slime with the Thinking Cap, iPad sideways: the tip is whole while the character floats |
| B | Split View, half and one third: every button on My Crawler can be tapped |
| All | Reduce Motion on: nothing moves. Weak Wi-Fi: no empty character, and no head without its hat |

The full list to print and fill in: [final/IPAD_CHECKLIST.md](final/IPAD_CHECKLIST.md).

## Things to know before each step
**A. Collectibles**
- **Do not run `scripts/premium/thumbs.py` afterwards as it is.** It makes small copies only from 700 pixels up (448 for companions). The 17 pictures cut closer are 411 to 679 pixels, so it would delete their small copies. `integrate-collectibles.py` makes each copy by itself and does not have this problem.
- The importer accepts exactly the 45 pictures that are in the plan today. The plan is written from a preview copy, and the preview copy uses this importer. So a picture approved later needs a small extension of the plan writer first, as an order of its own.
- The small copies have to be the approved ones byte for byte. Another version of Pillow (made with 13.0.0, libwebp 1.6.0) writes other bytes. The importer then stops before the first file and says so.
- 19 repaints grow from 384 to 768 pixels. They get a small copy for grids and cards, so the collection page stays as light as today.
- Six companions look bigger beside the character, because the empty edge is gone: Slimothy (1.9 times), Zorp (1.6), Sir Sleeps-a-Lot (1.5), Gerald (1.35), Quackmire (1.2), Unit 0.9 (1.1). They stay inside the card and cover nothing important. [Now](combined/companions-closer-today.jpg) and [then](combined/companions-closer.jpg).

**B. Fitted equipment**
- It needs the CSS rule that keeps worn pieces at their size ([evidence](ACCEPTANCE.md#the-one-css-rule)).
- It also needs the second CSS rule, for the Slime's three tall hats ([evidence](ACCEPTANCE.md#4-the-tall-slime-hats)). Both rules are on this branch, and both do nothing as long as no fitted piece is in the game.
- **The four display defects found earlier are corrected on this branch** ([details](ACCEPTANCE.md#step-b)): covered buttons in narrow windows, the flat head while a hat loads, the thin line around capes, clipping. These corrections are part of step B and do nothing as long as no fitted piece is in the game
- **The Wizard Hat, Top Hat, Pirate Hat and Propeller Crown of the human boy have a new fit,** approved by Kyle ([picture](final/four-hats-close-up.jpg)). The versions approved before are in `art-production/backups`
- **Under every human hat lies the approved headwear-ready head.** All seven hats of the boy share one file, all seven of the girl another, and the hats contain no skin, so they also fit the skin tones that come later
- **The human girl has the same nine fitted pieces as the boy** ([overview](final/GIRL_AUDIT.md)).
- **Eight capes were cut out again without small holes in front,** with Kyle's yes ([before and after](final/cape-front.jpg)). Step B uses the new files. The versions before are in `art-production/backups`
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
