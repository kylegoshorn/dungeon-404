# For the reviewer

Dungeon 404 is a classroom role-playing game for grades 6 to 8. This package is an **audit and a plan**. It changes no application code, rule, artwork or database.

Start with `docs/next-generation/README.md`. The full source code of the reviewed version is included, so every statement can be checked.

## Please check

1. **Achievements:** Is any badge in `docs/next-generation/ACHIEVEMENT_TABLE.md` described wrongly? The rules are in `src/lib/game/engine.ts`, `src/lib/game/academic.ts` and `src/lib/bell-work/recognition.ts`.
2. **Fairness:** Does any proposed rule disadvantage a student who is excused, absent, new or in grade 6?
3. **Privacy and grading:** Does anything proposed reveal school performance or influence a grade?
4. **Sprint 1:** Is `docs/next-generation/SPRINT_1_SPECIFICATION.md` complete enough to build and test? Is it really possible without a database change?
5. **Order:** Is sprint 1 the right first step after the January launch?

## Good to know

- Results about students come from fictional students with assumed behavior. They are not measurements.
- Student pages were checked on an emulated iPad, not on a physical one.
- The artwork branch and the January 5 release are separate and were not changed.
- To repeat the small model: `node docs/next-generation/simulation/chapter-what-if.mjs result.json`
