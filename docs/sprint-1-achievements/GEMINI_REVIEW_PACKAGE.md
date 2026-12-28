# For the reviewer

Dungeon 404 is a classroom role-playing game for grades 6 to 8. This package **plans** automatic achievements, automatic weeks, available XP, fair class bosses and a roadmap. It contains rules, tests, a simulation, prototypes and documents. **No application code was changed**, because the classroom version it should build on is not independently approved yet.

Start with `docs/sprint-1-achievements/README.md`, then `ACCEPTANCE.md` in the same folder. The rules are in `tests/prepared/achievements/rules.ts` and in `tests/prepared/progression/`.

## Please check

1. **Exactly once:** Can a retry, a second run, an undo, a repeated file or a calendar change give anything twice?
2. **Fairness:** Does any rule treat an absent, excused, new or grade 6 student worse? Does raw XP decide a boss anywhere?
3. **Control:** Can a student cause something that only the teacher should control?
4. **Honesty of the numbers:** Are confirmed facts and assumptions kept apart in `GRADE_FAIRNESS.md`?
5. **Approval table:** Is every requirement exact enough to build?
6. **Roadmap:** Does any step belong into an earlier or later phase?

## Good to know

- Students in the simulation are fictional, with assumed behavior and assumed point values.
- Pages were checked on an emulated iPad, not a physical one.
- `evidence/` holds the test logs.
