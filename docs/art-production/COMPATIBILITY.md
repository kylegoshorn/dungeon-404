# Compatibility matrix
<!-- Written by scripts/premium/art-production.ts. Change src/lib/art/production/ and run it again. -->

All 96 painted character portraits. Each race was judged by looking at both its boy and girl painting.

- **paint**: this kind of equipment can be painted for this character.
- **paint, adapted**: possible with a special opening or shape (ears, antennae, horns).
- **badge**: it cannot look natural, so the approved equipment badge stays.

## Can two portraits share a painting?
Measured on the finished portraits by comparing head outline and colors.

| Pair | Result | Decision |
|---|---|---|
| Boy and girl of the same race (30 pairs) | Head outlines overlap only 62 to 97 %, and hair or clothes differ on every pair | No. Each needs its own painting. |
| Slime boy: Adventurer, Vanguard, Champion | Same head in the same place, no shift | Yes. One helmet painting serves all four. The importer checks this again for every painting. |
| Slime boy: Ascended | A ribbon was added | No. Badge until painted. |
| Two different races | Different size, angle and head shape | No, never. |
| Shoulders-up pictures (30) | Shown only until a student picks an appearance | Badge. Not worth painting. |

The other 29 races have no separate evolution pictures: they keep the same portrait at every stage, so their equipment keeps working.

## Body families
| Family | Races |
|---|---|
| Human and humanoid | human, skeleton, goblin, alien, ghost |
| Robotic | robot |
| Feline | catfolk |
| Small animal | raccoonfolk, duckfolk, frogfolk, penguinfolk, enchanted teddy bear |
| Large or long-necked animal | goosefolk, capybara, lizardfolk, land shark, tiny dinosaur |
| Slime and amorphous | slime, cosmic blob |
| Unusual fantasy | mushroomfolk, rock golem, octopusfolk, snailfolk, crabfolk, miniature dragon |
| Living object | sentient potato, sentient cardboard box, living toast, animated sock, sentient trash can |

**There is no canine race.** The nearest head shape is Raccoonfolk. Catfolk is the only feline race.

## When two pieces meet
| Pair | Problem | Rule |
|---|---|---|
| Helmet and the hat already on the portrait | Two hats on top of each other | The painting removes the old hat. While it is worn, the game uses a copy of the portrait without anything in the head area (body.webp). |
| Two pieces for the head (for example headphones and a crown) | Same place | Cannot happen: both use the one headwear slot. |
| Wings or cape and a backpack | The straps and the pack are part of the portrait | A cape is painted over the pack. Wings start behind the shoulders. If that looks wrong on one character, that character keeps the badge. |
| Wings and capes together | Same place | Cannot happen: both use the one accessory slot. |
| Cape or scarf and the clothes on the portrait | Collar, scarf or neckerchief | The neck and shoulder area may be repainted. Everything below stays. |
| Tool and pose | Most hands are open, on the hips or already busy | Tools stay badges. A held tool needs a repainted hand for every character and tool. |
| Helmet and cape together | The two paintings were never seen together | Their areas do not overlap on any measured character, and a test checks that. So each is painted once and all combinations work. |
| Full helmets that cover the face (astronaut, flaming helmet) | The face would be repainted | Stay badges. |

## Why this scales
A complete portrait for every outfit would mean every combination of pieces. Instead each piece is its own transparent layer, painted once for one character:

- One hat for one character is one painting, and it works together with every cape, artifact, frame, companion, aura, platform and background.
- Even so, all 22 live headwear items for 60 boy and girl portraits would be 1,320 paintings. That is not a sensible goal. The queue orders the pieces that matter most, and the badge covers the rest.
- Companions, floating artifacts, frames, backgrounds, auras and platforms are independent: painted once, they work for all characters.

## Every portrait
| Portrait | Family | Hats | Wings, capes | Neck, chest | Glasses | Held tools | Already painted on it | Note | In the queue |
|---|---|---|---|---|---|---|---|---|---|
| `race-human` | Human and humanoid | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-robot` | Robotic | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-slime` | Slime and amorphous | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-goosefolk` | Large or long-necked animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-catfolk` | Feline | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-skeleton` | Human and humanoid | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-goblin` | Human and humanoid | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-raccoonfolk` | Small animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-alien` | Human and humanoid | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-sentient-potato` | Living object | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-capybara` | Large or long-necked animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-duckfolk` | Small animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-mushroomfolk` | Unusual fantasy | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-lizardfolk` | Large or long-necked animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-frogfolk` | Small animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-rock-golem` | Unusual fantasy | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-land-shark` | Large or long-necked animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-tiny-dinosaur` | Large or long-necked animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-penguinfolk` | Small animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-ghost` | Human and humanoid | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-octopusfolk` | Unusual fantasy | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-snailfolk` | Unusual fantasy | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-sentient-cardboard-box` | Living object | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-living-toast` | Living object | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-animated-sock` | Living object | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-crabfolk` | Unusual fantasy | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-miniature-dragon` | Unusual fantasy | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-cosmic-blob` | Slime and amorphous | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-enchanted-teddy-bear` | Small animal | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-sentient-trash-can` | Living object | badge | badge | badge | badge | badge |  | Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings. |  |
| `race-human-boy` | Human and humanoid | paint | paint | paint | paint | paint | cap with goggles; backpack | Arms hang down, so a held tool needs a repainted hand. | 9 |
| `race-human-girl` | Human and humanoid | paint | paint | paint | paint | paint | cap with goggles; backpack | Arms hang down, so a held tool needs a repainted hand. | 1 |
| `race-robot-boy` | Robotic | paint, adapted | paint | paint | paint, adapted | paint | hair cables, antenna; shoulder armor | Square opening. The screen stays visible. | 9 |
| `race-robot-girl` | Robotic | paint, adapted | paint | paint | paint, adapted | paint | goggles, antennae; shoulder armor | Square opening. The screen stays visible. | 1 |
| `race-slime-boy` | Slime and amorphous | paint, adapted | paint, adapted | badge | paint | badge | cap with goggles; crossbody bag | The hat sinks in a little. Coats are already painted for the evolution stages. | 9 |
| `race-slime-girl` | Slime and amorphous | paint, adapted | paint, adapted | badge | paint | badge | cap with goggles; crossbody bag | The hat sinks in a little. Coats are already painted for the evolution stages. | 1 |
| `race-goosefolk-boy` | Large or long-necked animal | paint | paint, adapted | paint | badge | badge | leather flying helmet; vest | Very small head on a long neck. |  |
| `race-goosefolk-girl` | Large or long-necked animal | paint | paint, adapted | paint | badge | badge | leather flying helmet; vest | Very small head on a long neck. |  |
| `race-catfolk-boy` | Feline | paint, adapted | paint | paint | paint | paint | cap with goggles; crossbody bag, tail | Ears need openings. The only feline race. |  |
| `race-catfolk-girl` | Feline | paint, adapted | paint | paint | paint | paint | cap with goggles; crossbody bag, tail | Ears need openings. The only feline race. |  |
| `race-skeleton-boy` | Human and humanoid | paint | paint | paint | paint | paint | cap with goggles; backpack | Same build as the human, but the rim rests on bare bone. |  |
| `race-skeleton-girl` | Human and humanoid | paint | paint | paint | paint | paint | headband and ponytail; backpack | Same build as the human, but the rim rests on bare bone. |  |
| `race-goblin-boy` | Human and humanoid | paint, adapted | paint | paint | paint | paint | cap with goggles; backpack, tool straps | Wide ears stay outside the hat. |  |
| `race-goblin-girl` | Human and humanoid | paint, adapted | paint | paint | paint | paint | cap with goggles; backpack, tool straps | Wide ears stay outside the hat. |  |
| `race-raccoonfolk-boy` | Small animal | paint, adapted | paint, adapted | paint | paint, adapted | badge | hair tuft; scarf, backpack, lantern | Ears need openings. The nearest to a canine head in the game. | 9 |
| `race-raccoonfolk-girl` | Small animal | paint, adapted | paint, adapted | paint | paint, adapted | badge | hair and leaf clip; scarf, backpack, lantern | Ears need openings. The nearest to a canine head in the game. | 1 |
| `race-alien-boy` | Human and humanoid | paint, adapted | paint | paint | paint | badge | antennae; shoulder strap, tail | Two antennae pass through the hat. One hand is on the hip, one is open. |  |
| `race-alien-girl` | Human and humanoid | paint, adapted | paint | paint | paint | badge | antennae and hair; shoulder strap, tail | Two antennae pass through the hat. One hand is on the hip, one is open. |  |
| `race-sentient-potato-boy` | Living object | paint | paint, adapted | badge | paint | badge | headband, leaves; backpack | The leaves can stick out on top. |  |
| `race-sentient-potato-girl` | Living object | paint | paint, adapted | badge | paint | badge | headband, leaves; backpack | The leaves can stick out on top. |  |
| `race-capybara-boy` | Large or long-necked animal | paint | paint | paint | badge | badge | cap; neckerchief | Flat, wide head. Hands on the hips. Glasses would cover the muzzle. |  |
| `race-capybara-girl` | Large or long-necked animal | paint | paint | paint | badge | badge | flower; neckerchief | Flat, wide head. Hands on the hips. Glasses would cover the muzzle. |  |
| `race-duckfolk-boy` | Small animal | paint | paint, adapted | paint | badge | badge | beret; neckerchief, apron | Bill and wings: no hands to hold a tool. |  |
| `race-duckfolk-girl` | Small animal | paint | paint, adapted | paint | badge | badge | bandana; neckerchief, apron | Bill and wings: no hands to hold a tool. |  |
| `race-mushroomfolk-boy` | Unusual fantasy | badge | paint, adapted | badge | paint | badge | its own cap; cape of leaves | The mushroom cap is its head. A second hat always looks stacked. |  |
| `race-mushroomfolk-girl` | Unusual fantasy | badge | paint, adapted | badge | paint | badge | its own cap; cape of leaves | The mushroom cap is its head. A second hat always looks stacked. |  |
| `race-lizardfolk-boy` | Large or long-necked animal | paint, adapted | paint | paint | badge | badge | headband, spines; vest, tail | The spines need a gap at the back. |  |
| `race-lizardfolk-girl` | Large or long-necked animal | paint, adapted | paint | paint | badge | badge | spines; vest, tail | The spines need a gap at the back. |  |
| `race-frogfolk-boy` | Small animal | paint | paint, adapted | paint | badge | badge | goggles on hair; hood, neckerchief | Eyes sit at the very top, so a hat has to be small. |  |
| `race-frogfolk-girl` | Small animal | paint | paint, adapted | paint | badge | badge | goggles on hair; hood, neckerchief | Eyes sit at the very top, so a hat has to be small. |  |
| `race-rock-golem-boy` | Unusual fantasy | paint | paint, adapted | badge | badge | paint | harness | Small head deep between the shoulders. |  |
| `race-rock-golem-girl` | Unusual fantasy | paint | paint, adapted | badge | badge | paint | harness | Small head deep between the shoulders. |  |
| `race-land-shark-boy` | Large or long-necked animal | paint, adapted | paint, adapted | paint | badge | badge | dorsal fin on the head; safety vest, fin | The fin on the head needs a slot. |  |
| `race-land-shark-girl` | Large or long-necked animal | paint, adapted | paint, adapted | paint | badge | badge | flower; safety vest, fin | The fin on the head needs a slot. |  |
| `race-tiny-dinosaur-boy` | Large or long-necked animal | paint | paint, adapted | paint | badge | badge | crest; crossbody bag, tail | Short arms are folded. |  |
| `race-tiny-dinosaur-girl` | Large or long-necked animal | paint | paint, adapted | paint | badge | badge | crest and bow; crossbody bag, tail | Short arms are folded. |  |
| `race-penguinfolk-boy` | Small animal | paint | paint | paint | badge | badge | hair tuft; vest | Flippers cannot hold a tool. |  |
| `race-penguinfolk-girl` | Small animal | paint | paint | paint | badge | badge | bow; vest | Flippers cannot hold a tool. |  |
| `race-ghost-boy` | Human and humanoid | paint | paint | paint, adapted | paint | badge | headset; floating hair | See-through body: the edge of a hat should glow a little. |  |
| `race-ghost-girl` | Human and humanoid | paint | paint | paint, adapted | paint | badge | hair ribbon and headset; floating hair | See-through body: the edge of a hat should glow a little. |  |
| `race-octopusfolk-boy` | Unusual fantasy | paint | badge | badge | paint | badge | harness, tentacles | A large smooth head: hats sit well. Tentacles hide the back. |  |
| `race-octopusfolk-girl` | Unusual fantasy | paint | badge | badge | paint | badge | harness, tentacles | A large smooth head: hats sit well. Tentacles hide the back. |  |
| `race-snailfolk-boy` | Unusual fantasy | badge | badge | paint | badge | badge | eye stalks; shell, bags, letter in hand | Eye stalks and shell: only something around the neck works. |  |
| `race-snailfolk-girl` | Unusual fantasy | badge | badge | paint | badge | badge | eye stalks, bow; shell, bags, letter in hand | Eye stalks and shell: only something around the neck works. |  |
| `race-sentient-cardboard-box-boy` | Living object | badge | badge | badge | paint | badge | open flaps; clipboard in hand | Open flaps leave no place for a hat. |  |
| `race-sentient-cardboard-box-girl` | Living object | badge | badge | badge | paint | badge | open flaps; clipboard in hand | Open flaps leave no place for a hat. |  |
| `race-living-toast-boy` | Living object | paint, adapted | badge | badge | paint | badge | butter; shoulder belt | The butter has to go for a hat. |  |
| `race-living-toast-girl` | Living object | paint, adapted | badge | badge | paint | badge | butter, bow; shoulder belt | The butter has to go for a hat. |  |
| `race-animated-sock-boy` | Living object | paint, adapted | badge | badge | paint | badge | open cuff | The head is an open tube: a hat can only sit on the cuff. |  |
| `race-animated-sock-girl` | Living object | paint, adapted | badge | badge | paint | badge | open cuff, bow | The head is an open tube: a hat can only sit on the cuff. |  |
| `race-crabfolk-boy` | Unusual fantasy | badge | badge | badge | badge | badge | eye stalks; backpack | Eye stalks, claws and a flat shell: everything stays a badge. |  |
| `race-crabfolk-girl` | Unusual fantasy | badge | badge | badge | badge | badge | eye stalks, bow; backpack | Eye stalks, claws and a flat shell: everything stays a badge. |  |
| `race-miniature-dragon-boy` | Unusual fantasy | paint, adapted | badge | paint | badge | badge | horns; its own wings, neck strap | It has wings already, so wings and capes stay badges. Hats need horn openings. |  |
| `race-miniature-dragon-girl` | Unusual fantasy | paint, adapted | badge | paint | badge | badge | horns; its own wings, neck strap | It has wings already, so wings and capes stay badges. Hats need horn openings. |  |
| `race-cosmic-blob-boy` | Slime and amorphous | badge | badge | badge | paint, adapted | badge | waves; belt | The head has no fixed shape, so headwear stays a badge. |  |
| `race-cosmic-blob-girl` | Slime and amorphous | badge | badge | badge | paint, adapted | badge | waves, bow; belt | The head has no fixed shape, so headwear stays a badge. |  |
| `race-enchanted-teddy-bear-boy` | Small animal | paint, adapted | paint, adapted | paint | badge | badge | round ears; scarf | Ears need openings. One paw waves. |  |
| `race-enchanted-teddy-bear-girl` | Small animal | paint, adapted | paint, adapted | paint | badge | badge | bow, round ears; scarf | Ears need openings. One paw waves. |  |
| `race-sentient-trash-can-boy` | Living object | paint, adapted | badge | badge | paint | badge | lid; bag | A hat can sit on the lid only if the lid closes. |  |
| `race-sentient-trash-can-girl` | Living object | paint, adapted | badge | badge | paint | badge | lid, bow; bag | A hat can sit on the lid only if the lid closes. |  |
| `crawler-recruit-boy` | Human and humanoid | paint | paint | paint | paint | paint | hard helmet | Shown until a student picks a race. |  |
| `crawler-recruit-girl` | Human and humanoid | paint | paint | paint | paint | paint | hard helmet | Shown until a student picks a race. |  |
| `race-slime-boy-adventurer` | Slime and amorphous | paint, adapted | paint, adapted | badge | paint | badge | cap with goggles; crossbody bag | Uses the hats painted for `race-slime-boy`. |  |
| `race-slime-boy-vanguard` | Slime and amorphous | paint, adapted | paint, adapted | badge | paint | badge | cap with goggles; crossbody bag | Uses the hats painted for `race-slime-boy`. |  |
| `race-slime-boy-champion` | Slime and amorphous | paint, adapted | paint, adapted | badge | paint | badge | cap with goggles; crossbody bag | Uses the hats painted for `race-slime-boy`. |  |
| `race-slime-boy-ascended` | Slime and amorphous | paint, adapted | paint, adapted | badge | paint | badge | cap with goggles; crossbody bag | The hat sinks in a little. Coats are already painted for the evolution stages. |  |
