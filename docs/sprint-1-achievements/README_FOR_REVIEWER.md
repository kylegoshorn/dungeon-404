# For the reviewer

Dungeon 404 is a classroom role-playing game for grades 6 to 8. This is the **second review of Sprint 1, automatic achievements**. The first one found two P1 and two P2 defects. This package corrects exactly these four. Everything starts switched off, and there is no migration.

**Read first:** [CORRECTIONS.md](CORRECTIONS.md), then [ACCEPTANCE.md](ACCEPTANCE.md).

## Quick start

Node 22 or newer and a throwaway PostgreSQL 17. Fictional students only, no hosted database.

```bash
npm ci
export TEST_DATABASE_URL=postgres://…   # a throwaway PostgreSQL 17
node --experimental-strip-types --no-warnings scripts/qa/sprint-1-diagnostics/diagnose.ts
node --experimental-strip-types --test tests/achievement-*.test.ts
```

To see the defects, put `D404_ROOT=/path/to/a/checkout/of/eebb827` before the first `node` command.

## Where to look

| Correction | Code | What to attack |
|---|---|---|
| 1 Bell Work first | `src/lib/achievements/bell-guard.ts`, `bounded.ts`, `catch-up.ts`, `settleClass` in `engine.ts` | Can an evaluation run, or keep a lock, while any student can still hand in? |
| 2 Change of quarter | `startQuarterBadges` in `engine.ts`, `approveNextQuarter` in `control.ts`, `startSeason` in `src/lib/season/rollover.ts` | Can anything but the approved change start quarterly badges? |
| 3 Lesson checks | `src/lib/cfu/cancel.ts`, `src/app/actions/cfu.ts`, `evidence.ts` | Can a check stop counting without a teacher's decision? |
| 4 Typing weeks | `weekFinder` and `pastTyping` in `evidence.ts` | Can a week count twice or get lost? |

## Good to know

- **Your evidence archive did not reach me.** The diagnostics are rebuilt from your written findings. Please repeat your own scripts.
- `CORRECTIONS.patch` holds the change since the rejected checkpoint, `CHANGES.patch` everything since the approved classroom version `afcb4cb5ff0452150713435bc4cc258a86dcef60`.
- `evidence/` holds all logs, also first failures and repeated runs. The list is in [TEST_RESULTS.md](TEST_RESULTS.md).
- Pages were checked on an emulated iPad, not a physical one.
- Decisions A to D of the review order are described in [SPECIFICATION.md](SPECIFICATION.md#decisions-you-confirmed) and on the badge page itself.
- The later sprints are rules and tests only. The application does not use them.
