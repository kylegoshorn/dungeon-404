# Corrected recovery journal: review brief, December 28, 2026

> **Approved by the independent review on December 28, 2026:** [record and evidence](../acceptance/README.md). Found afterwards: this correction's own test file needs one changed line when step A is carried out ([details](../acceptance/PICTURE_TESTS.md)). The importer is not affected.

**Please check only this correction.** The two earlier corrections, the 140 designs and the classroom release are already accepted. No picture was changed, and nothing was put into the game.

| | |
|---|---|
| Reviewed before | `92142007cab28e62a8a6835edbc1f383c4d15e2b` |
| Functional correction | `1f1f04a`: `scripts/premium/integrate-collectibles.py`, its tests and two diagnostic scripts |
| Later commits | Documents only |

## The fault, reproduced first
| Reported | Reproduced with `9214200` | Cause |
|---|---|---|
| **A.** One entry removed from the journal | "8 files were put back", the ninth stayed replaced, journal and saved originals deleted | Recovery took the journal as the complete list |
| **B.** An entry added for a picture outside the plan | `race-robot-boy.webp` was replaced, exit 0 | An entry only had to look like a picture path with a checksum |

Eight related cases were tested as well. **Before: 4 of 10 safe** ([before.txt](before.txt)). **After: 10 of 10 safe** ([after.txt](after.txt)). The ten cases of the first correction are still 10 of 10 safe ([first-ten-cases-again.txt](first-ten-cases-again.txt)).

## The reviewer's original script
The evidence archive (SHA-256 `ce9fb472…`, matches) arrived after the correction was finished. Its script `independent-probe.py` was then run **unchanged**:

| | `9214200` | Corrected importer |
|---|---|---|
| Whole log | The same as the reviewer's own, except for the picture that the script picks for case B | |
| Undamaged journal after a real SIGKILL | All 9 originals back | All 9 originals back |
| **A.** Last entry removed | Exit 0, "8 files were put back", one file stays replaced, `.art-import` deleted | **Exit 1**, "Step C has 9 files, the journal has 8". Nothing touched, journal and all 9 saved originals still there |
| **B.** Journal made by hand for a picture outside the plan | Exit 0, the picture is overwritten | **Exit 1**, nothing touched, the folder still there |
| Exchanged picture and missing plan (first correction) | Refused, 0 files changed | Refused, 0 files changed |

- For case A, the script prints "changed 9 paths" with the corrected importer. It compares with the state **before** the interrupted installation. The nine files are the ones that were replaced before the SIGKILL. The refused recovery changed none of them.
- For case B, the script writes a journal in the old form, and the corrected importer refuses that form alone. So the same case was also run with every new field right (version, plan checksum, count), in three variants up to a complete list of nine entries. **All three are refused**, because the entries are not the ones of the plan.

Everything is in the package: `evidence/independent-review/`. The archive of the first review never arrived. This script repeats both faults of that review too.

## How recovery works now
**It does not believe the journal.** It reads the plan from the saved commit and works out which journal belongs to the step. The journal has to be exactly that one.

| Checked before the first write | |
|---|---|
| Plan | The file in the folder is the same as in the saved commit, and valid as a whole |
| Journal belongs to | This version of the program, step C or A, this commit, the SHA-256 of this plan |
| Entries | Exactly 9 (C) or 75 (A), each at its place, with the path and both checksums of the plan. Nothing missing, added, double, exchanged or in another order |
| Saved originals | Exactly the expected set. Every one is read and compared with the checksum of the plan, also those that are not needed |
| Pictures in the game | Each is the original, the approved new one, or missing. Anything else is refused |
| Other steps | No file of another step differs from the saved commit |

- **If anything differs:** no file of the game is touched. The journal and the saved originals stay exactly as they are.
- **If everything fits:** the originals are put back one by one. Then every file of the step is read again. Only if all are right, the journal folder is removed.
- **Tidying up after a finished step** goes through the same checks. The mark "finished" is not believed: every file has to be the approved one. A half step marked as finished is refused.
- **Interrupted recovery:** simply start it again. The saved originals are only removed at the very end.
- **No journal at all:** the folder is only removed if the game is as in the saved commit, or one step is completely in it.
- **Found along the way:** if the disk is full during recovery, there is a clear message now. Nothing is lost, and the next try finishes it.

What to do when `--recover` refuses: `docs/art-marathon/INTEGRATION_PLAN.md`, "When `--recover` refuses".

## What it trusts, and what it cannot protect against
| Trusted | Meaning |
|---|---|
| The saved commit and git | The plan comes from there. Whoever can write commits can write another plan |
| The program itself, Python, Pillow | Whoever changes the program changes the checks |
| The computer and its user | Someone with the same rights can change any file directly, without this program |

- The journal has no signature. A signature would need a key on the same computer and would add nothing against that person.
- **The one thing that is not in the plan:** the rights of a file (such as 644). They have to be the same in the journal and on the saved original. Someone who changes both can give a picture other rights, not another content.
- Between the checks and the exchange there is a short moment. The importer's lock stops a second importer, not another program.
- After a power cut and before `--recover`, the folder can hold a mix of old and new files, as before.

So this protects against damage, mistakes and a changed journal. It is not a protection against an attacker who controls the computer.

## Tests
`tests/art-batch-importer.test.ts`: 25 tests. Eight are new; they replace one recovery test of the last version and contain all of its cases.

| Asked for | Where |
|---|---|
| First, middle, last entry missing | "a journal with missing, added, double, exchanged or reordered entries", steps C and A, with every file replaced and with half a step |
| Entries outside the plan, double, other target | The same test, 8 cases for each step |
| Wrong original or replacement checksum, other order or index | The same test, 9 cases for each step |
| Damaged or missing saved originals | "a journal of another commit, step or plan, and damaged saved originals", 6 cases for each step |
| Wrong commit, step or plan | The same test, 14 cases for each step |
| False "finished" mark, incomplete journal while tidying up | "the mark finished is not believed", 10 cases for each step |
| SIGKILL during recovery | "killed at every single step on the disk", and `scripts/qa/importer-kill-repeat.py` |
| Repeated recovery | In every refused case, `--recover` runs twice, then both steps are tried, then the undamaged journal has to bring everything back |
| Steps C and A kept apart | "step A in the game, step C interrupted", and two cases with a complete journal of the other step |
| Two at the same time | "only one works, the other is refused and disturbs nothing" |
| Recovery with an undamaged journal | After every refused case, and "step A, killed in the middle" |

## Results
Node 22.24, fictional data, throwaway folders and databases.

| Check | Tests | Passed | Failed | Skipped | Cancelled | To-do |
|---|---:|---:|---:|---:|---:|---:|
| Importer tests, run three times in a row | 25 | 25 | 0 | 0 | 0 | 0 |
| Artwork, characters, collection and Ascension: 32 test files, with the importer tests | 183 | 179 | 0 | 4 | 0 | 0 |
| The two files with the 4 skipped tests, on PostgreSQL 17.12 | 25 | 25 | 0 | 0 | 0 | 0 |
| Older picture tests on a copy of the classroom release: today / after C / after C and A | 8 | 8 / 7 / 5 | 0 / 1 / 3 | 0 | 0 | 0 |

**Power cuts:** 360 rounds with the real program, killed from outside with SIGKILL. 306 hit the installation, and 259 of these left it half done. The recovery itself was killed 312 more times. **No round ended with a mix of old and new files.** The importer tests also kill it before each single disk step.

| Check | Result |
|---|---|
| The reviewer's original script | Both failures reproduced on `9214200`, both refused now. Details above |
| Twelve deliberate faults in the new checks | The tests notice all twelve |
| Steps C, A, B in a clone | All files exactly as planned, artwork tests 38 of 38 after each step, everything taken back exactly |
| Steps C and A on a copy of `afcb4cb` | 9 and 75 files, exactly the plan, taken back exactly |
| The manual way out in the guide | Done twice in a copy, also with all 75 files of step A exchanged. No difference to the saved commit afterwards |
| Approved artwork | 140 designs, 230 of 230 checksums right. Nothing in `art-production`, `public`, `src` or `db` changed since `f848b6f` |
| TypeScript, lint, production build | No errors, no new findings, passed (telemetry off) |

**First failures, kept in the evidence:** the new tests needed three runs until all passed. One old test expected the earlier wording of a refusal. Two new cases expected another reason than the importer gave, because a stricter check came first. The importer refused correctly each time. The first version of the power cut script rarely hit the exchange itself, so it was aimed better.

**Not repeated:** the whole test suite of the website (756 tests, 0 failed, at `69c9e91`). No file of the website changed since then.

## Check it yourself
Needs Node 22, git, Python 3 with Pillow 13.0.0 (libwebp 1.6.0) and NumPy, on macOS or Linux. Everything runs in throwaway copies. In a clone of the repository:

```bash
git checkout feature/premium-art-production-marathon && npm ci
python3 scripts/qa/importer-journal-negative.py 92142007cab28e62a8a6835edbc1f383c4d15e2b   # before: 4 of 10 safe
python3 scripts/qa/importer-journal-negative.py HEAD                                       # now: 10 of 10 safe
python3 scripts/qa/importer-kill-repeat.py 60                                              # 60 power cuts for each step
node --experimental-strip-types --test tests/art-batch-importer.test.ts tests/art-importer.test.ts tests/art-production.test.ts tests/premium-collections.test.ts
```

**To accept or refuse, please answer:**
1. Does your script `independent-probe.py` give you the same result against this commit?
2. Can you change a real journal in any way, so that `--recover` succeeds and a file is wrong?
3. Does an undamaged journal bring back every original, also after the recovery itself was killed?
4. Did anything besides the importer, its tests, its diagnostic scripts and documents change? `git diff --stat 9214200 HEAD`

## Remaining findings
| Severity | Finding |
|---|---|
| P0, P1, P2 in the importer | None known |
| Before step C or A | Three older picture tests still describe the old pictures: 8 of 8 pass today, 7 of 8 after C, 5 of 8 after C and A. As ordered, not changed now. They are updated in the step itself, with the exact approved checksums and sizes, and none is removed or weakened |
| P3, kept as it is | 14 small pixel-difference flags on two evolved Slimes. One season thumbnail above 60 KB, within the 80 KB limit |
| P3, by design | A picture approved later needs a small extension of the plan writer first |
| Open | Nobody has seen the artwork on a real iPad |

Steps C, A and B each still need Kyle's own yes. D and E are deferred. Human skin tones are not authorized.
