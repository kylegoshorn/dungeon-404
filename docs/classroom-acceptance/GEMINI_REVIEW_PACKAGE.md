# Independent review: classroom acceptance and polish

Please review branch `feature/classroom-acceptance-polish` against the approved checkpoint `b8ba79e8c4aa128cbe609f5ad0ab5723731714df`.
Everything here uses fictional students. Nothing was merged, deployed or run against the hosted database.

## Check the files first
```
shasum -a 256 -c <package>.zip.sha256     # the ZIP
shasum -a 256 -c SHA256SUMS               # every file, from inside the unpacked folder
```

## Start here
1. `docs/classroom-acceptance/ACCEPTANCE_REPORT.md`: issues, causes, commits and results
2. The patch of all changes since the checkpoint
3. `evidence/`: test, browser, rehearsal and build logs

## Please try to disprove these claims
| Claim | Where to look |
|---|---|
| A late revision never changes an on-time first submission, in any screen, count or export | `src/lib/bell-work/punctuality.ts`, `src/lib/grading/`, `tests/punctuality.test.ts`, `tests/bell-work.test.ts` |
| A student approved during the window gets Bell Work; other classes and closed windows are unaffected | `src/lib/bell-work/roster.ts`, `tests/bell-eligibility.test.ts` |
| One tap in Teach Live does what the mode says, once, and can be undone | `src/app/teacher/teach-live/`, `scripts/qa/teach-live-browser.mjs` |
| The Live Checkpoint never reveals the answer early, and the projector graph names nobody | `src/app/api/checkpoint/`, `src/lib/cfu/` |
| Typed names cannot expose or collide with another student | `src/lib/intake/crawler-name.ts`, `tests/crawler-progression.test.ts` |
| Portrait borders and backgrounds cannot affect loot, XP or prices | `src/lib/art/customize.ts`, `tests/crawler-looks.test.ts` |
| The rehearsal clock cannot run in production, and moving it changes no records | `src/lib/rehearsal/clock.ts`, `src/app/api/rehearsal/clock/`, `tests/rehearsal-clock.test.ts` |
| Secure sign-in cookies were not weakened | `src/lib/auth.ts` (unchanged on this branch) |
| The Gemini step stays manual, with no names in the workbook | `src/lib/grading/gemini.ts`, `scripts/qa/weekly-grading-browser.mjs` |
| No migration was added; 100–102 are unchanged | `db/migrations/` |

## Please report
- each finding with severity, file, line and how to reproduce it
- which claims you confirmed by reading code, and which only from the logs
- one conclusion: approved, approved with corrections, or not approved

Physical iPad, projector and school Wi‑Fi checks have not been repeated on this branch. Production needs the teacher's separate authorization.
