# Image prompts

These are the exact prompts behind the artwork in this branch, so any picture can be made again or replaced.

**How they were made:** an AI image service, "auto" model, 2K PNG, on the free plan. Sheets were cut and compressed by `scripts/premium/slice.py`. The prompts name no school, person or product.

**To replace one picture:** paint it on a transparent square, save it as `public/art/crawl/<id>.webp` (512 or 384 px, under 200 KB), run `python3 scripts/premium/thumbs.py` and `python3 scripts/premium/manifest.py`, then `npm test`. Keep the id: it is how a student's inventory finds the picture.

## hats.png

Grid 5 × 4. Files, in reading order: `item-top-hat-of-corporate-formality`, `item-crown-of-temporary-royalty`, `item-beanie-of-cozy-focus`, `item-backwards-cap-of-confidence`, `item-goggles-of-overprotection`, `item-hard-hat-of-ongoing-construction`, `item-headphones-of-focus`, `item-tiara-of-tech-support`, `item-chef-hat-of-flavor-text`, `item-antenna-headband-of-signal`, `item-viking-helmet-of-indoor-voice`, `item-party-hat-of-scheduled-fun`, `item-halo-of-turned-in-homework`, `item-astronaut-helmet-of-deep-space`, `item-pirate-hat-of-legal-sailing`, `item-flaming-helmet-of-enthusiasm`, `item-propeller-crown-of-ascension`, `item-the-thinking-cap`, `item-cape-of-the-overachiever`, `item-scarf-of-infinite-length`.

```text
Game asset sprite sheet, fully transparent background, exactly 20 separate objects in a strict grid of 5 columns by 4 rows, equal cells, one object centered per cell, wide empty gap between all objects, nothing touching or overlapping, nothing cut off. Style: premium painterly 3D fantasy game icons, stylized hand-painted materials, strong silhouette, magical technology details, warm amber key light from the left and violet rim light from the right, worn metal and stitched fabric. Every hat is empty with no head or face inside, seen straight from the front at eye level as if worn, level, its lower opening at the bottom center. No text, no letters, no numbers, no grid lines, no shadows on the ground.
Row 1: 1 black velvet top hat with violet band and gold buckle; 2 tall golden royal crown with amber gems; 3 cozy red knitted beanie with pompom; 4 teal baseball cap worn backwards; 5 amber safety goggles on a leather strap.
Row 2: 6 yellow construction hard hat with a small lamp; 7 large purple glowing over-ear headphones with headband; 8 silver tiara with blue crystals and tiny cables; 9 puffy white chef hat; 10 green headband with two springy antennas with glowing tips.
Row 3: 11 bronze viking helmet with two curved horns; 12 pink striped cone party hat with fluffy top; 13 floating golden glowing halo ring; 14 white astronaut helmet with golden visor; 15 black pirate tricorn hat with gold trim and a plain feather.
Row 4: 16 red winged knight helmet with stylized orange flame crest; 17 golden crown with a brass propeller on top; 18 pink and violet pointed wizard thinking cap with a glowing light bulb on its tip; 19 heroic golden yellow cape spread open, seen from the front, gold clasp at the top; 20 extremely long coiled violet knitted scarf.
```

## accessories.png

Grid 5 × 4. Files, in reading order: `item-socks-of-mild-inconvenience`, `item-scarf-of-dramatic-wind`, `item-medal-of-participation-plus`, `item-amulet-of-semi-protection`, `item-wristwatch-of-almost-on-time`, `item-lanyard-of-visitor-access`, `item-glasses-of-reading-the-manual`, `item-fanny-pack-of-preparedness`, `item-friendship-bracelet-of-teamwork`, `item-monocle-of-sudden-sophistication`, `item-sunglasses-of-being-unbothered`, `item-pocket-protector-of-the-ancients`, `item-badge-of-hall-pass-mastery`, `item-gauntlets-of-gentle-typing`, `item-employee-of-the-minute-pin`, `item-bowtie-of-the-executive`, `item-the-golden-lanyard`, `item-official-redundancy-badge`, `season-wings-cable-loom`, `season-wings-ember`.

```text
Game asset sprite sheet, fully transparent background, exactly 20 separate objects in a strict grid of 5 columns by 4 rows, equal cells, one object centered per cell, wide empty gap between all objects, nothing touching or overlapping, nothing cut off. Style: premium painterly 3D fantasy game icons, stylized hand-painted materials, strong silhouette, magical technology details, warm amber key light from the left and violet rim light from the right. Wearable objects are empty, seen straight from the front, level and symmetrical. No people, no text, no letters, no numbers, no grid lines, no ground shadows.
Row 1: 1 pair of striped colorful wool socks; 2 teal knitted scarf wrapped as a loop with both ends blowing dramatically to the right; 3 bronze medal on a blue ribbon; 4 round protective amulet with a green stone on a short chain; 5 brass wristwatch with violet strap.
Row 2: 6 blue neck lanyard loop with a blank white card; 7 round black-rimmed reading glasses, front view; 8 orange waist pack; 9 braided friendship bracelet in rainbow threads; 10 single golden monocle with a thin chain.
Row 3: 11 cool black sunglasses with violet mirrored lenses, front view; 12 white pocket protector holding colored pens; 13 shiny shield-shaped green badge with a star; 14 pair of armored leather gauntlets with glowing key caps on the knuckles; 15 small round gold lapel pin with a clock face without numbers.
Row 4: 16 luxurious black and gold bow tie with a ruby in the center, front view; 17 radiant golden neck lanyard loop with a blank golden glowing card; 18 square red badge with two identical stars; 19 symmetrical pair of open mechanical wings woven from copper and teal cables with small lights, front view; 20 symmetrical pair of open dragon wings of dark metal with molten orange edges, front view.
```

## tools.png

Grid 5 × 5. Files, in reading order: `item-chromebook-of-eternal-loading`, `item-spoon-of-unnecessary-power`, `item-legendary-pencil-of-finding`, `item-keyboard-of-unreasonable-confidence`, `item-usb-cable-of-incorrect-orientation`, `item-stapler-of-binding-agreements`, `item-mop-of-cosmic-cleanliness`, `item-magnifying-glass-of-obvious-clues`, `item-flask-of-mystery-juice`, `item-spatula-of-breakfast-justice`, `item-clipboard-of-perceived-authority`, `item-wand-of-minor-inconvenience`, `item-broom-of-quick-cleanup`, `item-remote-of-universal-pause`, `item-megaphone-of-indoor-announcements`, `item-phone-of-unanswered-calls`, `item-battery-pack-of-last-percent`, `item-paperclip-of-infinite-uses`, `item-rubber-band-of-elastic-deadlines`, `item-sword-of-refactoring`, `item-gavel-of-the-committee`, `item-chip-of-overclocked-thinking`, `item-envelope-of-good-news`, `item-rocket-of-rapid-progress`, `item-laptop-of-zero-updates`.

```text
Game asset sprite sheet, fully transparent background, exactly 25 separate objects in a strict grid of 5 columns by 5 rows, equal cells, one object centered per cell, wide empty gap between all objects, nothing touching or overlapping, nothing cut off. Style: premium painterly 3D fantasy game icons, stylized hand-painted materials, strong silhouette, magical technology details, warm amber key light from the left and violet rim light from the right. No people, no hands, no text, no letters, no numbers, no grid lines, no ground shadows.
Row 1: 1 small laptop with a glowing circular loading ring on screen; 2 ornate silver soup spoon with a glowing blue gem; 3 legendary golden pencil with glowing tip and rune bands; 4 chunky mechanical keyboard with glowing violet keys; 5 coiled usb cable with a glowing teal plug.
Row 2: 6 sturdy red stapler with brass trim; 7 mop with starry galaxy-colored strands; 8 magnifying glass with brass rim; 9 round glass flask with swirling pink juice; 10 kitchen spatula with a heroic hilt.
Row 3: 11 wooden clipboard with blank paper; 12 crooked wooden wand with a violet spark; 13 straw broom with green ribbon; 14 futuristic remote control with one large pause-shaped glowing button; 15 orange megaphone.
Row 4: 16 retro telephone handset with coiled cord; 17 battery pack almost empty with one small red light; 18 giant silver paperclip with blue shimmer; 19 stretched red rubber band loop; 20 upright blunt fantasy practice sword with circuit lines glowing cyan on the blade.
Row 5: 21 wooden judge gavel with gold bands; 22 glowing green computer chip; 23 cream envelope with a gold star seal and light coming out; 24 small red toy rocket with friendly flames; 25 sleek white and gold laptop with a radiant green check mark on screen.
```

## artifacts.png

Grid 5 × 5. Files, in reading order: `item-magnifier-of-the-final-bug`, `item-the-universal-adapter`, `item-the-sacred-chicken-nugget`, `item-the-missing-semicolon`, `-`, `item-certificate-of-questionable-qualifications`, `item-orb-of-mild-foresight`, `item-gem-of-uncommon-sense`, `item-trophy-of-adequate-performance`, `item-dice-of-predetermined-outcomes`, `item-cookie-of-the-break-room`, `item-banana-for-scale`, `item-the-copper-keycard`, `item-cube-of-compressed-files`, `item-star-of-gold-sticker`, `item-houseplant-of-the-office`, `item-bolt-in-a-bottle`, `item-disc-of-the-ancient-installer`, `item-pizza-slice-of-friday`, `item-sandwich-of-the-long-meeting`, `item-toaster-of-prophecy`, `item-eye-of-the-hall-monitor`, `item-heart-of-the-dungeon`, `item-flag-of-floor-nine`, `item-the-first-commit`.

```text
Game asset sprite sheet, fully transparent background, exactly 25 separate objects in a strict grid of 5 columns by 5 rows, equal cells, one object centered per cell, wide empty gap between all objects, nothing touching or overlapping, nothing cut off. Style: premium painterly 3D fantasy game icons, stylized hand-painted materials, strong silhouette, magical technology details, warm amber key light from the left and violet rim light from the right. No people, no text, no letters, no numbers, no grid lines, no ground shadows.
Row 1: 1 ornate detective magnifier with a tiny glowing cartoon beetle inside the lens; 2 mythical universal adapter plug of gold with many different connectors and a prism core; 3 sacred golden chicken nugget floating in a halo of light on a small velvet cushion; 4 large glowing violet semicolon-shaped crystal made of a round gem above a curved comma gem; 5 empty ceramic coffee mug, teal glaze.
Row 2: 6 rolled certificate scroll with a red wax seal and ribbon; 7 crystal ball on a brass stand with violet mist; 8 faceted emerald gem; 9 modest silver trophy cup; 10 pair of purple dice with gold pips.
Row 3: 11 chocolate chip cookie; 12 ripe banana; 13 copper keycard with a glowing circuit key symbol; 14 translucent cube with tiny compressed folders inside; 15 shiny gold star sticker with a smooth face.
Row 4: 16 friendly office houseplant in a terracotta pot; 17 glass bottle with a lightning bolt trapped inside; 18 iridescent installer disc with rainbow shine; 19 slice of pepperoni pizza; 20 tall layered sandwich with a toothpick.
Row 5: 21 mystical chrome toaster with glowing runes and golden light from its slots; 22 enchanted golden amulet shaped like a watchful friendly eye with a blue iris; 23 large faceted heart crystal, red, in a mechanical brass cage; 24 purple triumphant flag on a golden pole; 25 ancient golden floppy disk with radiant light and orbiting particles.
```

## companions.png

Grid 5 × 4. Files, in reading order: `comp-his-royal-starchness`, `comp-mini-monster-truck`, `comp-suspicious-toaster`, `comp-briefcase-goose`, `comp-raccoon-accountant`, `comp-floating-keyboard`, `-`, `comp-dramatic-goldfish`, `comp-portal-to-nowhere`, `comp-ambitious-box`, `comp-houseplant-of-wisdom`, `comp-hardhat-pigeon`, `comp-buffering-caterpillar`, `comp-pet-rock`, `season-comp-rust-hound`, `season-comp-pixel-fox`, `season-comp-crystal-owl`, `season-comp-cinder-drake`, `season-comp-star-jelly`, `-`.

```text
Game asset sprite sheet, fully transparent background, exactly 20 separate cute companion characters in a strict grid of 5 columns by 4 rows, equal cells, one full-body character centered per cell, wide empty gap between all characters, nothing touching or overlapping, nothing cut off. Style: premium painterly 3D fantasy game characters, friendly expressive faces, stylized hand-painted materials, strong silhouette, warm amber key light from the left and violet rim light from the right, three-quarter view facing left, family-friendly. No text, no letters, no numbers, no grid lines, no ground shadows.
Row 1: 1 royal potato king with crown and red cape; 2 mini monster truck with friendly headlight eyes and huge wheels; 3 clever chrome toaster with suspicious eyes and little legs; 4 white goose in a business tie holding a briefcase; 5 raccoon accountant with visor and tiny calculator.
Row 2: 6 floating smiling keyboard with little wings; 7 small happy golden nugget creature with arms and legs; 8 dramatic orange goldfish in a round water bowl with one fin raised; 9 swirling violet stone portal ring with friendly glowing eyes; 10 determined cardboard box with eyes and rolled blueprint.
Row 3: 11 wise potted houseplant with a kind face and small spectacles; 12 pigeon wearing a yellow hard hat and safety vest; 13 green caterpillar whose body segments form a loading ring; 14 round gray pet rock with sunglasses and tiny smile; 15 mechanical brass dog with warm lamp eyes.
Row 4: 16 neon cyan and pink fox with a tail breaking into floating light cubes; 17 round owl carved from pale blue crystal; 18 tiny coal-black baby dragon with ember freckles; 19 cheerful floating jellyfish filled with stars; 20 small golden clockwork beetle with violet gems.
```

## frames.png

Grid 4 × 4. Files, in reading order: `frame-hazard-tape`, `frame-chrome-bolts`, `frame-circuit-trace`, `frame-slime-drip`, `frame-pixel-border`, `frame-neon-portal`, `frame-cardboard-certified`, `frame-bureaucratic-stamps`, `frame-loading-bar`, `frame-starfield`, `frame-game-show-lights`, `frame-gold-filigree`, `frame-executive-mahogany`, `frame-mythic-prism`, `season-frame-hexagon-shield`, `season-frame-anvil`.

```text
Game asset sprite sheet, fully transparent background, exactly 16 separate square portrait frames in a strict grid of 4 columns by 4 rows, equal cells, one frame centered per cell, all frames identical outer size, clear empty gap between frames. Every frame is a perfectly square border with rounded corners seen straight from the front, border thickness about one tenth of its width, and a completely EMPTY FULLY TRANSPARENT square opening in the middle, nothing inside the opening. Style: premium painterly 3D fantasy game interface frames, hand-painted materials, warm amber light from the left, violet rim light from the right. No text, no letters, no numbers, no grid lines, no shadows.
Row 1: 1 yellow and black hazard striped frame; 2 polished chrome frame with big bolts; 3 dark green circuit board frame with glowing traces; 4 dripping green slime frame.
Row 2: 5 chunky colorful pixel block frame; 6 swirling violet and cyan neon portal energy frame; 7 corrugated cardboard frame with packing tape; 8 cream paper frame with red wax stamps and ink stamp circles.
Row 3: 9 sleek dark frame with a glowing green segmented progress bar running around it; 10 deep blue night sky frame with gold stars; 11 red frame with rows of glowing round show light bulbs; 12 ornate gold filigree frame with scrolling leaves.
Row 4: 13 rich polished mahogany wood frame with brass corners; 14 mythic prismatic crystal frame with rainbow refractions; 15 icy frame of blue hexagon plates; 16 forged black iron frame with molten orange cracks.
```

## backgrounds.png

Grid 4 × 4. Files, in reading order: `bg-holding-cell`, `bg-server-room`, `bg-portal-chamber`, `bg-hazard-zone`, `bg-cafeteria-of-doom`, `bg-loading-screen`, `bg-deep-space`, `bg-corporate-office`, `bg-slime-pit`, `bg-forbidden-library`, `bg-game-show-stage`, `bg-blueprint`, `season-frozen-firewall`, `season-rise-of-the-forge`, `season-beyond-the-dungeon`, `season-neon-awakening`.

```text
Exactly 16 separate square scene paintings arranged in a strict grid of 4 columns by 4 rows, equal squares, each separated by a thin straight pure black gutter line. Each scene is an empty environment backdrop for a game character portrait: calm open floor in the center foreground, main details at the sides and top, medium-dark tones. Style: premium painterly 3D fantasy game environments, hand-painted, dramatic readable lighting, warm amber against violet and teal. No people, no creatures, no text, no letters, no numbers, no logos.
Row 1: 1 whimsical stone holding room with a barred moonlit window and lanterns; 2 glowing server room with racks and cables; 3 chamber with a large swirling violet portal; 4 industrial hazard area with yellow striped barriers and warning lamps.
Row 2: 5 spooky silly cafeteria with giant bubbling pots and lunch trays; 6 dreamlike void with a giant glowing circular loading ring over clouds; 7 deep space platform with planets and nebula; 8 grand corporate office at night with a huge desk and city window.
Row 3: 9 cavern with glowing green slime pools; 10 forbidden library with towering floating books and candles; 11 game show stage with colorful spotlights and curtains; 12 glowing blueprint world of blue paper with white technical line architecture.
Row 4: 13 crystal ice cavern with a towering wall of glowing blue hexagon shields; 14 volcanic forge with rivers of molten metal and giant anvils; 15 floating stone observatory among violet nebulae with a broken ring gate; 16 rain-washed neon city street at night with wordless cyan and magenta holograms.
```

## seasonal.png

Grid 5 × 5. Files, in reading order: `season-rackmount-helm`, `season-last-backup`, `season-maintenance-lantern`, `season-breaker-panel-frame`, `season-holo-visor`, `season-light-trail-wings`, `season-signal-prism`, `season-hologram-projector`, `season-tube-light-frame`, `season-icicle-crown`, `season-snowflake-mantle`, `season-heart-of-the-glacier`, `season-frost-scanner`, `season-dragonsmith-helm`, `season-first-gear`, `season-molten-mallet`, `season-halo-of-orbits`, `season-nebula-wings`, `season-pocket-singularity`, `season-astrolabe-key`, `season-constellation-frame`, `comp-nugget-buddy`, `item-coffee-mug-of-absolutely-no-coffee`, `-`, `-`.

```text
Game asset sprite sheet, fully transparent background, exactly 25 separate objects in a strict grid of 5 columns by 5 rows, equal cells, one object centered per cell, wide empty gap between all objects, nothing touching or overlapping, nothing cut off. Style: premium painterly 3D fantasy game icons, stylized hand-painted materials, strong silhouette, magical technology details, warm amber key light from the left and violet rim light from the right. Wearable objects are empty, seen straight from the front, level. Frames are perfectly square borders with an EMPTY FULLY TRANSPARENT middle. No people, no text, no letters, no numbers, no grid lines, no ground shadows.
Row 1: 1 rounded helmet built from a server chassis with a row of amber lights, open face; 2 glowing tape reel sealed in a brass case; 3 industrial lantern with a teal flame; 4 square frame of riveted steel with switches and warning lamps; 5 curved holographic visor on a slim black band.
Row 2: 6 symmetrical pair of open wings made of cyan and magenta light trails; 7 floating glass prism splitting light into streaks; 8 palm-sized projector showing a tiny rotating planet; 9 square frame of bent neon tubes in cyan and pink; 10 crown of clear ice points with a frosted silver band.
Row 3: 11 white fur-trimmed cape spread open with crystal snowflakes; 12 faceted ice gem with a blue light inside; 13 handheld scanner covered in frost with a blue screen; 14 open-faced dark steel helm with short dragon horns and glowing orange seams; 15 ancient golden gear floating in a ring of sparks.
Row 4: 16 smith hammer with a glowing orange head; 17 slim golden halo ring with three tiny planets circling it; 18 symmetrical pair of open wings of violet nebula cloud dotted with stars; 19 small dark sphere with a bright bent ring of light; 20 golden key whose handle is an astrolabe.
Row 5: 21 square frame of dark glass with linked gold stars; 22 small happy breaded crispy chicken nugget creature with arms, legs and a cute face; 23 completely empty teal ceramic mug tilted so the clean white empty inside is visible; 24 small brass star; 25 small violet crystal.
```

## chests.png

Grid 4 × 3. Files, in reading order: `chest-standard`, `chest-standard-open`, `chest-slightly-better`, `chest-slightly-better-open`, `chest-corporate-appreciation`, `chest-corporate-appreciation-open`, `chest-questionably-authorized`, `chest-questionably-authorized-open`, `chest-executive`, `chest-executive-open`, `chest-absolutely-unnecessary`, `chest-absolutely-unnecessary-open`.

```text
Game asset sprite sheet, fully transparent background, exactly 12 separate treasure containers in a strict grid of 4 columns by 3 rows, equal cells, one container centered per cell, wide empty gap between all objects, nothing touching or overlapping, nothing cut off. The containers come in 6 pairs side by side: first the CLOSED container, then the very same container with its lid OPEN and light glowing out, same size, same angle, same position in the cell. Style: premium painterly 3D fantasy game icons, stylized hand-painted materials, strong silhouette, magical technology details, warm amber key light from the left and violet rim light from the right, front three-quarter view. No people, no text, no letters, no numbers, no grid lines, no ground shadows.
Row 1: 1 simple gray metal office crate with a small lamp, closed; 2 the same gray crate open with soft white light; 3 sturdy green wooden crate with brass corners, closed; 4 the same green crate open with green light.
Row 2: 5 elegant blue gift-like coffer with silver bands and a ribbon, closed; 6 the same blue coffer open with blue light; 7 mysterious purple iron container with chains, warning stripes and a glowing keyhole, closed; 8 the same purple container open with violet light.
Row 3: 9 luxurious orange and black executive chest with gold trim and leather, closed; 10 the same executive chest open with golden light; 11 absurdly ornate legendary golden chest with wings, gems and prismatic crystals, closed; 12 the same legendary chest open with radiant rainbow light.
```

## effects.png

Grid 4 × 3. Files, in reading order: `platform-server-dais`, `platform-floating-rune-stone`, `platform-glacier-pedestal`, `platform-forge-anvil-stage`, `platform-legendary-stage`, `-`, `aura-data-stream`, `aura-ember-glow`, `aura-frost-field`, `aura-arcane-current`, `aura-legendary-radiance`, `-`.

```text
Game asset sprite sheet, fully transparent background, exactly 10 separate objects in a strict grid of 4 columns by 3 rows with cells 6 and 12 left empty, equal cells, one object centered per cell, wide empty gap between all objects, nothing touching or overlapping, nothing cut off. Style: premium painterly 3D fantasy game assets, hand-painted, magical technology, warm amber key light from the left and violet rim light from the right. No people, no characters, no text, no letters, no numbers, no grid lines, no ground shadows.
Cells 1 to 5 are round display platforms for a game character to stand on, wide and low, seen from slightly above, with a flat empty top surface: 1 dark server metal platform with glowing cyan circuit rings; 2 floating violet rune stone disc; 3 pale blue glacier ice pedestal; 4 black iron forge platform with molten orange seams; 5 legendary golden stage with gems and small lights.
Cell 6 is empty.
Cells 7 to 11 are round magical aura rings that go behind a character, seen straight from the front, perfectly circular, with an EMPTY FULLY TRANSPARENT center: 7 ring of flowing cyan data light ribbons and tiny squares; 8 ring of soft orange embers and flame wisps; 9 ring of pale blue frost crystals and snowflakes; 10 ring of violet and pink arcane energy swirls; 11 radiant golden ring of light rays and sparkles.
Cell 12 is empty.
```

## glitch-city.png

Grid 1 × 1. Files, in reading order: `scene-glitch-city`.

```text
Premium painterly 3D fantasy game environment, wide panorama: a glitching neon city built inside a giant underground cavern, towers made of circuit boards and glowing screens, streets of light, floating broken light cubes and magenta and cyan holographic tears in the air, elevated walkways, warm amber windows against violet and teal shadows, dramatic readable lighting, calm open empty plaza with a clear floor in the center foreground, hand-painted stylized texture, family-friendly, no people, no creatures, no text, no letters, no logos
```

## dragons-vault.png

Grid 1 × 1. Files, in reading order: `scene-dragons-vault`.

```text
Premium painterly 3D fantasy game environment, wide panorama: a vast dragon's treasure vault in a dark cavern, mountains of golden coins, gems and ancient glowing data tablets, an enormous friendly stone dragon statue curled asleep around the hoard at the right, tall carved pillars with circuit-like golden inlays, hanging lanterns, warm amber light against violet and teal shadows, dramatic readable lighting, calm open empty stone floor in the center foreground, hand-painted stylized texture, family-friendly, no people, no text, no letters, no logos
```

## server-room.png

Grid 1 × 1. Files, in reading order: `scene-server-room`.

```text
Premium painterly 3D fantasy game environment, wide panorama: an abandoned underground server hall, towering ancient server racks with brass cable trunks, moss and small glowing plants growing over the machines, soft amber status lamps and teal light, light rays and dust in the air, warm amber against violet and teal shadows, dramatic readable lighting, calm open empty tiled floor in the center foreground, hand-painted stylized texture, family-friendly, no people, no creatures, no text, no letters, no logos
```
