# Skin tones: handoff for whoever builds them

**Approved by Kyle on December 27, 2026: the design. Not ordered yet: building it.** Nothing in this list has been started. The January 5 launch does not need it.

Read first: [the plan with the storage test](../skin-tones/PLAN.md). Look first: [the twelve appearances](twelve-appearances.jpg) and the [clickable selector](../skin-tones/selector-prototype.html).

## What is ready
| What | Where |
|---|---|
| 12 characters, large and small | `art-production/pilots/skin-tones/files/race-human-<boy or girl>-<tone>.webp`, small ones in `t/` |
| 12 heads for under a hat | the same folder, `...__body.webp` |
| Hats and capes without skin | `art-production/staging/race-human-*`: seven hats and two capes for the boy, the same nine for the girl. One file for all six tones. [Boy](equipment-six-tones-boy.jpg), [girl](equipment-six-tones-girl.jpg) |
| Skin masks | `art-production/heads/` (used by the importer) and `art-production/pilots/skin-tones/mask/` |
| Headwear-ready heads | `art-production/pilots/headwear-ready/reference/` |
| Colors of the tones, and the program that applies them | `scripts/premium/paint/skin.py` |
| Selector: markup, styles, texts | `art-production/pilots/skin-tones/prototype/` |
| Proof that saving works | `scripts/premium/skin-tone-storage-proof.ts` |

## Rules that Kyle approved
- Six tones: `fair`, `light`, `medium`, `tan`, `deep`, `dark`. **Tan is today's picture**
- Only for Human. Boy and girl
- Offered when a character is created and later on the Character page
- Free, as often as wanted. No effect on race, attributes, progress or currency
- Nobody has to choose. No choice means today's picture. **Never guess a tone from a name, a photo or a record**

## Order of work
| Step | File | What | Finished when |
|---|---|---|---|
| 1 | `src/lib/art/appearance.ts` | The six words, their names, the circle colors, `skinToneFromPrefs(prefs)` | Unknown values give `null` |
| 2 | `src/lib/intake/onboarding.ts`, `src/app/actions/onboarding.ts` | `chooseSkinTone`, copied from `chooseAppearance`: same check, same single `update ... prefs || ...`. The id comes from the session | The storage proof passes with the real function |
| 3 | `public/art/crawl`, `public/art/equipped/race-human-*` | Copy the 40 new files under the names in the plan | The test for missing pictures passes |
| 4 | `src/lib/art/painted.ts` | `crawlerPortraitPath` gets the tone as a third, optional value | Without it, every result is the same as today |
| 5 | `src/lib/art/stage/equipped.ts`, `src/components/character-stage.tsx` | The head under a hat in the same tone | See the first trap |
| 6 | `src/components/appearance-picker.tsx`, `src/app/crawler/character/select.tsx`, `src/app/crawler/welcome` | The six circles below Boy and Girl, only for Human | Touch, keyboard and screen reader work |
| 7 | The pages in the next table | Pass the tone on | A student looks the same everywhere |
| 8 | `tests/` | See below | All suites pass |

**Every place that shows a student's character today**

| Place | File |
|---|---|
| Top of every student page | `src/app/crawler/layout.tsx` |
| My Crawler, Character, Inventory, Collection, creation | `src/app/crawler/identity`, `character`, `inventory`, `collection`, `welcome` |
| Projector and class roll | `src/lib/curriculum/grade-display.ts` |
| Teacher's class lists | `src/lib/teacher-data.ts` |
| Teacher's page of one student | `src/app/teacher/student/[id]/page.tsx` |

## Traps
1. **Equipment is looked up by the name of the portrait.** With `race-human-boy-fair` as the name, the list finds nothing and every hat falls back to a badge. Look equipment up under `race-human-boy`, and use the tone only for the picture file
2. **Do not call `scripts/premium/thumbs.py` for these files.** Their small copies are ready
3. **Before a race is chosen** the game shows the character with the gray helmet, and an older Human picture exists for students without a boy or girl choice. Both have one skin tone. Leave them, or decide with Kyle
4. **When a picture cannot be loaded,** the game draws a simple portrait. Its skin color should follow the choice
5. **Do not show the tone as text** in teacher pages, reports or exports. It is a drawing, not information about a student

## Tests to add
- Only the six words are saved; everything else is refused
- Another student, a teacher and a signed-out visitor cannot change it
- XP, race, attributes, items and salvage are the same before and after
- No tone, an unknown tone and a missing file all show today's picture
- Every other race ignores the tone and keeps it stored
- All nine pieces of the boy and all nine of the girl are found for every tone
- No rule of the game reads the tone. The existing test for boy and girl can be extended

## Before it goes live
Real student pages with fictional students, both iPad directions, then a real iPad: [checklist](IPAD_CHECKLIST.md). It is one change of its own and can be taken back: remove the selector and the third value, and everybody sees today's picture.
