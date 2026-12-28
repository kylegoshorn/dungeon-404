# Independent review: Bell Work at the opening moment (P1) and the teacher message (P2)

For ChatGPT Work or Gemini. Branch `feature/art-production-and-launch-polish`, compared with `e9fe371df6287c3b75f75beb5ca44b6c7d361677`. This package replaces the one for `52f2adefe30b`, which still had a gap. Fictional people only. Nothing was merged, deployed or run against the hosted database.

## Check the files first
```
shasum -a 256 -c <package>.zip.sha256
shasum -a 256 -c SHA256SUMS
```
The first checks the ZIP. The second checks every file, from inside the unpacked folder.

## Start here
1. `docs/opening-boundary/REPORT.md`
2. `CHANGES.patch`: everything since `e9fe371`
3. `evidence/matrix`: every timestamp change, before (`before-52f2ade.txt`) and after
4. `evidence/before` (`e9fe371`) and `evidence/first-correction`

## Run it again (disposable local PostgreSQL 17 only)
```
npm ci
export TEST_DATABASE_URL=postgres://USER@localhost:PORT/postgres
export NEXT_TELEMETRY_DISABLED=1
node --experimental-strip-types --test tests/opening-matrix.test.ts tests/opening-boundary.test.ts tests/approved-times.test.ts
SRC=$PWD node --experimental-strip-types evidence/opening-boundary.mts
```
Please also run your own original reproduction. The probe in `evidence` was written in this workspace from the description.

## Please try to disprove these claims
| Claim | Where to look |
|---|---|
| The opening and the answers are checked after every lock is held, with the database clock | `moveUnopenedSession` in `src/lib/bell-work/school-day.ts` |
| A class cannot pass its own opening while the change waits for another class | `holdPreparedDays`, `confirmUnopened`; tests 3, 6, 7, 8 |
| Every path that moves prepared Bell Work is covered | search for `update bell_sessions` and `moveUnopenedSession` |
| No combination of opening, deadline and closing changes gets past the opening | `confirmUnopened`, the first comparison in `moveUnopenedSession`; `tests/opening-matrix.test.ts` |
| No deadlock with submissions, attendance, approvals or enrollment | lock order in `server.ts`, `attendance.ts`, `roster.ts`; test 10 |
| The message matches what the student can really do | `approvedTooEarly`, `tooEarlyNotice`; tests 11, 12 |
| No migration, no test weakened, nothing unrelated | `CHANGES.stat.txt`; `tests/` only gains two files |

## Please report
- each finding with severity, file, line and how to reproduce it
- one conclusion: approved, approved with conditions, or not approved. Engineering approval does not authorize a release
