# Independent review: approved Bell Work times (P1)

Branch `feature/art-production-and-launch-polish`, compared with the tested checkpoint `912717445dc37c57762bec125be385c0ddb4dcc4`. Fictional people only. Nothing was merged, deployed or run against the hosted database.

## Check the files first
```
shasum -a 256 -c <package>.zip.sha256
shasum -a 256 -c SHA256SUMS
```
The first checks the ZIP. The second checks every file, from inside the unpacked folder.

## Start here
1. `docs/timing-correction/REPORT.md`
2. `CHANGES.patch`: everything since the tested checkpoint
3. `evidence/probe/before.txt` and `after.txt`

## Run it again (disposable local PostgreSQL 17 only)
```
export TEST_DATABASE_URL=postgres://USER@localhost:PORT/postgres
node --experimental-strip-types scripts/full-class/timing-override-probe.mts
node --experimental-strip-types --test tests/approved-times.test.ts
```
ChatGPT Work: please also run your original `timing-override-probe.mts`. It did not reach this workspace.

## Please try to disprove these claims
| Claim | Where to look |
|---|---|
| Equal times never decide that a student follows the class | `approvedTimes`, `moveUnopenedSession` in `src/lib/bell-work/school-day.ts` |
| Every individual time has a recorded approval, saved in the same transaction | `attendanceAction` in `attendance.ts`; search for other writers of `bell_roster` times |
| An approval saved at the same moment as a schedule change is never lost, and nothing deadlocks | lock order in both functions; tests 9 to 12 |
| Ordinary and newly added students still follow the class | tests 2, 4, 11 |
| Opened work, answers, punctuality, XP and audit entries never change | tests 2, 8 |
| No migration was needed or added; no test was weakened | `db/` has no difference; `tests/` only gains one file |

## Please report
- each finding with severity, file, line and how to reproduce it
- one conclusion: approved, approved with corrections, or not approved
