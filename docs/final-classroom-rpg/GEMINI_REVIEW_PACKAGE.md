# Independent review: final classroom and RPG experience

Please review branch `feature/final-classroom-rpg-experience` against the approved checkpoint `b6bdb1545386c668bfbeef021486a08e656cce66`.
Everything here uses fictional students. Nothing was merged, deployed or run against the hosted database.

## Check the files first
```
shasum -a 256 -c <package>.zip.sha256     # the ZIP
shasum -a 256 -c SHA256SUMS               # every file, from inside the unpacked folder
```

## Start here
1. `docs/final-classroom-rpg/REPORT.md`: what changed, causes, results, limitations
2. `CHANGES.patch`: every change since the checkpoint
3. `evidence/`: test, browser, rehearsal, audit and build logs

## Please try to disprove these claims
| Claim | Where to look |
|---|---|
| The weekly export needs no grading policy and creates no grading records | `src/lib/bell-work/weekly-export.ts`, `tests/weekly-export.test.ts` |
| The workbook contains no name, username or account ID; references are random; the key is a separate file | same files, `scripts/qa/rpg-experience-browser.mjs` |
| A student answer that looks like a formula stays text in Excel | `src/lib/sheets/`, `tests/weekly-export.test.ts` |
| A teacher can export only classes they manage, and get back only keys they may see | `src/app/actions/bell-export.ts`, `weekly-export.ts` |
| A confirmed race cannot be changed by the student until the next quarter, by any route | `src/lib/game/race-lock.ts`, `src/lib/game/engine.ts`, `tests/race-lock.test.ts` |
| Every race totals 30, and attributes affect nothing but display | `src/lib/ascension/race-attributes.ts`, `tests/race-attributes.test.ts` |
| Stat points cannot be spent twice, lost by an XP correction, or paid twice | `src/lib/ascension/`, `tests/ascension-*.test.ts` |
| One rating per student; none accepted after voting closes | `src/lib/broadcast.ts`, `tests/broadcast.test.ts` |
| Skip, rapid taps and lost connections never grant an item twice or trap the screen | `src/lib/loot/flow.ts`, `tests/loot-flow.test.ts` |
| Bell Work punctuality and the 5 XP rule did not change | `src/lib/bell-work/`, `tests/punctuality.test.ts`, `tests/bell-work.test.ts` |
| No migration was added; 100–102 are unchanged | `db/migrations/` |

## Please report
- each finding with severity, file, line and how to reproduce it
- which claims you confirmed by reading code, and which only from the logs
- one conclusion: approved, approved with corrections, or not approved

Physical iPad, projector and school Wi‑Fi checks have not been done on this branch. Production needs the teacher's separate authorization.
