# Skin tones: how it will be built

| | State on December 27, 2026 |
|---|---|
| Six tones for boy and girl, both headwear-ready heads, the skin masks, shared equipment, the selector | **Approved by Kyle** |
| How the choice is saved | **Tested on throwaway databases,** results below |
| Building it into the game | **Not started.** Needs its own order. Independent of January 5 |

The work list for whoever builds it: [../final/SKIN_TONE_HANDOFF.md](../final/SKIN_TONE_HANDOFF.md).

## In short
- **No database migration.** The choice is one more word in the student's existing settings, next to boy or girl
- **No extra download for students.** Each device loads one character picture, as today, only in the chosen tone
- **1.7 MB of new pictures,** and none for hats or capes
- **Free, any time, and only a picture.** No effect on race, attributes, XP, items or prices

## What students see
| Where | What |
|---|---|
| Creating a character, step 4 "Your look" | After Human was chosen in step 3, six skin tones appear below Boy and Girl. The character changes immediately |
| Character page, later | The same six circles below "Character appearance". Free, as often as wanted. The quarterly race lock is not touched |
| Any other race | No skin tones. A saved tone is kept and returns if the student is Human again |

Nobody has to choose. **Without a choice the game shows today's picture,** which is Tan, and that circle is marked. Nothing is ever guessed from a name or a record.

Each circle has its name below it and a check mark when chosen, so color is never the only sign. It works with touch and keyboard. The smallest touch area in the prototype is 79 pixels at iPad size and 50 on a phone (Apple recommends at least 44).

## Where the choice is saved
`students.prefs` already holds the boy or girl choice as `avatarAppearance`. The tone would be a second entry, `skinTone`, with one of six words. Both follow the same rules:
- Saved by the student alone, repeatable, without cost
- Only the six words are accepted
- The rules of the game never read it. An existing test guards this for boy and girl and would be extended
- It describes a drawn character, not the student. It should appear only as the picture itself: never as text on teacher pages, in reports or in exports

### Tested: does this way of saving work?
`scripts/premium/skin-tone-storage-proof.ts` plays it through on a throwaway database with fictional students. The function that saves a tone exists only inside this script. **All parts passed on PostgreSQL 17.12, on PostgreSQL 16.16 and on the in-memory test database** (the last one cannot test several connections at once).

| Question | Result |
|---|---|
| **No migration?** | Right. `students.prefs` exists since the first version, is never empty, and holds free entries |
| **Existing characters** | All 75 demo students have no tone. They keep today's picture. A damaged value counts as "no choice" |
| **What changes when a student saves** | One word in one row. 96 other tables and 76 other students stay the same, also XP, race, items and salvage |
| **Another device, another session** | Chosen on one connection, seen on a second one, still there after signing out and in |
| **Who may change it** | Only the signed-in student, only the own tone. Teachers, signed-out, expired and deactivated accounts are refused, and so are 13 wrong values |
| **Do other features delete it?** | No. All 11 places in the code that write `students.prefs` add an entry or remove one by name. None replaces the whole field |
| **Several taps at the same moment** | 40 rounds with three different choices on three connections: none was lost |
| **Changing race** | The tone stays stored. A Robot does not show it. Human again: the same tone |
| **Taking the feature back** | Today's code ignores the word. Nothing breaks |

**Limits of this test:** it used the functions of the game and real sessions, but no hosted database and no real student. The buttons do not exist yet, so nobody has saved a tone by tapping.

## The pictures
```
public/art/crawl/race-human-boy.webp            Tan, today's file, unchanged
public/art/crawl/race-human-boy-fair.webp       new: 5 tones x boy and girl
public/art/equipped/race-human-boy/body.webp        Tan, the head for hats, comes with step B
public/art/equipped/race-human-boy/body-fair.webp   new: 5 tones x boy and girl
public/art/equipped/race-human-boy/<item>.webp  one file per hat or cape, for all tones
```
Order of the layers, as today: back of the cape, character, front of the cape, hat.

## Storage, measured
| | Files | Size |
|---|---:|---:|
| Character in 5 new tones, boy and girl, large and small | 20 | 852 KB |
| Head for hats in 5 new tones, boy and girl, large and small | 20 | 818 KB |
| **Together** | **40** | **1,670 KB** |
| The same head in Tan. Comes with step B, or here if skin tones go first | 4 | 165 KB |

The artwork folder of the game is 21 MB today, so this adds about 8%.

**Hats and capes add nothing.** Since December 27 the importer itself prepares every human hat without skin, so the files of step B of the [integration plan](../INTEGRATION_PLAN.md) already fit all six tones.

**Without this technique,** the 10 human pieces painted so far would need 50 more paintings and about 4.3 MB, and every future piece five more.

## Performance
| | Today | With skin tones |
|---|---|---|
| Large character picture | 66 to 67 KB | 61 to 64 KB |
| Small character picture | 19 KB | 22 to 23 KB |
| Pictures per character on a page | the same number | the same number |
| Size on the screen and memory per picture | 768 x 768 | 768 x 768 |
| The circles | | plain colors, no download |
| Tapping a new tone in the selector | | about 125 KB once, for boy and girl |
| Trying all six | | about 750 KB |

- **Class lists and the projector** can show up to 12 different small human pictures instead of 2, at most about 230 KB more, once
- **No effects while drawing.** The pages show plain pictures. Safari does no extra work
- These are file sizes. **Loading time on a real iPad has not been measured**

## Work steps, after an order
| Step | Where | What |
|---|---|---|
| 1 | `src/lib/art/appearance.ts` | The six words, their names and circle colors, a function that reads the setting |
| 2 | `src/lib/intake/onboarding.ts`, `src/app/actions/onboarding.ts` | Save the tone, in the same way as boy or girl |
| 3 | `src/lib/art/painted.ts` | `crawlerPortraitPath` gets the tone. Only for Human; an unknown tone or a missing file gives today's picture |
| 4 | `src/lib/art/stage/equipped.ts` | The head under a hat in the same tone |
| 5 | `appearance-picker.tsx`, `character-studio.tsx` | The six circles, only for Human |
| 6 | My Crawler, Identity, Collection, Character, class roll on the projector, teacher's lists | Pass the tone on, so a student looks the same everywhere |
| 7 | Tests | Only six words accepted; other races unaffected; nothing in the rules of the game reads it; race, XP, items and prices the same before and after; missing files fall back to Tan |
| 8 | Review | Real student pages with fictional students, iPad sizes, then a real iPad |

**Taking it back:** remove the selector and the parameter, and everyone sees today's picture again. The saved word does no harm.

**Order:** steps 1, 2, 3, 5 and 6 do not need fitted equipment and could go first. Step 4 belongs after or together with step B of `../INTEGRATION_PLAN.md`.

**Also to decide then**
- The two pictures shown *before* a race is chosen (with the gray helmet) and the older Human picture for students without a boy or girl choice have only one skin tone. The proposal leaves them as they are
- If a picture cannot be loaded, the game draws a simple replacement portrait. Its skin color should follow the choice as well

## Other ways that were considered
| Way | Result |
|---|---|
| **One finished picture per tone, hats painted once** | **Recommended.** Looks exactly as approved, no extra work for the iPad, simple to test |
| A transparent layer of skin over today's picture | Needs far less storage: 172 KB instead of 852 KB for the characters. But every student with another tone than Tan loads and draws one picture more, the page has to keep both exactly on top of each other, and hats need it as well. A good second choice if storage ever matters |
| Coloring in the browser with a mask | Smallest download, but every iPad does the work on every page, and the result can differ between browsers. It could not be approved once for all |
| A flat color or CSS filter | Rejected: loses freckles, lips and light, and Kyle excluded it |
| Every hat painted for every tone | Rejected: 50 more paintings today, five more for each future piece |

## Repeat it
```bash
python scripts/premium/paint/skin.py files <folder>          # the 12 characters and 12 heads
python scripts/premium/paint/skin.py equipment <folder>      # hats and capes without skin
python scripts/premium/skin-board.py docs/art-marathon/skin-tones
python scripts/premium/skin-prototype.py art-production/pilots/skin-tones/prototype/markup.json docs/art-marathon/skin-tones/selector-prototype.html
```
Files: `art-production/pilots/skin-tones` (`files`, `equipment`, `mask`, `prototype`).
