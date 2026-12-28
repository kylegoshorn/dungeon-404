# Test updates that belong to steps C and A

**Nothing here is done yet.** Three older tests describe the earlier pictures. One newer test file, for the importer, has a weak spot that shows only after step A. All of them pass today. The pictures and the importer are right.

| | Today | After C | After C and A | After C, A and B |
|---|---:|---:|---:|---:|
| `character-phase-two.test.ts` and `phase-three-art.test.ts`, 8 tests | 8 pass | 7 pass | 5 pass | 5 pass |
| `art-batch-importer.test.ts`, 25 tests | 25 pass | 25 pass | **17 pass** | 17 pass |
| The other 29 test files about artwork, 150 tests | 146 pass, 4 skipped | not run alone | not run alone | 146 pass, 4 skipped |

## Rules for the update
1. In the **same commit** as the step, and only after Kyle's yes for that step.
2. No test is removed, skipped or made weaker. Every picture that the step does not change keeps its exact old value.
3. **The historical records stay as they are:** `docs/character-phase-2/assets.json`, `docs/character-phase-2/approved-baseline.json`, `docs/premium-art/assets.json`. The new values go into a new file with its own version, and the test uses it only for the pictures listed here.
4. Exact values for each picture, never a range such as "at least 400 pixels". Transparency is still checked for each one.
5. If a value differs from this page, stop. The source is `art-production/integration-plan.json`.

## Step C: one test
`tests/character-phase-two.test.ts`, "Phase II: every new output has matching hashes, provenance, dimensions and alignment metadata". It compares the size in bytes and the SHA-256. Both pictures stay 768 x 768 and transparent.

| Picture | Today | After step C |
|---|---|---|
| `race-frogfolk-girl` | 155,842<br>`4009251e2158233bfb25b68a518ae82a48392e30d064dcf49d6f5ab9d9682495` | 96,916<br>`64c30fcfd7545199e79ed5e228c95dc20b88fc032f9ec3b3ae138c9aaf3dd8fd` |
| `race-lizardfolk-girl` | 110,072<br>`09d18e87e1145b4fa2aeefede5c9721f89bd4b28149c3bd4b6f9d5e794956348` | 66,860<br>`740a26a2e6321172b6219c83d362cb3d8e9aeb4f54bb584b03be03fed6eee9aa` |

## Step A: two tests
`tests/phase-three-art.test.ts` asks for 768 x 768 for every picture. These 17 are cut closer. All stay transparent. The step also adds SHA-256 values that these tests do not check today; checking them too makes the tests stronger.

**"Phase III companion paintings resolve to real transparent WebPs for existing catalog entries": all 6**

| Picture | Size after step A | Bytes | SHA-256 |
|---|---|---:|---|
| `comp-sir-sleeps-a-lot` | 510 x 510 | 63,888 | `8cbd540676154b3e47b65f36a41427e1de15009981355227526af668fb17fc12` |
| `comp-emotionally-stable-capybara` | 571 x 571 | 60,586 | `0f2f606d755c60107111540781fc2404a5062a152e81b509f927c541f12cd2ec` |
| `comp-wizard-duck` | 622 x 622 | 67,608 | `50810d60ea4954d0fb7ab925a1dfee1e37dab7b557778ec999e91dc3992fb049` |
| `comp-outdated-robot` | 679 x 679 | 96,814 | `22a66eb77cc3d7678bc6065a1a027257ac9361db8e1c6f0516b7ca99d5a68c0a` |
| `comp-cool-slime` | 411 x 411 | 36,408 | `eb49b4ba57ecc7a1a97c44b76e99f4a661bc4693ce14e94a0e0a658ddc7f533a` |
| `comp-tiny-ufo` | 477 x 477 | 49,516 | `93a1b3fc9f856c50b74ee0df911c08c55b77c50552b6672be87451a7d6b95f01` |

**"Phase III equipment paintings match existing catalog entries and retain transparency": 11 of 12**

| Picture | Size after step A | Bytes | SHA-256 |
|---|---|---:|---|
| `item-helmet-of-selective-hearing` | 591 x 591 | 86,428 | `ce93c9b3375a9bdd9cfb5006aab494f0a6fb26a800e13129917096f7d2ae090d` |
| `item-traffic-cone-of-authority` | 646 x 646 | 61,666 | `eb2a68c6b06899d18792eed8a69d44b093764a92debd5ee428b77b390894cb1d` |
| `item-propeller-cap-of-lift` | 556 x 556 | 68,720 | `dbfb20054b3972440991862b68c50d703f7ec3bd87ab564d9412d818c8381e2c` |
| `item-wizard-hat-of-questionable-origin` | 593 x 593 | 58,500 | `a6cb8e2c49d373589923dc5f6a6ae492522137a62283828434580d1b80f53a99` |
| `item-backpack-of-questionable-organization` | 629 x 629 | 104,582 | `525163c2f4acbcd19fb259eb9230b34c62369dd97a9bdac5f1f3784341ca2048` |
| `item-bow-tie-of-presentation-day` | 618 x 618 | 71,476 | `26260ae8e5cfb36a9d28e698887e328f60f4ee73d5e1de26730f4a53850260b6` |
| `item-necklace-of-the-semicolon` | 673 x 673 | 51,708 | `02f63bc00aebcf865ce34a2adccf5d1293030c8dcf09ab1a9bf889814c37b281` |
| `item-duct-tape-of-questionable-engineering` | 493 x 493 | 68,702 | `e758aa4f497c0e1234a3834bcc22eebcb41a53c889addbc193719fcdf6f8181f` |
| `item-calculator-of-emotional-support` | 624 x 624 | 76,430 | `dd7c229531fb6fb9de15950b564f7e0d98e88f8a330a3c599cd22f91717663d8` |
| `item-floppy-disk-of-ancient-saves` | 596 x 596 | 89,410 | `9d6a046cb5d1dd11a6ad18c00e2b57634803aca709aeec938b0c57dd73e96456` |
| `item-rubber-duck-of-infinite-wisdom` | 519 x 519 | 50,192 | `37a2c92c3d8d7cb3f3476f51e22f0a196be327541e32f5e0231d809642eb8852` |

The twelfth, `item-cape-of-unnecessary-flourish`, stays 768 x 768.

**Not a test, but the same step:** `docs/art-manifest.json` still says 768 x 768 for these 17 pictures. No test compares that today.

## Step A also: the test file of the importer (found while writing this page)
**After step A, 8 of the 25 tests in `tests/art-batch-importer.test.ts` fail.** Neither review nor my earlier rehearsals ran this file after step A.

- **The importer is not the cause, and nothing in the game is wrong.** The tests build their own copy of the state before the step. For the list of small copies (`src/lib/art/thumbs.ts`) they remove the 19 new lines again. But step A also moves one line, `'race-slime-boy'`, into alphabetical order, and the tests do not move it back. So the copy does not start from the right list, and the importer rightly refuses it.
- **The correction is one line in the function `build()` of the test:** move that line back too. Tried in a throwaway copy with steps C and A: 25 of 25 pass. **It is not made here,** because no further importer work is authorized.
- It belongs into the commit of step A, with Kyle's yes for that step. The importer itself stays as it is.

## Step B
No further test needs a change. Measured with all three steps in a throwaway copy.
