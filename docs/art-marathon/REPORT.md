# Artwork marathon: results

December 26, 2026. Branch `feature/premium-art-production-marathon`, from the release candidate `e9fe371df6287c3b75f75beb5ca44b6c7d361677`.

**Not merged, not deployed, no season switched on, no database touched, no credits spent.** The January 5 launch does not depend on anything here.

## Kyle decides
| Decision | Where to look |
|---|---|
| **1. The four Viking helmets: yes, no, or what to correct** | [helmets/all.jpg](helmets/all.jpg) and the four large sheets beside it |
| 2. The proposals for better item pictures | [../art-production/AUDIT.md](../art-production/AUDIT.md), or the board "Better item pictures" |
| 3. May the other 36 fitted paintings start? | Only after decision 1. Same method, about 8 minutes of computer time each |

## What is what
| Kind | Number | State |
|---|---:|---|
| **Finished paintings, fitted** | 4 | Pass the importer without a warning. Not approved, not in the game |
| **Repaints of the weakest items** | 7 of 12 so far | Proposals. Not approved, not in the game. The other 5 are being made |
| **Seasonal paintings** | 0 of 35 so far | The 30 objects are next in line. The seasons stay hidden |
| Small corrections of existing pictures | 24 | 17 items moved closer, 2 portraits without a haze, 5 lighter auras. Proposals |
| Visual concepts | 7 loot moments, 5 season boards | Made from existing artwork. Ideas, not finished art |
| Showcases | 64 | 8 body families, boy and girl, 4 rarities. Existing items, plus the four new helmets |
| Prepared, not painted | 36 | Guide, mask, reference and prompt are ready |
| Unfinished | See "Remaining" | |

## The four helmets
The same helmet was built once as a 3D object, then fitted, tilted and lit for each head. An image model painted over it together with the hair, fur or slime around the rim. Every pixel outside the repaint area comes from the original portrait. No inventory picture was pasted.

| Painting | What was adapted | Importer |
|---|---|---|
| [Human](helmets/race-human-boy.jpg) | The cap and goggles are gone. Curls stick out under the rim | PASS |
| [Robot](helmets/race-robot-boy.jpg) | The cables are gone. The helmet sits flat on the case, behind the antenna | PASS |
| [Raccoonfolk](helmets/race-raccoonfolk-boy.jpg) | Smaller, tilted, between the ears. The ears stay free | PASS |
| [Slime](helmets/race-slime-boy.jpg) | Tilted on the soft head, which bulges below the rim. Also fits the Adventurer, Vanguard and Champion outfits | PASS |

Numbers and SHA-256: [../art-production/VALIDATION_REPORT.md](../art-production/VALIDATION_REPORT.md).

**Where to look twice:** the human helmet sits rather high above the brows, because the original face had to stay untouched. The horns are taller than on the inventory picture, so they read at small sizes.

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

**Repaints so far: 7 of 12.** [Improve first, before and after](boards/items-improve-first.jpg) · [Move closer](boards/items-move-closer.jpg). Where no second picture stands beside the first, the repaint is not finished.

| Repaint | Better | Where to look twice |
|---|---|---|
| Bow Tie of the Executive Suite (legendary) | Gold filigree, cut ruby, real folds | |
| The Original Thinking Cap (mythic) | Sculpted stars, a living bulb | **Still pink.** The idea was midnight velvet and clockwork |
| Cape of the Overachiever (epic) | Heavy gold cloth, sculpted clasps, a gem | |
| Gavel of the Conditional Committee (epic) | Turned dark wood, gold band, a gem in the head | A gem instead of an engraved seal |
| Flag of Floor Nine (epic) | Fringe, forged spear tip, gold pole | The middle is still empty. The crests are small |
| Scarf of Infinite Length (legendary) | Thick yarn, gold border | Not an endless loop. The gold pattern looks a little like letters but says nothing |
| Pocket Rocket of Rapid Progress (legendary) | Enamel, brass ribs, painted flame | |

## Seasons (all hidden)
[Forgotten Infrastructure](boards/season-forgotten-infrastructure.jpg) · [Neon Awakening](boards/season-neon-awakening.jpg) · [Frozen Firewall](boards/season-frozen-firewall.jpg) · [Rise of the Forge](boards/season-rise-of-the-forge.jpg) · [Beyond the Dungeon](boards/season-beyond-the-dungeon.jpg)

Each board has palette, materials, light, signature piece, companion, background, aura, platform and the notes for wearing the pieces. The prompts are in the Center and in [../art-production/seasons](../art-production/seasons).

The pieces on the boards are the approved small designs. No final seasonal painting exists yet.

## Loot moments (ideas)
[All seven](boards/loot-moments.jpg): chest opening, common, rare, epic and legendary discovery, collection completed, newly equipped. The real opening is unchanged. Each idea lasts no longer than today's animation, keeps the Skip button, and stands still under Reduced Motion.

## iPad
[Full review](../art-production/PERFORMANCE.md). Measured on a Linux computer, not on a physical iPad.
- A painted helmet costs 70 to 126 KB in total, instead of the portrait.
- The five auras weigh twice what they need. Lighter copies are ready.
- Two portraits have a visible haze behind the head. Clean copies are ready.
- **One real fault was found and fixed:** a page rule would have squeezed every worn piece by 6 % on the student pages, so painted helmets would have floated. It is one CSS rule in `src/components/character-stage.css` and **the only change to the website**.

## How the pictures were made, and what it costs
| Way | State on December 26 |
|---|---|
| **Image model on Claude's own computer** (SDXL base 1.0 and Blender) | **Used for everything here. Free, no usage limit.** Slow: 4 to 9 minutes for each painting |
| Higgsfield | Connected, free plan, 0.25 credits left. One picture costs 1 to 2 credits. **Not used.** Its free trial needs a card and renews by itself, so it was not started |
| Vercel AI Gateway | Bills each picture. **Not used** |
| ChatGPT with the kit | Works as before, by hand |

The scripts and prompts are in `scripts/premium/paint`. SDXL is published under the CreativeML Open RAIL++-M license, which allows use of the pictures. The license text was not read again for this project.

## Remaining
| Work | Number | Waits for |
|---|---:|---|
| Fitted paintings: boys and girls, hats, crowns, wings, capes | 36 | Kyle's yes to the pilot |
| Wide backgrounds, 1536 × 1024 | 12 optional and 5 seasonal | Time |
| Repaints of the weakest items | 5 | Being made |
| Seasonal pictures | 30 | Being made next. They stay hidden |
| Items marked "improve later" | 31 | Time |

Queue: [../art-production/QUEUE.md](../art-production/QUEUE.md).

## Tests
| Check | Result |
|---|---|
| Importer, queue, compatibility, boards, collections | 34 of 34 pass |
| TypeScript | No errors |
| Lint | No new findings |
| Whole test suite with the built-in test database | 734 tests: 651 pass, 0 fail, 75 skipped (most need a real PostgreSQL server; nothing in the database changed), 8 to-do |
| Production build | Passes |
