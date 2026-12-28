# The approved classroom version this sprint is built on

**Base: `afcb4cb5ff0452150713435bc4cc258a86dcef60`, independently accepted on December 27, 2026.** You named this commit in the implementation order.

## Checked before the first change

A separate, unchanged copy of the approved commit was tested first:

| Check on the unchanged base | Result |
|---|---|
| Complete regression suite, PostgreSQL 17 | 1,295 tests: 1,265 passed, **0 failed**, 22 skipped, 8 open |
| Complete regression suite, in memory | 1,157 tests: 1,054 passed, **0 failed**, 95 skipped, 8 open |
| TypeScript | 0 errors |
| Lint | No new findings, 216 known ones |

The acceptance record names 608 tests. That is another selection than the complete suite here. In both, nothing failed.

## Branches

| | |
|---|---|
| New development branch | `feature/sprint-1-automatic-achievements`, starts at exactly the approved commit |
| Automatic deployment | Off for this branch, in `vercel.json` |
| Preparation branch `feature/achievements-that-run-themselves` | Unchanged at `70b0efc88bfb16bff45282c6ab41aafd5ce6d5b7` |
| January release branch | Read only, not changed |
| Audit checkpoint `a98b85a689bd7f7e19593a7d532251a1d2244488` | Unchanged |
| Artwork checkpoint `f848b6fa7b5bbd34650e5821bf1208bd94931df8` | Unchanged, not part of this branch |

## What was brought over from the preparation

Specifications, rules, tests, simulation and prototypes. **No application code:** the preparation branch started at an older classroom version, so only its documents and test folders were copied.
