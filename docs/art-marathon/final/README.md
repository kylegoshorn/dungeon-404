# Final artwork acceptance package

December 27, 2026. Branch `feature/premium-art-production-marathon`. The exact commit stands in `PACKAGE_INFO.txt` of the review ZIP.

**Not merged, not deployed, no migration, no hosted database, no credits. Nothing is in the game. The January 5 launch does not depend on it.**

## Waiting for Kyle's look: eight pieces for the human girl
**Six hats and two capes.** Thinking Cap (size B), Crown, Wizard Hat, Top Hat, Pirate Hat, Propeller Crown, Cape of the Overachiever, Cape of Unnecessary Flourish. All eight passed the importer. **Both human characters now have the same nine fitted pieces.** After Kyle's approval, artwork production is frozen.

The other 132 designs are approved.

## Look at these
| Picture | Shows |
|---|---|
| **[Her six new hats](girl-hats-close-up.jpg)** | Beside the approved hats of the boy, dark and light page |
| **[Her two new capes](girl-capes.jpg)** | The same comparison |
| [All human headwear](human-set.jpg), [both capes](human-capes.jpg) | Seven hats and two capes for each, dark and light page |
| [Every hat with every cape: girl](hats-and-capes-girl.jpg), [boy](hats-and-capes-boy.jpg) | 14 combinations each, dark and light page |
| Her pages [upright](../student-pages/human-girl-portrait.jpg) and [sideways](../student-pages/human-girl-landscape.jpg) | The real My Crawler page, emulated iPad |
| [Twelve appearances](twelve-appearances.jpg) and [close](twelve-appearances-close-up.jpg) | Six skin tones, boy and girl |
| [Boy: every hat and cape on six tones](equipment-six-tones-boy.jpg), [girl](equipment-six-tones-girl.jpg) | One file for each piece, worn by every tone |
| [Capes on a white page](cape-hairline.jpg) | The corrected thin line |
| [Holes in eight approved capes](cape-front-proposal.jpg) | A proposal. The approved files are unchanged, see decision 2 |
| [Everything combined](../combined) | 13 boards, drawn by the game's own character scene |

## The package
| Asked for | Where | State |
|---|---|---|
| Approved artwork inventory | [INVENTORY.md](../../art-production/INVENTORY.md) | 132 approved, 8 waiting, 22 left as they are |
| Human comparison boards | above | Done |
| Twelve appearances | above | Approved |
| Skin masks and source artwork | `art-production/heads`, `art-production/pilots/skin-tones`, `headwear-ready`, `human-hats-final`, `human-girl-equipment` | In the ZIP |
| Human girl | [GIRL_AUDIT.md](GIRL_AUDIT.md) | All nine pieces, like the boy. Eight wait for Kyle |
| Display defects | [ACCEPTANCE.md, section 5](../ACCEPTANCE.md#step-b) | All four corrected |
| Storage and speed | [PERFORMANCE.md](../PERFORMANCE.md) | Measured again. A hat and a cape together need about 12 MB more memory |
| Importer and browser results | [VALIDATION_REPORT.md](../../art-production/VALIDATION_REPORT.md), [REPORT.md](../REPORT.md#tests) | Below |
| Physical iPad | [IPAD_CHECKLIST.md](IPAD_CHECKLIST.md) | **Not done.** Needs a real iPad |
| Integration plan | [INTEGRATION_PLAN.md](../INTEGRATION_PLAN.md) | Rehearsed, not carried out |
| Skin tones | [plan and storage test](../skin-tones/PLAN.md), [handoff](SKIN_TONE_HANDOFF.md) | Approved as design, not built |

## Tested in emulated browsers, not on an iPad
Chromium, the Safari 26 engine and the Safari 18 engine, on a Linux computer, upright and sideways.

| Check | Result |
|---|---|
| Importer | All 48 fitted pieces passed, no warnings. The 18 of the two human characters were checked again with the final rules. No limit was loosened |
| Real student pages: six students of different kinds, then six human girls with the new pieces. 207 checks each time, in each direction and browser | 0 problems in 12 runs |
| Pictures in every order, missing pictures, quick changes, late page program: about 9,600 checks | 0 problems. The version before the correction: 122 |
| Buttons in 23 window sizes, 828 taps for each browser | 0 problems. Before: 10 window sizes with covered buttons |
| 13 boards with several pieces at once, 188 characters | 0 problems |
| 139 combinations of hats and capes, pixel by pixel | No hat over a cape, no missing body part |
| Tall Slime hats and all hats of both human characters in 27 window sizes, 1,620 views | 0 problems |
| Characters without fitted pieces, old and new version, 96 views | No difference |
| Full test suite on PostgreSQL 17 and 16 | 738 tests each, 708 passed, 0 failed, 22 skipped, 8 to-do |

## Decisions
1. **The girl's six hats and two capes:** Kyle's look
2. **Eight approved capes have small holes in front** (boys of Human, Robot, Raccoonfolk and Slime). Where the cloth is as bright as the backpack, the backpack shows through as fine blotches. Found while making the girl's capes. The same paintings, cut out without holes, are ready in `art-production/pilots/cape-front`. **The approved files were not changed.** Kyle decides
3. **Steps C, A and B:** each needs its own yes, and a real iPad before its release
4. **Skin tones:** need their own order
