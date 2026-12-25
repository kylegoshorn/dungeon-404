# Independent review: reliability and launch readiness

Please review branch `feature/art-production-and-launch-polish` against the approved commit `9f1722bddd315a9dd3ab03c528356fe7df68f74f`.
Everything uses fictional people. Nothing was merged, deployed or run against the hosted database.

## Check the files first
```
shasum -a 256 -c <package>.zip.sha256
shasum -a 256 -c SHA256SUMS
```
The first checks the ZIP. The second checks every file, from inside the unpacked folder.

## Start here
1. `docs/launch-readiness/REPORT.md`: seven corrections, results, limits
2. `CHANGES.patch`: every code change since the approved commit
3. `evidence/full-class/RESULTS.md`: expected and actual counts
4. `docs/launch/9_PRODUCTION_PREPARATION.md`: the short runbook, and the long one it points to
5. `evidence/`: logs and screenshots

## Please try to disprove these claims
| Claim | Where to look |
|---|---|
| Bell Work moves only when it has not opened and has no answer; a student's own approved time never moves | `moveUnopenedSession` in `src/lib/bell-work/school-day.ts`, `tests/delay-after-confirm.test.ts` |
| A move cannot collide with a submission or an approval at the same moment | the same function, `submitBell` in `server.ts`, `roster.ts` |
| Early input is kept without sending or storing it anywhere, and never on sign-in fields | `src/components/early-input.tsx` |
| Error pages and messages show no technical details | `src/lib/action-error.ts`, `src/components/page-problem.tsx` |
| Project Help still counts separate presses separately | `src/lib/game/help.ts`, `tests/project-help-repeat.test.ts` |
| Approved artwork cannot be overwritten | `scripts/premium/equip-import.py`, `tests/art-importer.test.ts` |
| No migration, item, price, odd or rule changed | `db/`, `src/lib/content/`, `src/lib/loot/` have no difference |
| Backup and migration scripts are unchanged | `scripts/hosted-upgrade-launch.sh`, `scripts/d404-backup.sh`, `scripts/d404-restore-gate.sh` have no difference |
| The short runbook skips no safety check of the long one | compare the two |
| No test was weakened | the `tests/` and `scripts/qa/` part of `CHANGES.patch` |

## Please report
- each finding with severity, file, line and how to reproduce it
- which claims you confirmed by reading code, and which only from the logs
- one conclusion: approved, approved with corrections, or not approved

Not done, and not claimed: physical iPad, projector and school Wi-Fi checks; real fitted paintings; hosted capacity.
