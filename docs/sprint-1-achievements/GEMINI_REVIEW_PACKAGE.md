# For the reviewer

Dungeon 404 is a classroom role-playing game for grades 6 to 8. This package **builds** automatic achievements on the approved classroom version `afcb4cb5ff0452150713435bc4cc258a86dcef60`. Everything starts switched off. There is no migration.

Start with `docs/sprint-1-achievements/README.md`, then `ACCEPTANCE.md` in the same folder.

| Where | What |
|---|---|
| `src/lib/achievements/rules.ts`, `texts.ts`, `weeks.ts` | Requirements and student texts, no database |
| `src/lib/achievements/evidence.ts` | Which records count |
| `src/lib/achievements/engine.ts` | Awards, exactly once |
| `src/lib/achievements/catch-up.ts` | When a class is checked |
| `src/lib/achievements/control.ts`, `typing.ts`, `settings.ts` | Switches, corrections, weekly typing |
| `src/app/crawler/achievements`, `src/app/teacher/achievements` | The two pages |
| `tests/achievement-*.test.ts` | Tests of all of this |

## Please check

1. **Exactly once:** Can a retry, a second run, an undo or a simultaneous request give anything twice?
2. **Off means off:** Does anything change while the switches are off?
3. **Bell Work:** Can a check run while Bell Work is open for any class, or change its times?
4. **Fairness:** Does any rule treat an absent, excused, new or grade 6 student worse?
5. **Control:** Can a student cause something that only the teacher should control?
6. **Honest texts:** Do requirement, progress bar and rule agree for each badge?

## Good to know

- Students are fictional. Pages were checked on an emulated iPad, not a physical one.
- `CHANGES.patch` holds every change since the approved commit. `evidence/` holds the test logs.
- The later sprints (weeks, available XP, bosses) are rules and tests only. The application does not use them.
