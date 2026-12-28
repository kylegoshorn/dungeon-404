# Corrected artwork importer: review brief, December 28, 2026

> **Continued on December 28:** the independent review confirmed both corrections below and found one more fault, in the recovery journal. That correction has its own brief: [importer-p2-journal/README.md](../importer-p2-journal/README.md). The importer described here has changed since then.

**Please check only this correction.** The visual acceptance of the 140 designs is complete and does not need to be repeated: no picture was changed.

Affected tool: `scripts/premium/integrate-collectibles.py`, steps C (portraits, auras) and A (collectibles). It is a tool for a developer. The website does not contain it, and nothing was put into the game.

## The two faults, reproduced first
| Reported | Reproduced with the old importer (`f848b6f`) | Cause |
|---|---|---|
| Pictures are partly replaced when a later one is wrong | 2 files changed in step C, 70 in step A, then it stopped | It checked and wrote one picture after the other |
| With the plan missing, exchanged artwork is accepted | The frogfolk girl was installed as the lizardfolk girl, "7 pictures", exit 0 | Without the plan, every check was skipped |

Eight related cases were tested too. **Old importer: 0 of 10 safe** ([before.txt](before.txt)). **Corrected importer: 10 of 10 safe** ([after.txt](after.txt)).

**An honest limit:** the reviewer's evidence archive (`20f7a75d…`) did not reach this workspace. So these are my own reproductions of the two described faults, not the reviewer's original scripts. Please run the original scripts once against the corrected importer.

## How it works now
| Phase | What happens | If something is wrong |
|---|---|---|
| **1. Preflight** | The whole plan, Kyle's approvals, the audit, the inventory, every painting (checksum, format, size, weight, transparency) and every file that would be replaced. Nothing is written | Refused. Nothing changed |
| **2. Preparation** | Pictures, small copies and the list `thumbs.ts` are made in the temporary folder of the computer. Each finished file has to have the checksum of the plan | Refused. Nothing changed |
| **3. Safety copy** | Originals, new files and a journal are saved in `.art-import/` and forced onto the disk | Folder removed. Nothing changed |
| **4. Installation** | One file after the other is exchanged in a single move. Then all checksums are read again. Only then the step counts as done | Every file is put back at once, also after Ctrl+C |
| **5. After a power cut** | `.art-import/` is still there. Every new start is refused until `--recover` | `--recover` puts the originals back, or tidies up if the step was finished. It can be interrupted too and started again |

- **One at a time.** The system locks the project folder for one run and opens it when that run ends or dies.
- **One moment is not hidden:** between a power cut and `--recover`, the game folder can hold a mix of old and new files. Nobody can prevent that with files that are exchanged one by one. The importer knows it, refuses to continue, and takes it back. The mix cannot reach students by itself, because a release is made from a commit.
- **Recovery does not guess.** If a saved original is damaged, a file was changed by something else, or the project is at another commit, it touches nothing and says why.
- **Still refused:** `main` and `master`, unsaved changes in `public/` or `src/`, now also in `art-production/`.
- **Not possible this way:** seasons, wide backgrounds, fitted equipment, unfinished collectibles, any picture without Kyle's yes, any path outside the 84 files of the two steps, links.

The exact files of both steps are in `art-production/integration-plan.json`. That file, the approvals and all pictures are unchanged since `f848b6f`.

## Tests
`tests/art-batch-importer.test.ts`, 18 tests, each in its own throwaway git project.

| Asked for | Test |
|---|---|
| Missing, malformed, incomplete plan | "a missing, damaged or incomplete plan is refused" (14 cases) |
| Missing approval records | "without a complete yes from Kyle, or when the records disagree" (8) |
| Modified artwork, frogfolk and lizardfolk exchanged | "changed or exchanged paintings are refused" (7) |
| Format, size, weight, transparency | "a wrong format, size, weight or background is refused" (5) |
| Wrong replacement targets, a later wrong file leaves earlier ones alone | "a file in the game that nobody reviewed is never replaced" (6) |
| Double or invalid entries, unexpected paths, links | "double or wrong names, foreign paths and links are refused" (19) |
| Seasons and other deferred artwork refused | "seasons, wide backgrounds and fitted equipment cannot come in this way" |
| Failed small copies | "a small copy that fails or comes out different stops everything" (4) |
| Failure during installation | "an error at any moment of the installation takes everything back at once": each write, move and disk step fails once |
| Interruption and recovery | "killed at every single step on the disk": a real SIGKILL before each of about 85 disk steps, and again during recovery. Also step A, killed after 40 of 75 files |
| Recovery with damaged records | "recovery touches nothing when the saved files, the journal or the game do not fit" (8) |
| Two at the same time | "only one works, the other is refused and disturbs nothing" |
| Exact approved checksums, safe repetition, 22 unfinished collectibles untouched | "the whole step is installed with exactly the approved checksums, in both orders, and doing it again changes nothing" |
| Dry run changes nothing | "without --write nothing is written, not even a new time on a file" |
| Step B protections | `tests/art-importer.test.ts`, unchanged. `equip-import.py` is unchanged |
| 140 designs, 230 files, 22 unfinished | "the approved pictures in this project are the ones in the inventory" |

If Pillow on a computer writes other small copies than the approved ones, 17 of the 18 tests are skipped with that reason, because the importer rightly refuses to work there.

## Results
PostgreSQL 17.12, Node 22.24, fictional data, throwaway databases and folders.

| Check | Tests | Passed | Failed | Skipped | Cancelled | To-do |
|---|---:|---:|---:|---:|---:|---:|
| New importer tests | 18 | 18 | 0 | 0 | 0 | 0 |
| Artwork branch, all tests, run from an unpacked package | 756 | 726 | **0** | 22 | 0 | 8 |
| Copy of the classroom release with steps C and A, all its tests | 1,295 | 1,262 | **3** | 22 | 0 | 8 |

- **The 3 failures are the older picture tests** in "Remaining findings". Without the steps, both test files pass (8 of 8). No test of Bell Work, Morning Setup, deadlines, submissions, punctuality, XP, sign-in or enrollment failed.
- The 22 skipped tests are speed measurements that have to be switched on. The 8 to-do tests need a real iPad, a school laptop or a hosted system.

| Check | Result |
|---|---|
| Negative cases | Old importer 0 of 10 safe, corrected 10 of 10 |
| Ten deliberate faults in the importer | The new tests notice all ten |
| Steps C, A, B in a clone | 9, 74 and 180 pictures, all exactly as planned. Artwork tests 38 of 38 after each step. Each step taken back alone, then all: exactly as before |
| Steps C and A on a copy of `afcb4cb` | 9 and 75 files, exactly the checksums of the plan. The only program file is `thumbs.ts`. Taken back: exactly as before |
| Approved artwork | 230 of 230 checksums right. Nothing in `art-production`, `public`, `src` or `db` changed since `f848b6f` |
| 22 unfinished collectibles | None is in the plan, none was touched |
| TypeScript, lint, production build | No errors, no new findings, passed (telemetry off) |

**First failures, kept in the evidence:** two of the 18 new tests failed in their first run because of faults in the tests themselves. The first TypeScript run in the working folder failed on leftover build files of another branch; a clean clone has no errors. The full run of the artwork branch used commit `69c9e91`; only documents changed after it.

## Check it yourself
Needs Node 22, git, Python 3 with Pillow 13.0.0 (libwebp 1.6.0) and NumPy, on macOS or Linux. Fictional data only. Everything runs in throwaway copies. In a clone of the repository:

```bash
git checkout feature/premium-art-production-marathon && npm ci
python3 scripts/qa/importer-negative.py f848b6fa7b5bbd34650e5821bf1208bd94931df8   # the old importer: 0 of 10 safe
python3 scripts/qa/importer-negative.py HEAD                                       # the corrected one: 10 of 10 safe
node --experimental-strip-types --test tests/art-batch-importer.test.ts tests/art-importer.test.ts tests/art-production.test.ts tests/premium-collections.test.ts
bash scripts/premium/integration-rehearsal.sh /tmp/d404-rehearsal                  # steps C, A, B in a clone
bash scripts/qa/importer-classroom-copy.sh /tmp/d404-classroom                     # steps C and A on a copy of the classroom release
```

**To accept or refuse, please answer:**
1. Do your original negative tests leave every file of the game unchanged now?
2. Kill a run with `kill -9` at a moment of your choice. Is the next start refused, and does `--recover` bring back every original?
3. Can you get any file into the game that is not in the plan with its checksum?
4. Did anything outside the importer, its tests and documents change? `git diff --stat f848b6f HEAD`

## Remaining findings
| Severity | Finding |
|---|---|
| P0, P1, P2 in the importer | None known |
| **New, before step C or A** | Three older tests still describe the old pictures and stop after the steps: one after C, two after A. The pictures are exactly the approved ones, and without the steps these tests pass. The earlier rehearsal ran only the artwork tests and did not show this. Not changed here, because it belongs to the integration. Details: `docs/art-marathon/INTEGRATION_PLAN.md`, "Found on December 28" |
| P3, kept as it is | 14 small pixel-difference flags on two evolved Slimes, without a visible defect |
| P3, kept as it is | One season thumbnail is above the 60 KB goal, within the 80 KB limit |
| P3, corrected in this package | Documents that tests read were missing in the last package. They are all in this one now |
| P3, new, by design | A picture approved later cannot use this importer until the plan writer is extended (see INTEGRATION_PLAN.md) |
| Open | Nobody has seen the artwork on a real iPad |

## State of the steps
| Step | State |
|---|---|
| C, A | Artwork approved. Waits for the check of this correction, then for Kyle's separate yes |
| B | Approved with conditions. Needs its own yes |
| D, E | Deferred |
| Human skin tones | Approved as a design. Building them is not authorized |

The classroom release `afcb4cb5ff0452150713435bc4cc258a86dcef60` was only read and copied, never changed.
