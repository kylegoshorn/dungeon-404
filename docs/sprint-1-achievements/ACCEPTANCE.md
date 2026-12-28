# Independent acceptance instructions

For ChatGPT Work, Gemini or anyone else who checks this package. Use fictional data only. No hosted database is needed.

## Set up

1. Check out the commit named in `PACKAGE_INFO.txt` and run `npm ci`.
2. Optional, for the lock test: start a throwaway PostgreSQL 17 with `bash scripts/throwaway-postgres.sh start` and set `TEST_DATABASE_URL` to the address it prints.

## Check

| # | Check | How | Expected |
|---|---|---|---|
| 1 | No application code changed | `git diff --stat 9f1722b HEAD -- src db public` | Empty |
| 2 | Deployment is off for this branch | `vercel.json` | `"feature/achievements-that-run-themselves": false` |
| 3 | The prepared rules hold | `node --experimental-strip-types --test tests/prepared/achievements/*.test.ts` | 42 tests, 0 failed. Without PostgreSQL one is skipped |
| 4 | The existing application still passes | `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` | No failures, no new findings. One name test can fail by chance, see [TEST_RESULTS.md](TEST_RESULTS.md) |
| 5 | The simulation repeats | `node --experimental-strip-types --no-warnings docs/sprint-1-achievements/simulation/three-grade-simulation.mjs 6-planned out.json` | An average student ends near 653 XP |
| 6 | Tables match the rules | `node --experimental-strip-types --no-warnings docs/sprint-1-achievements/data/build-tables.ts`, then `git status` | No changed file |

## Questions worth attacking

1. Can any order of award, undo, revoke and repeated run give a badge or a title twice?
2. Can a student cause an award without real work, for example with empty answers?
3. Does any rule treat an absent, excused, new or grade 6 student worse?
4. Can the twelve start in a quarter that was already running when Kyle approved them?
5. Does any text reveal a grade or suggest that a badge is one?

## Known answers to likely findings

- **An empty or one-letter answer counts as handed in.** The badges say "done", never "good". A review flag holds the answer back.
- **A badge stays after its evidence is undone**, until the teacher takes it back. This is intended.
- **The prepared tests are not part of `npm test` yet.** They describe code that is not in the application.
- **`npm run build` rewrites three generated artwork files** (`docs/character-phase-2/review-bundle.json`, `public/art-studio.css`, `public/art-studio.js`). It did so before this branch too. They were restored and are not part of the change.
