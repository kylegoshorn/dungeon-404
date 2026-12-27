# Final artwork acceptance package

December 27, 2026. Branch `feature/premium-art-production-marathon`. **The branch is frozen.** The exact commit stands in `PACKAGE_INFO.txt` of the review ZIP.

**Not merged, not deployed, no migration, no hosted database, no credits. Nothing is in the game. The January 5 launch does not depend on it.**

## One thing is waiting for Kyle
**The four last hats of the human boy: [please look here](four-hats-close-up.jpg).** Wizard Hat, Top Hat, Pirate Hat, Propeller Crown, on the approved headwear-ready head. They passed every check of the importer, but only Kyle can approve them. Until then the importer refuses to put them into the game.

## Look at these
| Picture | Shows |
|---|---|
| [The four hats, close](four-hats-close-up.jpg) and [whole character](four-hats-whole.jpg) | Before and new, dark and light page |
| [All human headwear](human-set.jpg) | Seven hats for the boy, one for the girl |
| [Twelve appearances](twelve-appearances.jpg) and [close](twelve-appearances-close-up.jpg) | Six skin tones, boy and girl |
| [Boy: every hat and cape on six tones](equipment-six-tones-boy.jpg), [girl](equipment-six-tones-girl.jpg) | One file for each piece, worn by every tone |
| [Capes on a white page](cape-hairline.jpg) | The corrected thin line |
| [The girl's missing hats, trial](girl-trial-not-painted.jpg) | 3D models, not finished artwork |
| [Everything combined](../combined) | 12 boards, drawn by the game's own character scene |

## The package
| Asked for | Where | State |
|---|---|---|
| Approved artwork inventory | [INVENTORY.md](../../art-production/INVENTORY.md) | 128 approved, 4 waiting, 22 left as they are |
| Human comparison boards | above | Done |
| Twelve appearances | above | Approved |
| Skin masks and source artwork | `art-production/heads`, `art-production/pilots/skin-tones`, `headwear-ready`, `human-hats-final` | In the ZIP |
| Human girl | [GIRL_AUDIT.md](GIRL_AUDIT.md) | Her one hat fits as well as his. Eight pieces are not painted for her |
| Display defects | [ACCEPTANCE.md, section 5](../ACCEPTANCE.md#step-b) | All four corrected |
| Storage and speed | [PERFORMANCE.md](../PERFORMANCE.md) | Measured again |
| Importer and browser results | [VALIDATION_REPORT.md](../../art-production/VALIDATION_REPORT.md), [REPORT.md](../REPORT.md#tests) | Below |
| Physical iPad | [IPAD_CHECKLIST.md](IPAD_CHECKLIST.md) | **Not done.** Needs a real iPad |
| Integration plan | [INTEGRATION_PLAN.md](../INTEGRATION_PLAN.md) | Rehearsed, not carried out |
| Skin tones | [plan and storage test](../skin-tones/PLAN.md), [handoff](SKIN_TONE_HANDOFF.md) | Approved as design, not built |

## Tested in emulated browsers, not on an iPad
Chromium, the Safari 26 engine and the Safari 18 engine, on a Linux computer, upright and sideways.

| Check | Result |
|---|---|
| Importer | All 40 fitted pieces pass, no warnings. No limit was loosened |
| Real student pages, 207 checks each way and browser | 0 problems |
| Pictures in every order, missing pictures, quick changes, late page program: about 4,300 checks | 0 problems. The earlier version: 122 |
| Buttons in 23 window sizes, 828 taps for each browser | 0 problems. Before: 10 window sizes with covered buttons |
| 12 boards with several pieces at once, 174 characters | 0 problems |
| Tall Slime hats in 27 window sizes, 972 views | 0 problems |
| Characters without fitted pieces, old and new version, 96 views | No difference |
| Full test suite on PostgreSQL 17 and 16 | %SUITE% |

## Decisions for later, none is urgent
1. **The four hats:** approve or correct
2. **The girl's six hats and two capes:** paint them before step B, or accept badges
3. **Steps C, A and B:** each needs its own yes, and a real iPad before its release
4. **Skin tones:** need their own order
