# Artwork marathon: results

December 26 and 27, 2026. Branch `feature/premium-art-production-marathon`, from the release candidate `e9fe371df6287c3b75f75beb5ca44b6c7d361677`.

**Not merged, not deployed, no season switched on, no database touched, no credits spent.** The January 5 launch does not depend on anything here.

## State: frozen
**All 140 designs are approved,** also the last eight: six hats and two capes for the human girl. **Artwork production is frozen since December 27, 2026.** Nothing is in the game, and nothing goes there without a new order. Start here: **[final acceptance package](final/README.md)**.

| What | Pictures | State |
|---|---:|---|
| **Approved as designs** | **140** | Rejected: 0, waiting: 0 |
| Of all 140: steps C, A and B | 93 | 7 portraits and auras, 38 collectibles, 48 fitted pieces |
| Of all 140, wide backgrounds: step D | 12 | Optional. The game cannot show them. It needs a page change first, as an order of its own |
| Of all 140, season artwork: step E | 35 | Hidden. No season is switched on, and no season has items |

An approval is about the picture only. It allows no step into the game, no merge and no deployment.

**Reconciled:** 7 approvals on December 26, 124 on December 27, then the last 2. The Slime Viking helmet counts once, although Kyle approved it twice: before and after its correction. 7 + 124 + 2 - 1 = 132 designs. Kyle then approved a better fit for all eight human hats, and eight new pieces for the human girl: 132 + 8 = 140. The records agree: 45 approvals in `art-production/decisions.json`, 95 in `status.json`.

## Still open
| Open | What it means |
|---|---|
| **Physical iPad** | Nobody has looked at this artwork on a real iPad. The checklist is in the [integration plan](INTEGRATION_PLAN.md#on-a-real-ipad) |
| **Skin tones** | Approved as a design, storage tested, not built. [Handoff](final/SKIN_TONE_HANDOFF.md) |

**Corrected on December 27, on Kyle's order:** covered buttons in narrow windows, the flat head while a hat loads, the thin line around capes, clipping, and small holes in the front of eight capes ([before and after](final/cape-front.jpg)). [Details](ACCEPTANCE.md#step-b)

## Checked together, ready for a decision
| Document | In short |
|---|---|
| [Combined equipment, student pages, display corrections](ACCEPTANCE.md) | 13 boards, 3 browsers. Four display defects corrected |
| [Performance](PERFORMANCE.md) | Pages stay as light as today. Not tested on a physical iPad |
| [Integration plan](INTEGRATION_PLAN.md) | Five separate steps, each can be taken back. Rehearsed in a throwaway clone, **not carried out** |

## What is what
**Every picture with its state, size and checksum: [../art-production/INVENTORY.md](../art-production/INVENTORY.md).** It is written by a script, so its numbers are always the current ones: approved, waiting, rejected, unfinished.

| Kind | What it is |
|---|---|
| **Genuine paintings** | Fitted equipment and rebuilt collectibles: made as a 3D object first, then painted. Seasonal pictures: large final versions, painted over the small approved designs. Wide scenes: the approved square picture in the middle, both sides newly painted |
| **Corrections of existing pictures** | 17 items moved closer, 2 portraits without a haze, 5 lighter auras. The same painting as today |
| **Concepts** | 7 loot moments and 5 season boards, made from existing artwork. Ideas, not finished art |
| **Showcases** | 64 characters: 8 body families, boy and girl, 4 rarities. Existing items, plus the painted helmets |
| **Left as they are** | 22 collectibles whose picture today is good. Listed as "Unfinished" |

## Fitted paintings
Each hat is built once as a 3D object, then fitted, tilted and lit for each head. Capes are draped the same way around each body. An image model paints over it together with the hair, fur or slime around the edge. Every pixel outside the repaint area comes from the original portrait. No inventory picture is pasted.

**All 48 are painted, passed the importer and are approved.** The first 40: eight Viking helmets (four boys, four girls), four each of the Crown of Temporary Royalty, Propeller Crown, Wizard Hat, Top Hat, Pirate Hat and Thinking Cap, and eight capes. Then six hats and two capes for the human girl ([overview](final/GIRL_AUDIT.md)).

[Batch 1](batches/1-viking-girls-and-crowns.jpg) · [Batch 2](batches/2-capes.jpg) · [Batch 3](batches/3-wizard-and-top-hats.jpg) · [Batch 4](batches/4-pirate-hats-and-propeller-crowns.jpg) · [Batch 5](batches/5-thinking-caps.jpg). **Boards 0 and 4 show the Slime Viking helmet and the Robot pirate hat as they were before the last correction.** The corrected ones are on [this board](corrections/final-two.jpg).

**The human hats on these boards are the earlier versions.** The current ones: [all human headwear](final/human-set.jpg).

[Batch 0: the four Viking helmets](batches/0-viking-boys.jpg). The human helmet was made again after Kyle's review: lower on the head, with the hair pressed out under the rim.

Numbers and SHA-256: [../art-production/VALIDATION_REPORT.md](../art-production/VALIDATION_REPORT.md).

**Refused by Claude before anyone had to look:** the first version of the robot girl's helmet. The image model had turned the metal green and added two blue stones that looked like eyes. It was painted again, closer to the approved design. The importer refused the first propeller crown of the Robot, because it looked too much like its other crown. It was built again with a tall mast. **No check was loosened.**

**Checked at the end of batch 5:** all 40 pictures for gaps where the page behind the character would show. Found and closed: a slit in the Robot's Thinking Cap, a fine line on the Slime girl's forehead, hairlines between ear and hat on the Raccoonfolk. The boards show the corrected pictures.

## Showcases
[Human and humanoid](boards/showcase-humanoid.jpg) · [Robotic](boards/showcase-robotic.jpg) · [Feline](boards/showcase-feline.jpg) · [Small animal](boards/showcase-small-animal.jpg) · [Large animal](boards/showcase-large-animal.jpg) · [Slime and amorphous](boards/showcase-amorphous.jpg) · [Living object](boards/showcase-object.jpg) · [Unusual fantasy](boards/showcase-fantasy.jpg)

The four boys show the new helmet in the rare, epic and legendary look. Everyone else shows only what the game can really draw today.

## The 177 collectibles
| Result | Number |
|---|---:|
| Keep | 87 |
| Good painting, move it closer | 17 |
| Improve first | 12 |
| Improve later | 31 |
| Titles without a picture, on purpose | 30 |

The main finding: **rarity does not show in the craft.** A mythic hat has less surface detail than a common one. [All details](../art-production/AUDIT.md) · [Rarity side by side](boards/rarity.jpg)

**All 12 priority repaints exist.** [Before and after](boards/items-improve-first.jpg) · [The last five](boards/items-priority-last-five.jpg) · [Moved closer](boards/items-move-closer.jpg)

| Repaint | Better | State |
|---|---|---|
| Bow Tie of the Executive Suite (legendary) | Gold filigree, cut ruby, real folds | Approved |
| Cape of the Overachiever (epic) | Heavy gold cloth, sculpted clasps, a gem | Approved |
| Gavel of the Conditional Committee (epic) | Turned dark wood, gold band, a gem in the head | Approved |
| Pocket Rocket of Rapid Progress (legendary) | Enamel, brass ribs, painted flame | Approved |
| The Original Thinking Cap (mythic) | Midnight blue velvet, sculpted stars, a living bulb | Approved |
| Flag of Floor Nine (epic) | Corrected after the first review | Approved |
| Scarf of Infinite Length (legendary) | Corrected after the first review | Approved |
| Laptop of Zero Pending Updates (legendary) | Ivory and gold case, lit keys, a floating check mark | Approved |
| Coffee Mug of Absolutely No Coffee (uncommon) | Dripping glaze on raw clay, the joke as an enamel badge | Approved |
| Official Department of Redundancy Badge (uncommon) | Rayed red enamel, struck gold frame, two stars on purpose | Approved |
| Gold Star of Excellent Work (uncommon) | Pressed foil with fine rays | Approved |
| Top Hat of Corporate Formality (uncommon) | Cleaner silk and band. The smallest change of all | Approved |

**Improve later, 31 pictures.** A light repaint seldom improves a picture that is already well painted. A new 3D build does.
- **Nine were built again, all approved:** [six of high rarity](boards/items-six-rebuilt.jpg) (The Golden Lanyard, Executive Mahogany, Game Show Lights, Toaster of Prophecy, Legendary Pencil of Finding, Propeller Crown of Ascension) and [three everyday ones](boards/items-three-everyday.jpg) (Monocle of Sudden Sophistication, Lanyard of Visitor Access, Rubber Band of Elastic Deadlines). The rubber band is the smallest step of the nine.
- **Five were painted and not proposed,** because today's picture is better. The reasons are in the inventory.
- **Seventeen were looked at again and left as they are.** They are already well painted.

## Seasons (all hidden)
[Forgotten Infrastructure](boards/season-forgotten-infrastructure.jpg) · [Neon Awakening](boards/season-neon-awakening.jpg) · [Frozen Firewall](boards/season-frozen-firewall.jpg) · [Rise of the Forge](boards/season-rise-of-the-forge.jpg) · [Beyond the Dungeon](boards/season-beyond-the-dungeon.jpg)

Each board has palette, materials, light, signature piece, companion, background, aura, platform and the notes for wearing the pieces. The prompts are in the Center and in [../art-production/seasons](../art-production/seasons).

**Large paintings, approved** (six per season, each beside its small design): [Forgotten Infrastructure](seasons/forgotten-infrastructure.jpg) · [Neon Awakening](seasons/neon-awakening.jpg) · [Frozen Firewall](seasons/frozen-firewall.jpg) · [Rise of the Forge](seasons/rise-of-the-forge.jpg) · [Beyond the Dungeon](seasons/beyond-the-dungeon.jpg). The approval covers the pictures only; it does not switch a season on.

**One wide scene for each season:** [all five](seasons/wide-scenes.jpg), 1536 x 1024. The middle keeps the approved square design, both sides are newly painted. The game shows square backgrounds only, so a wide one needs a small change to the character page first. That change is not part of this branch.

The pieces on the boards are the approved small designs (384 to 448 pixels). All 30 large paintings are finished and passed the importer. They stay hidden, and no season is switched on. **Shape and outline come from the approved design, the surface from the new painting.** Where the painter had broken a detail, such as eyes, dial marks or a flame, the design's own drawing was put back.

## Wide backgrounds (optional)
[All twelve](boards/backgrounds-wide.jpg) beside today's square ones, 1536 x 1024, 82 to 161 KB each. The middle keeps the approved picture and stays calm, so a character can stand there. Both sides are newly painted. They were painted at 1248 x 832 and enlarged by about a quarter.

**The game cannot show them yet.** It uses the square backgrounds. A wide one needs a small change to the character page, which is not part of this branch. The square ones stay as they are.

## Loot moments (ideas)
[All seven](boards/loot-moments.jpg): chest opening, common, rare, epic and legendary discovery, collection completed, newly equipped. The real opening is unchanged. Each idea lasts no longer than today's animation, keeps the Skip button, and stands still under Reduced Motion.

## iPad
[Final measurements](PERFORMANCE.md) · [Earlier review](../art-production/PERFORMANCE.md). Measured on a Linux computer, not on a physical iPad.
- A painted helmet costs 70 to 126 KB in total, instead of the portrait. The inventory lists every file size.
- The five auras weigh twice what they need. Lighter copies are ready.
- Two portraits have a visible haze behind the head. Clean copies are ready.
- **One real fault was found and fixed:** a page rule would have squeezed every worn piece by 6 % on the student pages, so painted helmets would have floated. It is one CSS rule in `src/components/character-stage.css`. All changes to the website are listed in the [review brief](GEMINI_REVIEW_PACKAGE.md#website).

## How the pictures were made, and what it costs
| Way | State |
|---|---|
| **Image model on Claude's own computer** (SDXL base 1.0 and Blender) | **Used for everything here. Free, no usage limit.** Slow: 2 to 9 minutes for each painting, plus the 3D render |
| Higgsfield | Connected, free plan, 0.25 credits left. One picture costs 1 to 2 credits. **Not used.** Its free trial needs a card and renews by itself, so it was not started |
| Vercel AI Gateway | Bills each picture. **Not used** |
| ChatGPT with the kit | Works as before, by hand |

The scripts and prompts are in `scripts/premium/paint`. SDXL is published under the CreativeML Open RAIL++-M license, which allows use of the pictures. The license text was not read again for this project.

## Remaining
**Every planned picture has been painted or looked at.** The [inventory](../art-production/INVENTORY.md) calls 22 collectibles "Unfinished": 17 are already well painted and were left as they are, 5 were painted once, but today's picture is better. Nothing of it is needed for January 5.

What is left are the steps of the [integration plan](INTEGRATION_PLAN.md), only when Kyle asks for them.

The [original queue](../art-production/QUEUE.md) shows the plan before the work began. Its states are out of date.

<a id="tests"></a>
## Tests, December 27, 2026
**Final run, everything approved and the eight capes exchanged,** commit `255d313`. After it, only documents changed:

| Database | Tests | Passed | Failed | Skipped | To-do |
|---|---:|---:|---:|---:|---:|
| PostgreSQL 17.12 | 738 | 708 | 0 | 22 | 8 |
| PostgreSQL 16.16 | 738 | 708 | 0 | 22 | 8 |

Skipped and to-do tests were skipped before this branch too. The two runs before had the same result: before the girl's equipment (`48b2fd8`) and before the approval (`e6a7871`).

| Also run on this commit | Result |
|---|---|
| Lint, types, production build | No new findings, no errors, build finished |
| Integration rehearsal | As planned, everything could be taken back ([plan](INTEGRATION_PLAN.md)) |
| Browser checks | [Final package](final/README.md) |

**PostgreSQL 16 and 17 are not the same coverage.** The hosted database runs 17, the automatic check on GitHub runs 16. Both were run here, on throwaway databases. Neither run used the hosted database.

**One sign-in timing test has failed twice before, both times while something else was using the computer:** once on PostgreSQL 17 on the base release (407 ms, limit 250 ms, a second suite ran beside it), once on PostgreSQL 16 on this branch (221 ms, limit 150 ms, the type check ran beside it). Repeated alone, it passed 39 of 39 on each side. On December 27 it passed in all six complete runs. The sign-in tests ran first, with nothing beside them. It measures speed, not correctness. The limits were not changed.

**Browser checks stopped for six reasons on December 27. None was a fault in the artwork or the game:**
- **The sign-in limit.** The game allows 60 demonstration sign-ins from one address in ten minutes. Three browsers side by side used them up, and the game stopped them, as it should. The limit is unchanged. The checks now sign in each fictional student once (`scripts/qa/sign-in-once.mjs`)
- **The loading check looked too early,** while the browser was still reading the page. Proven on purpose and corrected ([details](ACCEPTANCE.md))
- **The student page check looked too early,** before all pictures of a character were there. Until then the game shows the normal portrait on purpose. The picture taken right after it shows the finished character. The check now waits for that, at most 5 seconds, and still reports a character that is never finished (tried on purpose)
- **Three browsers shared one fictional student** in the loading check. One browser had put on the Wizard Hat, another expected a different hat to stay. The game was right to keep the hat that the student really wore. Reproduced word for word on purpose. Now each browser has its own student, and all runs were repeated
- **The Linux test browser for Safari 18 stopped by itself** in two runs, with two different messages. The first also comes without the new artwork. The second did not come back in either version ([comparison](PERFORMANCE.md#older-browsers)). The runs were repeated, 0 problems
- **No loot box was left.** Each fictional student has eight, and every run opens one. After too many repeats there was none to open. The students were prepared again
