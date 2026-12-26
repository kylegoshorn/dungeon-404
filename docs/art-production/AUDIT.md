# Review of all 177 collectibles
<!-- Written by scripts/premium/art-audit.py. Change the judgements there and run it again. -->

Every painting was looked at beside its neighbours and measured. **Nothing in the game was changed.** Item ids, prices, rarity, ownership and loot chances are untouched. Each proposal needs Kyle's yes.

| Result | Number | Meaning |
|---|---|---|
| Keep | 87 | Good as it is |
| Move closer | 17 | Good painting, too small in its picture. A ready proposal exists |
| Improve first | 12 | Weakest for its rarity. A repaint proposal exists or is described |
| Improve later | 31 | Good enough today. Worth a repaint when there is time |
| Text only | 30 | Titles have no picture on purpose |

## What the numbers say
| Rarity | Pictures | Surface detail (average) | Fills the picture (average) |
|---|---|---|---|
| common | 30 | 12.9 | 89 % |
| uncommon | 31 | 14.3 | 91 % |
| rare | 25 | 15.3 | 89 % |
| epic | 18 | 15.9 | 85 % |
| legendary | 11 | 15.2 | 92 % |
| mythic | 5 | 12.5 | 91 % |

1. **Rarity does not show in the craft.** Surface detail hardly rises from common to mythic, so today the colored border does all the work. This is the most valuable thing to improve.
2. **Two styles are mixed.** 12 of 100 items were painted at 768 px in the warm and purple light of the characters. The other 88 are 384 px with flatter light, and 41 items have a dark drawn edge all around. New paintings should follow the characters.
3. **Some good paintings are too small.** 17 pictures leave a wide empty border and look less important than they are.

## Rarity through craft
| Rarity | What a painting has to show |
|---|---|
| common | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |
| uncommon | One crafted detail: a brass fitting, a carved edge or a second material. |
| rare | Two worked materials and one small set stone or engraving. A clear, recognizable outline. |
| epic | Rich material, layered shape and a light source inside the object itself. |
| legendary | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| mythic | A shape nothing else in the game has, precious or impossible material, and light that falls on the object from within. |

## Improve first
| Item | ID | Rarity | Why, and the idea | Craft |
|---|---|---|---|---|
| Top Hat of Corporate Formality | `item-top-hat-of-corporate-formality` | uncommon | Large even black areas. Silk nap, a satin band and an engraved buckle. | One crafted detail: a brass fitting, a carved edge or a second material. |
| The Original Thinking Cap | `item-the-thinking-cap` | mythic | Mythic, but a pink party-shop hat with a light bulb. The most valuable hat should look like one: midnight velvet, brass clockwork, a living bulb. | A shape nothing else in the game has, precious or impossible material, and light that falls on the object from within. |
| Official Department of Redundancy Badge | `item-official-redundancy-badge` | uncommon | Flat red square. Enamel over stamped metal, worn corners, two raised stars. | One crafted detail: a brass fitting, a carved edge or a second material. |
| Cape of the Overachiever | `item-cape-of-the-overachiever` | epic | Epic, but one flat yellow surface. Heavy gold brocade, embroidered border, sculpted shoulder clasps. | Rich material, layered shape and a light source inside the object itself. |
| Bow Tie of the Executive Suite | `item-bowtie-of-the-executive` | legendary | Legendary, but reads as a plain bow tie with one stone. Velvet with raised gold filigree and a sculpted gold knot. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| Scarf of Infinite Length | `item-scarf-of-infinite-length` | legendary | Legendary, but the same knitted scarf as the uncommon one in purple. It should visibly have no end: a loop of star-lit yarn. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| Gavel of the Conditional Committee | `item-gavel-of-the-committee` | epic | Epic, but an ordinary wooden gavel. Dark carved wood, a banded gold head, engraved seal. | Rich material, layered shape and a light source inside the object itself. |
| Pocket Rocket of Rapid Progress | `item-rocket-of-rapid-progress` | legendary | Legendary, but a toy rocket. Polished enamel, brass ribs, a jewel porthole, a sculpted flame. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| Laptop of Zero Pending Updates | `item-laptop-of-zero-updates` | legendary | Legendary, but less impressive than the uncommon Chromebook. Ivory and gold case, engraved lid, a calm green light. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| Coffee Mug of Absolutely No Coffee | `item-coffee-mug-of-absolutely-no-coffee` | uncommon | The flattest painting of all (surface detail 2.8). Glazed stoneware with drips, a chip and a used spoon ring. | One crafted detail: a brass fitting, a carved edge or a second material. |
| Gold Star of Excellent Work | `item-star-of-gold-sticker` | uncommon | A single flat gold shape. Embossed foil with a peeling corner and tiny scratches. | One crafted detail: a brass fitting, a carved edge or a second material. |
| Flag of Floor Nine | `item-flag-of-floor-nine` | epic | Epic, but an empty purple cloth. Heavy fringe, embroidered crest, a forged spear tip. | Rich material, layered shape and a light source inside the object itself. |

## Move closer
| Item | ID | Rarity | Why |
|---|---|---|---|
| Helmet of Selective Hearing | `item-helmet-of-selective-hearing` | uncommon | Good painting, but it fills only 69 % of its picture. The same painting, moved closer. |
| Traffic Cone of Authority | `item-traffic-cone-of-authority` | common | Good painting, but it fills only 75 % of its picture. The same painting, moved closer. |
| Propeller Cap of Mild Lift | `item-propeller-cap-of-lift` | common | Good painting, but it fills only 65 % of its picture. The same painting, moved closer. |
| Wizard Hat of Questionable Origin | `item-wizard-hat-of-questionable-origin` | rare | Good painting, but it fills only 70 % of its picture. The same painting, moved closer. |
| Backpack of Questionable Organization | `item-backpack-of-questionable-organization` | uncommon | Good painting, but it fills only 74 % of its picture. The same painting, moved closer. |
| Bow Tie of Presentation Day | `item-bow-tie-of-presentation-day` | common | Good painting, but it fills only 72 % of its picture. The same painting, moved closer. |
| Pendant of the Proper Semicolon | `item-necklace-of-the-semicolon` | epic | Good painting, but it fills only 79 % of its picture. The same painting, moved closer. |
| Duct Tape of Questionable Engineering | `item-duct-tape-of-questionable-engineering` | common | Good painting, but it fills only 58 % of its picture. The same painting, moved closer. |
| Calculator of Emotional Support | `item-calculator-of-emotional-support` | uncommon | Good painting, but it fills only 73 % of its picture. The same painting, moved closer. |
| Floppy Disk of Ancient Saves | `item-floppy-disk-of-ancient-saves` | rare | Good painting, but it fills only 70 % of its picture. The same painting, moved closer. |
| Rubber Duck of Infinite Wisdom | `item-rubber-duck-of-infinite-wisdom` | epic | Good painting, but it fills only 61 % of its picture. The same painting, moved closer. |
| Sir Sleeps-a-Lot | `comp-sir-sleeps-a-lot` | epic | Good painting, but it fills only 60 % of its picture. The same painting, moved closer. |
| Gerald, the Emotionally Stable Capybara | `comp-emotionally-stable-capybara` | rare | Good painting, but it fills only 67 % of its picture. The same painting, moved closer. |
| Quackmire the Wise | `comp-wizard-duck` | epic | Good painting, but it fills only 73 % of its picture. The same painting, moved closer. |
| Unit 0.9 (Needs Updating) | `comp-outdated-robot` | common | Good painting, but it fills only 79 % of its picture. The same painting, moved closer. |
| Slimothy | `comp-cool-slime` | common | Good painting, but it fills only 48 % of its picture. The same painting, moved closer. |
| Zorp | `comp-tiny-ufo` | epic | Good painting, but it fills only 56 % of its picture. The same painting, moved closer. |

## Portraits and auras
Not collectibles, but found in the same check.
- **Two portraits** (Frogfolk, girl, Lizardfolk, girl): A grey haze behind the head ends in a hard line on dark backgrounds. The same portrait without the haze; the character is untouched.
- **Five auras**: the heaviest stage pictures. Saved again at normal quality they weigh about half, without a visible difference.

## Improve later
| Item | ID | Rarity | Why, and the idea | Craft |
|---|---|---|---|---|
| The Golden Lanyard | `item-the-golden-lanyard` | mythic | Mythic, but the same shape as the common lanyard in gold. Woven gold thread and a sculpted seal instead of a blank card. | A shape nothing else in the game has, precious or impossible material, and light that falls on the object from within. |
| The Sacred Chicken Nugget | `item-the-sacred-chicken-nugget` | mythic | Mythic joke that works; the cushion could be richer velvet. | A shape nothing else in the game has, precious or impossible material, and light that falls on the object from within. |
| Propeller Crown of Ascension | `item-propeller-crown-of-ascension` | legendary | Legendary: strong idea, thin propeller. Heavier brass gearing. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| Legendary Pencil of Finding | `item-legendary-pencil-of-finding` | legendary | Legendary: strong idea, simple body. Deeper carving and a gem at the ferrule. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| Toaster of Prophecy | `item-toaster-of-prophecy` | legendary | Legendary that looks like a normal toaster with a pattern. Engraved bronze plates and an oracle light. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| His Royal Starchness | `comp-his-royal-starchness` | legendary | Legendary companion with a simple face and a flat body. Real potato skin, richer fur and gold. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| Executive Mahogany | `frame-executive-mahogany` | legendary | Legendary, but plain wood. Deep carving, inlay, sculpted corner brackets. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| Dungeon Blueprint | `bg-blueprint` | legendary | Legendary, but the emptiest background. A drafting hall where the lines rise off the paper. | Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light. |
| Gauntlets of Gentle Typing | `item-gauntlets-of-gentle-typing` | epic | Epic, but mostly plain brown leather. Metal knuckle plates like small keys, without letters. | Rich material, layered shape and a light source inside the object itself. |
| Game Show Lights | `frame-game-show-lights` | epic | Epic with one flat red border. Enamel, brass sockets and real bulbs. | Rich material, layered shape and a light source inside the object itself. |
| Monocle of Sudden Sophistication | `item-monocle-of-sudden-sophistication` | rare | The glass is an empty grey disc. A real reflection. | Two worked materials and one small set stone or engraving. A clear, recognizable outline. |
| Spoon of Unnecessary Power | `item-spoon-of-unnecessary-power` | rare | Good stone, plain bowl. Engraved bowl and a stronger blue light. | Two worked materials and one small set stone or engraving. A clear, recognizable outline. |
| USB Cable of Incorrect Orientation | `item-usb-cable-of-incorrect-orientation` | rare | Thin at small size. A thicker braid and a brass plug. | Two worked materials and one small set stone or engraving. A clear, recognizable outline. |
| The Suspiciously Intelligent Toaster | `comp-suspicious-toaster` | rare | Drawn with an outline; brushed metal would match. | Two worked materials and one small set stone or engraving. A clear, recognizable outline. |
| Margaret, Goose of Business | `comp-briefcase-goose` | rare | Drawn with an outline; feather detail would match. | Two worked materials and one small set stone or engraving. A clear, recognizable outline. |
| Nugget Jr. | `comp-nugget-buddy` | rare | Drawn with an outline; softer light would match the painted companions. | Two worked materials and one small set stone or engraving. A clear, recognizable outline. |
| The Buffering Caterpillar | `comp-buffering-caterpillar` | rare | Drawn with an outline; softer light would match. | Two worked materials and one small set stone or engraving. A clear, recognizable outline. |
| Chef Hat of Flavor Text | `item-chef-hat-of-flavor-text` | uncommon | Smooth white folds. Linen weave, a stitched band and flour marks. | One crafted detail: a brass fitting, a carved edge or a second material. |
| Paperclip of Infinite Uses | `item-paperclip-of-infinite-uses` | uncommon | Thin at small size. A heavier forged wire. | One crafted detail: a brass fitting, a carved edge or a second material. |
| Envelope of Good News | `item-envelope-of-good-news` | uncommon | Flat paper and simple rays. Laid paper, a deep wax seal, light from inside the flap. | One crafted detail: a brass fitting, a carved edge or a second material. |
| Keys | `comp-floating-keyboard` | uncommon | Drawn with an outline and thin wings. | One crafted detail: a brass fitting, a carved edge or a second material. |
| Circuit Trace | `frame-circuit-trace` | uncommon | Thin and dark at small size. Raised copper traces. | One crafted detail: a brass fitting, a carved edge or a second material. |
| Party Hat of Scheduled Fun | `item-party-hat-of-scheduled-fun` | common | Flat paper cone. Printed foil and a frayed pom-pom. | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |
| Lanyard of Visitor Access | `item-lanyard-of-visitor-access` | common | Large blank white card. A worn pass with a stamped hologram, no readable text. | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |
| Clipboard of Perceived Authority | `item-clipboard-of-perceived-authority` | common | Large empty page. Leather board and a forged clip. | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |
| Phone of Unanswered Calls | `item-phone-of-unanswered-calls` | common | Even red surface. Aged bakelite and brass rings. | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |
| Rubber Band of Elastic Deadlines | `item-rubber-band-of-elastic-deadlines` | common | One flat red loop. Stretched rubber with stress marks. | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |
| Trophy of Adequate Performance | `item-trophy-of-adequate-performance` | common | Good shape, even grey. Tarnish and a dented cup. | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |
| Banana for Scale | `item-banana-for-scale` | common | Very smooth. Freckles and a small brass measuring tag. | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |
| Box With a Plan | `comp-ambitious-box` | common | Drawn with an outline; cardboard texture would match. | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |
| Dwayne the Pet Rock | `comp-pet-rock` | common | Drawn with an outline; stone texture is already good. | Honest everyday material with real wear: scuffs, stitching, dents. No glow. |

## Keep
| Item | ID | Rarity | Detail | Fills | Size | KB |
|---|---|---|---|---|---|---|
| Crown of Temporary Royalty | `item-crown-of-temporary-royalty` | epic | 20.4 | 94 % | 384 x 384 | 30.7 |
| Beanie of Cozy Focus | `item-beanie-of-cozy-focus` | common | 11.4 | 94 % | 384 x 384 | 26.3 |
| Backwards Cap of Confidence | `item-backwards-cap-of-confidence` | common | 7.3 | 95 % | 384 x 384 | 16.1 |
| Goggles of Overprotection | `item-goggles-of-overprotection` | uncommon | 17.5 | 94 % | 384 x 384 | 21.8 |
| Hard Hat of Ongoing Construction | `item-hard-hat-of-ongoing-construction` | common | 11.2 | 94 % | 384 x 384 | 22.6 |
| Noise-Canceling Headphones of Focus | `item-headphones-of-focus` | rare | 15.5 | 87 % | 384 x 384 | 31.3 |
| Tiara of Tech Support | `item-tiara-of-tech-support` | rare | 30.1 | 88 % | 384 x 384 | 61.4 |
| Antenna Headband of Reception | `item-antenna-headband-of-signal` | uncommon | 10.2 | 89 % | 384 x 384 | 43.7 |
| Viking Helmet of Indoor Voice | `item-viking-helmet-of-indoor-voice` | rare | 14.2 | 94 % | 384 x 384 | 21.0 |
| Halo of Turned-In Homework | `item-halo-of-turned-in-homework` | epic | 12.6 | 86 % | 384 x 384 | 42.3 |
| Astronaut Helmet of Deep Space | `item-astronaut-helmet-of-deep-space` | epic | 16.8 | 94 % | 384 x 384 | 27.9 |
| Pirate Hat of Fully Legal Sailing | `item-pirate-hat-of-legal-sailing` | rare | 9.3 | 94 % | 384 x 384 | 16.6 |
| Helmet of Unstoppable Enthusiasm | `item-flaming-helmet-of-enthusiasm` | legendary | 16.7 | 94 % | 384 x 384 | 27.8 |
| Socks of Mild Inconvenience | `item-socks-of-mild-inconvenience` | common | 12.7 | 95 % | 384 x 384 | 32.6 |
| Scarf of Dramatic Wind | `item-scarf-of-dramatic-wind` | uncommon | 13.1 | 95 % | 384 x 384 | 29.8 |
| Cape of Unnecessary Flourish | `item-cape-of-unnecessary-flourish` | rare | 14.3 | 84 % | 768 x 768 | 64.4 |
| Medal of Participation Plus | `item-medal-of-participation-plus` | common | 17.0 | 94 % | 384 x 384 | 20.7 |
| Amulet of Semi-Protection | `item-amulet-of-semi-protection` | rare | 24.7 | 93 % | 384 x 384 | 24.7 |
| Wristwatch of Almost On Time | `item-wristwatch-of-almost-on-time` | common | 18.9 | 94 % | 384 x 384 | 26.0 |
| Glasses of Reading the Manual | `item-glasses-of-reading-the-manual` | uncommon | 12.5 | 94 % | 384 x 384 | 24.4 |
| Fanny Pack of Total Preparedness | `item-fanny-pack-of-preparedness` | uncommon | 16.5 | 94 % | 384 x 384 | 28.0 |
| Friendship Bracelet of Teamwork | `item-friendship-bracelet-of-teamwork` | common | 20.4 | 94 % | 384 x 384 | 34.7 |
| Sunglasses of Being Unbothered | `item-sunglasses-of-being-unbothered` | rare | 10.7 | 94 % | 384 x 384 | 13.1 |
| Pocket Protector of the Ancients | `item-pocket-protector-of-the-ancients` | uncommon | 13.5 | 94 % | 384 x 384 | 18.8 |
| Badge of Hall Pass Mastery | `item-badge-of-hall-pass-mastery` | rare | 16.2 | 94 % | 384 x 384 | 25.4 |
| Employee of the Minute Pin | `item-employee-of-the-minute-pin` | uncommon | 24.3 | 95 % | 384 x 384 | 34.7 |
| Chromebook of Eternal Loading | `item-chromebook-of-eternal-loading` | uncommon | 11.4 | 94 % | 384 x 384 | 18.7 |
| Keyboard of Unreasonable Confidence | `item-keyboard-of-unreasonable-confidence` | rare | 21.8 | 94 % | 384 x 384 | 21.4 |
| Stapler of Binding Agreements | `item-stapler-of-binding-agreements` | common | 14.8 | 94 % | 384 x 384 | 21.1 |
| Mop of Cosmic Cleanliness | `item-mop-of-cosmic-cleanliness` | uncommon | 15.6 | 94 % | 384 x 384 | 19.4 |
| Magnifying Glass of Obvious Clues | `item-magnifying-glass-of-obvious-clues` | common | 21.6 | 94 % | 384 x 384 | 34.5 |
| Flask of Mystery Juice | `item-flask-of-mystery-juice` | uncommon | 11.7 | 94 % | 384 x 384 | 16.8 |
| Spatula of Breakfast Justice | `item-spatula-of-breakfast-justice` | common | 16.0 | 94 % | 384 x 384 | 20.4 |
| Wand of Minor Inconvenience | `item-wand-of-minor-inconvenience` | uncommon | 15.1 | 91 % | 384 x 384 | 43.7 |
| Broom of Quick Cleanup | `item-broom-of-quick-cleanup` | common | 17.4 | 94 % | 384 x 384 | 22.7 |
| Remote of Universal Pause | `item-remote-of-universal-pause` | epic | 16.2 | 94 % | 384 x 384 | 24.8 |
| Megaphone of Indoor Announcements | `item-megaphone-of-indoor-announcements` | uncommon | 11.3 | 95 % | 384 x 384 | 23.1 |
| Battery Pack of the Last 1% | `item-battery-pack-of-last-percent` | rare | 13.4 | 94 % | 384 x 384 | 24.3 |
| Sword of Refactoring | `item-sword-of-refactoring` | epic | 15.9 | 94 % | 384 x 384 | 39.0 |
| Chip of Overclocked Thinking | `item-chip-of-overclocked-thinking` | rare | 20.3 | 92 % | 384 x 384 | 68.7 |
| Magnifier of the Final Bug | `item-magnifier-of-the-final-bug` | epic | 24.7 | 92 % | 384 x 384 | 36.7 |
| The Universal Adapter | `item-the-universal-adapter` | mythic | 19.8 | 94 % | 384 x 384 | 35.7 |
| The Missing Semicolon | `item-the-missing-semicolon` | epic | 15.5 | 85 % | 384 x 384 | 35.6 |
| Certificate of Questionable Qualifications | `item-certificate-of-questionable-qualifications` | rare | 10.2 | 94 % | 384 x 384 | 21.5 |
| Orb of Mild Foresight | `item-orb-of-mild-foresight` | rare | 9.9 | 90 % | 384 x 384 | 41.9 |
| Gem of Uncommon Sense | `item-gem-of-uncommon-sense` | uncommon | 9.4 | 85 % | 384 x 384 | 53.3 |
| Dice of Predetermined Outcomes | `item-dice-of-predetermined-outcomes` | uncommon | 12.1 | 94 % | 384 x 384 | 22.3 |
| Cookie of the Break Room | `item-cookie-of-the-break-room` | common | 10.1 | 94 % | 384 x 384 | 29.7 |
| Copper Keycard Replica | `item-the-copper-keycard` | uncommon | 19.7 | 94 % | 384 x 384 | 26.3 |
| Cube of Compressed Files | `item-cube-of-compressed-files` | rare | 12.4 | 86 % | 384 x 384 | 48.0 |
| Houseplant of the Office | `item-houseplant-of-the-office` | common | 10.7 | 94 % | 384 x 384 | 29.8 |
| Lightning Bolt in a Bottle | `item-bolt-in-a-bottle` | epic | 14.2 | 95 % | 384 x 384 | 24.5 |
| Disc of the Ancient Installer | `item-disc-of-the-ancient-installer` | rare | 9.8 | 94 % | 384 x 384 | 32.3 |
| Friday Pizza Slice | `item-pizza-slice-of-friday` | uncommon | 14.5 | 95 % | 384 x 384 | 40.7 |
| Sandwich of the Long Meeting | `item-sandwich-of-the-long-meeting` | common | 13.4 | 94 % | 384 x 384 | 28.3 |
| Eye of the Hall Monitor | `item-eye-of-the-hall-monitor` | legendary | 22.5 | 93 % | 384 x 384 | 39.0 |
| Heart of the Dungeon | `item-heart-of-the-dungeon` | legendary | 13.0 | 94 % | 384 x 384 | 31.7 |
| The First Commit | `item-the-first-commit` | mythic | 13.3 | 90 % | 384 x 384 | 60.9 |
| Lil' Crusher | `comp-mini-monster-truck` | uncommon | 17.5 | 94 % | 448 x 448 | 36.5 |
| Bandit, CPA | `comp-raccoon-accountant` | uncommon | 16.4 | 94 % | 448 x 448 | 34.5 |
| Bartholomew the Dramatic | `comp-dramatic-goldfish` | uncommon | 13.8 | 94 % | 448 x 448 | 34.1 |
| The Portal to Nowhere | `comp-portal-to-nowhere` | epic | 13.4 | 94 % | 448 x 448 | 33.5 |
| Fernando | `comp-houseplant-of-wisdom` | common | 13.4 | 94 % | 448 x 448 | 40.5 |
| Foreman Pidge | `comp-hardhat-pigeon` | uncommon | 13.5 | 94 % | 448 x 448 | 26.0 |
| Standard Issue | `frame-standard-issue` | common | drawn |  |  |  |
| Hazard Tape | `frame-hazard-tape` | common | 16.2 | 94 % | 512 x 512 | 30.8 |
| Chrome Bolts | `frame-chrome-bolts` | uncommon | 14.9 | 94 % | 512 x 512 | 20.6 |
| Slime Drip | `frame-slime-drip` | uncommon | 11.6 | 98 % | 512 x 512 | 44.6 |
| Pixel Border | `frame-pixel-border` | common | 13.5 | 94 % | 512 x 512 | 23.6 |
| Neon Portal | `frame-neon-portal` | rare | 14.1 | 100 % | 512 x 512 | 130.5 |
| Cardboard Certified | `frame-cardboard-certified` | rare | 11.4 | 100 % | 512 x 512 | 47.1 |
| Bureaucratic Stamps | `frame-bureaucratic-stamps` | rare | 8.7 | 94 % | 512 x 512 | 38.2 |
| Loading Bar | `frame-loading-bar` | rare | 23.2 | 94 % | 512 x 512 | 20.6 |
| Starfield | `frame-starfield` | epic | 11.3 | 94 % | 512 x 512 | 29.8 |
| Gold Filigree | `frame-gold-filigree` | legendary | 29.4 | 96 % | 512 x 512 | 51.0 |
| Mythic Prism | `frame-mythic-prism` | mythic | 15.7 | 94 % | 512 x 512 | 47.3 |
| The Holding Cell | `bg-holding-cell` | common | 9.5 | 100 % | 512 x 512 | 33.1 |
| Server Room | `bg-server-room` | common | 10.2 | 100 % | 512 x 512 | 33.8 |
| Portal Chamber | `bg-portal-chamber` | uncommon | 8.6 | 100 % | 512 x 512 | 28.2 |
| Hazard Zone | `bg-hazard-zone` | uncommon | 11.3 | 100 % | 512 x 512 | 41.8 |
| Cafeteria of Doom | `bg-cafeteria-of-doom` | uncommon | 9.9 | 100 % | 512 x 512 | 34.0 |
| Loading Screen | `bg-loading-screen` | rare | 7.3 | 100 % | 512 x 512 | 24.0 |
| Deep Space | `bg-deep-space` | rare | 10.1 | 100 % | 512 x 512 | 32.0 |
| Corporate Office | `bg-corporate-office` | rare | 6.9 | 100 % | 512 x 512 | 20.5 |
| Slime Pit | `bg-slime-pit` | epic | 9.1 | 100 % | 512 x 512 | 29.4 |
| Forbidden Library | `bg-forbidden-library` | epic | 11.2 | 100 % | 512 x 512 | 38.9 |
| Game Show Stage | `bg-game-show-stage` | legendary | 11.5 | 100 % | 512 x 512 | 31.1 |

## Titles
The Unproven, Freshly Spawned, Tutorial Survivor, Hall Pass Holder, Professional Crawler, Debugger in Training, Friend of the Duck, Snack Diplomat, Keeper of the Semicolon, Wi-Fi Whisperer, Certified Problem Solver, Loot Goblin (Affectionate), Floor Champion, The Unbothered, Lord of the Loading Bar, Dungeon Celebrity, Corporate Mystery, Unexpected Protagonist, Slayer of the Infinite Loop, Executive of Vibes, Legend of Floor Nine, Mythbuster of Bugs, The Chosen Crawler, Sovereign of the Sacred Nugget, Employee of the Minute, Probably Qualified, Very Busy Crawler, Season Survivor, Keyboard Warrior (Polite), Collector of Curiosities.
