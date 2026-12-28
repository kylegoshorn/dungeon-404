# Independent acceptance instructions

For ChatGPT Work, Gemini or anyone else who checks this package. Use fictional data only. No hosted database is needed.

## Set up

1. Check out the commit named in `PACKAGE_INFO.txt` and run `npm ci`.
2. For the tests with simultaneous requests, start a throwaway PostgreSQL 17: `bash scripts/throwaway-postgres.sh start`. Set `TEST_DATABASE_URL` to the address it prints.

## Check

| # | Check | How | Expected |
|---|---|---|---|
| 1 | Built on the approved commit | `git merge-base HEAD afcb4cb5ff0452150713435bc4cc258a86dcef60` | Prints the same commit |
| 2 | No migration | `git diff --stat afcb4cb HEAD -- db` | Empty |
| 3 | Deployment is off for this branch | `vercel.json` | `"feature/sprint-1-automatic-achievements": false` |
| 4 | The new tests | `node --experimental-strip-types --test tests/achievement-*.test.ts tests/progression-*.test.ts` | 0 failed |
| 5 | The complete suite | `npm test`, with and without `TEST_DATABASE_URL` | 0 failed, counts as in [TEST_RESULTS.md](TEST_RESULTS.md) |
| 6 | Types, lint, build | `npx tsc --noEmit -p .`, `npm run lint`, `npm run build` | No errors, no new findings |
| 7 | The tests notice mistakes | `python3 scripts/qa/deliberate-errors.py rules`, then `plans` and `db` with `TEST_DATABASE_URL` | Every part ends with "0 not caught" |
| 7a | The four defects are gone | `TEST_DATABASE_URL=… node --experimental-strip-types --no-warnings scripts/qa/sprint-1-diagnostics/diagnose.ts` | Every line "as required", 0 expectations not met |
| 7b | The same on the rejected version | Add `D404_ROOT=` with a checkout of `eebb827` | The defects appear |
| 7c | How long a student is held | `scripts/qa/sprint-1-diagnostics/lock-time.ts` | Tens of milliseconds |
| 8 | Pages in a browser | See below | "problems" is empty |
| 9 | Tables match the rules | `node --experimental-strip-types --no-warnings docs/sprint-1-achievements/data/build-tables.ts`, then `git status` | No changed file |

**Browser check:** the header of `scripts/qa/achievements-browser.mjs` explains the settings. `scripts/qa/seed-achievements.ts` fills an empty local database with fictional classes. It has two scenarios, `start` (everything off) and `quarter` (quarterly badges running).

## Questions worth attacking

1. Can any order of award, undo, take back, award by hand and repeated run give a badge or a title twice?
2. Can a student cause an award without real work, for example with blank answers?
3. Does anything change for students, XP, loot or Bell Work while the main switch is off?
4. Can a check run while any student can still hand in Bell Work, or make a student wait?
5. Can a deployment, a visit or a changed calendar start quarterly badges, or can an approval reach another quarter?
6. Does any rule treat an absent, excused, new or grade 6 student worse?
7. Can the typing confirmation add XP, or a repeated import add it twice?
8. Can one teacher see or change another teacher's students?
9. Does any text promise something else than the rule does?
10. Can a teacher cancel a check of another teacher's class?
11. Can the same typing week count twice, or a week of an old quarter get lost?

## Known answers to likely findings

- **A one-letter answer counts as handed in.** The badges say "Taking part", never "good". The order asks not to judge written answers. A review flag holds an answer back.
- **A badge stays after its evidence is undone** until the teacher takes it back. The teacher sees it under "Needs a look".
- **A teacher page reads one setting at most once a minute** while everything is off. It is the only work the feature does then.
- **First Boss Down and Clean Sweep have no rule.** That was ordered.
- **An approved time until tonight postpones all badges until then.** Protecting that student comes first.
- **An approval with the main switch off ends unused at the quarter change.** The page warns about it before.
- **"Few answers" still uses one third,** but only to show the hint.
- **`tests/prepared/progression/` holds rules of later sprints.** The application does not import them. Their tests are part of `npm test`.
- **`npm run build` rewrites three generated artwork files** (`docs/character-phase-2/review-bundle.json`, `public/art-studio.css`, `public/art-studio.js`). It did so before this branch too. They were restored and are not part of the change.
