# Independent acceptance instructions

For ChatGPT Work, Gemini or anyone else who checks this package. Use fictional data only. No hosted database is needed.

## Set up

1. Check out the commit named in `PACKAGE_INFO.txt` and run `npm ci`.
2. Optional, for the lock tests: start a throwaway PostgreSQL 17 with `bash scripts/throwaway-postgres.sh start` and set `TEST_DATABASE_URL` to the address it prints.

## Check

| # | Check | How | Expected |
|---|---|---|---|
| 1 | No application code changed | `git diff --stat 9f1722b HEAD -- src db public scripts` | Empty |
| 2 | Earlier checkpoint preserved | `git merge-base --is-ancestor cc376b2 HEAD && echo yes` | yes |
| 3 | Deployment is off for this branch | `vercel.json` | `"feature/achievements-that-run-themselves": false` |
| 4 | The prepared rules hold | `node --experimental-strip-types --test tests/prepared/achievements/*.test.ts tests/prepared/progression/*.test.ts` | 84 tests, 0 failed. Without PostgreSQL one is skipped |
| 5 | The existing application still passes | `npm test`, `npx tsc --noEmit -p .`, `npm run lint`, `npm run build` | No failures, no new findings. One name test can fail by chance, see [TEST_RESULTS.md](TEST_RESULTS.md) |
| 6 | The simulation repeats | `node --experimental-strip-types --no-warnings docs/sprint-1-achievements/simulation/quarter-simulation.ts`, then `git status` | No changed file |
| 7 | Tables match the rules | `node --experimental-strip-types --no-warnings docs/sprint-1-achievements/data/build-tables.ts`, then `git status` | No changed file |

## Questions worth attacking

1. Can any order of award, undo, revoke and repeated run give a badge or a title twice?
2. Can a student cause an award without real work, for example with empty answers?
3. Does any rule treat an absent, excused, new or grade 6 student worse?
4. Can a calendar correction, a snow week or an override skip, repeat or double-reward an adventure week?
5. Can loading a gradebook file twice, or a corrected grade, book XP twice?
6. Can a grade win a boss more easily because it has more points?
7. Does any text call ungraded work failed, reveal a grade or suggest that a badge is one?
8. Is every number in [GRADE_FAIRNESS.md](GRADE_FAIRNESS.md) correctly marked as confirmed or assumed?

## Known answers to likely findings

- **An empty or one-letter answer counts as handed in.** The badges say "done", never "good". A review flag holds the answer back.
- **A badge stays after its evidence is undone**, until the teacher takes it back. This is intended.
- **Steady Quarter is harder in grade 6** in the simulation. The approval table says so and offers a smaller goal. It is Kyle's decision.
- **The prepared tests are not part of `npm test` yet.** They describe code that is not in the application.
- **The two draft tables exist only inside the tests.** There is no migration file.
- **`npm run build` rewrites three generated artwork files** (`docs/character-phase-2/review-bundle.json`, `public/art-studio.css`, `public/art-studio.js`). It did so before this branch too. They were restored and are not part of the change.
