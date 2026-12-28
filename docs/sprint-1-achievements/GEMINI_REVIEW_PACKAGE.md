# For the reviewer

Dungeon 404 is a classroom role-playing game for grades 6 to 8. This package **prepares** automatic and quarterly achievements. It contains rules, tests, a simulation, prototypes and documents. **No application code was changed**, because the classroom version it should build on is not independently approved yet.

Start with `docs/sprint-1-achievements/README.md`, then `ACCEPTANCE.md` in the same folder. The rules are in `tests/prepared/achievements/rules.ts`, the twelve proposals in `chapter.ts` next to it.

## Please check

1. **Exactly once:** Can a retry, a second run, a manual award or an undo at the wrong moment give a badge or title twice?
2. **Fairness:** Does any rule treat an absent, excused, new or grade 6 student worse?
3. **Control:** Can a student cause a badge that only the teacher should control?
4. **Quarter boundary:** Can the twelve start without approval, or in a quarter that is already running?
5. **Specification:** Is `SPECIFICATION.md` complete enough to build without a database change?

## Good to know

- Students in the simulation are fictional, with assumed behavior.
- Pages were checked on an emulated iPad, not a physical one.
- `evidence/` holds the test logs.
